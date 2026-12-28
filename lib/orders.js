// Reads data.csv and checks every row. A bad row is skipped and reported with its line number.
// A blank fee is not a mistake. It means nobody opened that bill, and plan.js makes a guess.

export const COLUMNS = ['date', 'time', 'app', 'paid', 'fees', 'could_wait', 'what'];

const YES = ['yes', 'y', 'true', '1'];
const NO = ['no', 'n', 'false', '0'];

// Accepts 2026-12-19, and 19-12-2026 or 19/12/2026 because Excel in India saves it that way.
function readDate(text) {
  const yearFirst = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dayFirst = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (!yearFirst && !dayFirst) return null;
  const [year, month, day] = (yearFirst ? yearFirst.slice(1) : dayFirst.slice(1).reverse()).map(Number);
  const date = new Date(year, month - 1, day);
  const isReal = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isReal ? { year, month, day } : null;
}

// Accepts 18:42, 9:05, 18:42:00 and 6:42 PM.
function readTime(text) {
  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (match[3].toLowerCase() === 'pm' ? 12 : 0);
  }
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

// Accepts 214, 214.50, ₹214 and 1,214.
function readRupees(text) {
  const clean = text.replace(/[₹,\s]/g, '');
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
}

// Turns one row of text into an order, or says what is wrong with it.
export function checkOrder(row, now = new Date()) {
  const text = Object.fromEntries(COLUMNS.map((name) => [name, String(row[name] ?? '').trim()]));

  const date = readDate(text.date);
  if (!date) return { error: `"${text.date}" is not a real date` };
  const time = readTime(text.time);
  if (!time) return { error: `"${text.time}" is not a real time` };
  const at = new Date(date.year, date.month - 1, date.day, time.hour, time.minute);
  if (at > now) return { error: `${text.date} ${text.time} is in the future` };

  const paid = readRupees(text.paid);
  if (paid === null || paid <= 0) return { error: `paid should be more than 0, not "${text.paid}"` };
  const fees = readRupees(text.fees);
  const feesAreFine = text.fees === '' || (fees !== null && fees >= 0 && fees < paid);
  if (!feesAreFine) return { error: `fees should be blank, or from 0 up to what was paid, not "${text.fees}"` };

  const answer = text.could_wait.toLowerCase();
  if (![...YES, ...NO].includes(answer)) return { error: `could_wait should be yes or no, not "${text.could_wait}"` };

  return { order: { at: at.getTime(), app: text.app || 'unknown', paid, fees, couldWait: YES.includes(answer), what: text.what } };
}

// Splits one CSV line. Text in "quotes, like this" stays together.
function splitLine(line) {
  const cells = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    if (inQuotes && line[i] === '"' && line[i + 1] === '"') { cell += '"'; i++; }
    else if (line[i] === '"') inQuotes = !inQuotes;
    else if (line[i] === ',' && !inQuotes) { cells.push(cell); cell = ''; }
    else cell += line[i];
  }
  return [...cells, cell];
}

// The same time, app and price means the same order was typed in twice.
export const isSame = (a, b) => a.at === b.at && a.paid === b.paid && a.app.toLowerCase() === b.app.toLowerCase();

export function readOrders(csv, now = new Date()) {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  const header = splitLine(lines[0]).map((name) => name.trim().toLowerCase());
  const missing = COLUMNS.filter((name) => !header.includes(name) && name !== 'what');
  if (missing.length) return { orders: [], problems: [{ line: 1, error: `missing column: ${missing.join(', ')}` }] };

  const orders = [];
  const problems = [];
  lines.slice(1).forEach((text, index) => {
    const line = index + 2;
    if (!text.replace(/[,\s]/g, '')) return;
    const cells = splitLine(text);
    const { order, error } = checkOrder(Object.fromEntries(header.map((name, i) => [name, cells[i]])), now);
    if (error) { problems.push({ line, error }); return; }
    const twin = orders.find((other) => isSame(other, order));
    if (twin) { problems.push({ line, error: `same order as line ${twin.line}` }); return; }
    orders.push({ line, ...order });
  });
  orders.sort((a, b) => a.at - b.at);
  return { orders, problems };
}

const two = (number) => String(number).padStart(2, '0');

// The opposite of checkOrder: one order as a line for data.csv.
export function toLine(order) {
  const at = new Date(order.at);
  const cells = [
    `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`,
    `${two(at.getHours())}:${two(at.getMinutes())}`,
    order.app, order.paid, order.fees ?? '', order.couldWait ? 'yes' : 'no', order.what,
  ];
  return cells.map((cell) => {
    const text = String(cell).replace(/\s+/g, ' ');
    return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(',');
}
