import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../lib/app.js';

test('the website adds and removes rows in data.csv', async (t) => {
  const file = join(mkdtempSync(join(tmpdir(), 'orders-')), 'data.csv');
  const app = createApp(file).listen(0);
  t.after(() => app.close());
  const site = `http://localhost:${app.address().port}`;
  const send = (body) => fetch(`${site}/api/orders`, { method: 'POST', body: JSON.stringify(body) });

  assert.equal((await (await fetch(`${site}/api/plan`)).json()).orders.length, 0);
  assert.match(await (await fetch(site)).text(), /Order together/);

  const row = { date: '2026-12-01', time: '18:42', app: 'Blinkit', items: '164', fees: '38', could_wait: 'yes', what: 'milk, eggs' };
  const added = await send(row);
  assert.equal(added.status, 201);
  const [order] = (await added.json()).orders;
  assert.equal(readFileSync(file, 'utf8'), 'date,time,app,items,fees,could_wait,what\n2026-12-01,18:42,Blinkit,164,38,yes,"milk, eggs"\n');

  assert.match((await (await send(row)).json()).error, /already added this order, it is line 2/);
  const bad = await send({ ...row, time: '25:70' });
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /not a real time/);
  assert.equal((await fetch(`${site}/api/orders`, { method: 'POST', body: 'not json' })).status, 400);
  assert.equal((await fetch(`${site}/../data.csv`)).status, 404);

  assert.equal((await fetch(`${site}/api/orders/2?at=1`, { method: 'DELETE' })).status, 409);
  assert.equal((await fetch(`${site}/api/orders/${order.line}?at=${order.at}`, { method: 'DELETE' })).status, 200);
  assert.equal(readFileSync(file, 'utf8'), 'date,time,app,items,fees,could_wait,what\n');
});
