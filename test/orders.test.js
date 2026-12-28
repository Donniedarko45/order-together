import test from 'node:test';
import assert from 'node:assert/strict';
import { checkOrder, readOrders, toLine } from '../lib/orders.js';

const now = new Date(2026, 11, 27, 21, 0);
const good = { date: '2026-12-19', time: '18:42', app: 'Blinkit', paid: '202', fees: '38', could_wait: 'yes', what: 'milk' };
const errorFor = (change) => checkOrder({ ...good, ...change }, now).error;

test('reads a normal row', () => {
  const { order } = checkOrder(good, now);
  assert.equal(order.at, new Date(2026, 11, 19, 18, 42).getTime());
  assert.equal(order.paid, 202);
  assert.equal(order.fees, 38);
  assert.equal(order.couldWait, true);
});

test('reads the ways Excel and people write dates, times and prices', () => {
  const same = checkOrder(good, now).order.at;
  assert.equal(checkOrder({ ...good, date: '19-12-2026' }, now).order.at, same);
  assert.equal(checkOrder({ ...good, date: '19/12/2026', time: '6:42 PM' }, now).order.at, same);
  assert.equal(checkOrder({ ...good, paid: '₹1,202.50' }, now).order.paid, 1202.5);
});

test('refuses rows that can not be right', () => {
  assert.match(errorFor({ date: '2026-02-30' }), /not a real date/);
  assert.match(errorFor({ time: '25:70' }), /not a real time/);
  assert.match(errorFor({ date: '2027-01-02' }), /in the future/);
  assert.match(errorFor({ paid: '0' }), /paid should be/);
  assert.match(errorFor({ paid: 'many' }), /paid should be/);
  assert.match(errorFor({ fees: '-5' }), /fees should be/);
  assert.match(errorFor({ fees: 'free' }), /fees should be/);
  assert.match(errorFor({ paid: '38', fees: '202' }), /fees should be/);
  assert.match(errorFor({ could_wait: 'maybe' }), /yes or no/);
});

test('a blank fee is allowed, because not every bill was opened', () => {
  const { order } = checkOrder({ ...good, fees: '' }, now);
  assert.equal(order.fees, null);
  assert.match(toLine(order), /,202,,yes,/);
});

test('skips bad rows, keeps good ones, and gives the line number', () => {
  const csv = [
    'date,time,app,paid,fees,could_wait,what',
    '2026-12-20,09:10,Zepto,99,48,no,bread',
    '2026-12-20,oops,Zepto,99,48,no,bread',
    '',
    '2026-12-19,18:42,Blinkit,164,38,yes,"milk, eggs"',
    '2026-12-19,18:42,blinkit,164,38,yes,typed twice',
    '2026-12-21,10:00,Zepto',
  ].join('\r\n');
  const { orders, problems } = readOrders(`\uFEFF${csv}`, now);
  assert.deepEqual(orders.map((order) => order.line), [5, 2]);
  assert.equal(orders[0].what, 'milk, eggs');
  assert.deepEqual(problems.map((problem) => problem.line), [3, 6, 7]);
  assert.match(problems[1].error, /same order as line 5/);
});

test('says which column is missing', () => {
  const { problems } = readOrders('date,time,app,paid\n2026-12-19,18:42,Blinkit,202', now);
  assert.match(problems[0].error, /fees, could_wait/);
});

test('a saved order reads back the same', () => {
  const { order } = checkOrder({ ...good, what: 'milk, "brown" bread' }, now);
  const back = readOrders(`date,time,app,paid,fees,could_wait,what\n${toLine(order)}`, now).orders[0];
  assert.deepEqual(back, { line: 2, ...order });
});
