// The backend. It serves the page, reads and writes data.csv, and sends the plan as JSON.
//
//   GET    /api/plan           the orders, the skipped rows and what each wait would save
//   POST   /api/orders         adds one order to data.csv
//   DELETE /api/orders/<line>  removes that line from data.csv

import http from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COLUMNS, checkOrder, isSame, readOrders, toLine } from './orders.js';
import { makePlan } from './plan.js';

const page = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
const FILES = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/store.js': ['store.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
};

async function readBody(request) {
  let text = '';
  for await (const part of request) {
    text += part;
    if (text.length > 10_000) throw new Error('that is too much text for one order');
  }
  return JSON.parse(text);
}

export function createApp(dataFile) {
  const read = () => (existsSync(dataFile) ? readFileSync(dataFile, 'utf8') : `${COLUMNS.join(',')}\n`);
  const plan = () => makePlan(readOrders(read()));

  return http.createServer(async (request, response) => {
    const reply = (status, data) => {
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(data));
    };
    try {
      const url = new URL(request.url, 'http://localhost');
      const route = `${request.method} ${url.pathname}`;

      if (request.method === 'GET' && FILES[url.pathname]) {
        const [name, type] = FILES[url.pathname];
        response.writeHead(200, { 'content-type': `${type}; charset=utf-8` });
        return response.end(readFileSync(page(name)));
      }

      if (route === 'GET /api/plan') return reply(200, plan());

      if (route === 'POST /api/orders') {
        const { order, error } = checkOrder(await readBody(request));
        if (error) return reply(400, { error });
        const twin = readOrders(read()).orders.find((other) => isSame(other, order));
        if (twin) return reply(400, { error: `you already added this order, it is line ${twin.line}` });
        writeFileSync(dataFile, `${read().replace(/\s*$/, '')}\n${toLine(order)}\n`);
        return reply(201, plan());
      }

      const remove = route.match(/^DELETE \/api\/orders\/(\d+)$/);
      if (remove) {
        const line = Number(remove[1]);
        const order = readOrders(read()).orders.find((one) => one.line === line);
        // The page also sends the order's time, so an edited file can't make us remove the wrong line.
        if (!order || String(order.at) !== url.searchParams.get('at')) {
          return reply(409, { error: 'data.csv has changed. Reload the page.' });
        }
        const lines = read().split(/\r?\n/);
        lines.splice(line - 1, 1);
        writeFileSync(dataFile, lines.join('\n'));
        return reply(200, plan());
      }

      return reply(404, { error: 'not found' });
    } catch (problem) {
      return reply(400, { error: problem.message });
    }
  });
}
