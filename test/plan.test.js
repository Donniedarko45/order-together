import test from 'node:test';
import assert from 'node:assert/strict';
import { cartFee, combine, makePlan, say, usualFee } from '../lib/plan.js';

const HOUR = 3600 * 1000;
const start = new Date(2026, 11, 1, 9, 0).getTime();
const order = (hour, paid, fees, couldWait = true) => ({ line: hour + 2, at: start + hour * HOUR, paid, fees, couldWait });
const hoursIn = (carts) => carts.map((cart) => cart.map((one) => (one.at - start) / HOUR));

test('no waiting means every order is its own cart', () => {
  assert.deepEqual(hoursIn(combine([order(0, 100, 40), order(1, 100, 40)], 0)), [[0], [1]]);
});

test('a list collects orders until it is old enough', () => {
  const orders = [order(0, 100, 40), order(5, 100, 40), order(7, 100, 40)];
  assert.deepEqual(hoursIn(combine(orders, 6)), [[0, 5], [7]]);
});

test('something urgent takes the list with it', () => {
  const orders = [order(0, 100, 40), order(2, 100, 40, false), order(3, 100, 40)];
  assert.deepEqual(hoursIn(combine(orders, 6)), [[0, 2], [3]]);
});

test('the usual fee comes from the bills closest in size', () => {
  const small = [1, 2, 3, 4, 5].map((hour) => order(hour, 90 + hour, 50));
  const big = [6, 7, 8, 9, 10].map((hour) => order(hour, 400 + hour, 13));
  assert.equal(usualFee([...small, ...big], 100), 50);
  assert.equal(usualFee([...small, ...big], 450), 13);
});

test('one surge charge does not change the usual fee', () => {
  const bills = [12, 12, 41, 13, 11].map((fees, i) => order(i, 300, fees));
  assert.equal(usualFee(bills, 300), 12);
});

test('a combined cart never costs more than the separate orders did', () => {
  const orders = [order(0, 100, 0), order(1, 100, 0), order(30, 210, 60), order(60, 220, 60)];
  assert.equal(cartFee(orders, orders.slice(0, 2)), 0);
});

test('suggests waiting when it saves money, and says so in words', () => {
  const orders = [];
  for (let day = 0; day < 20; day++) orders.push(order(day * 24, 120, 48), order(day * 24 + 8, 130, 48));
  for (let day = 0; day < 6; day++) orders.push(order(day * 72 + 12, 260, 13, false));
  orders.sort((a, b) => a.at - b.at);
  const plan = makePlan({ orders, problems: [] });
  const best = plan.tries.find((result) => result.hours === plan.suggested);
  assert.ok(plan.suggested > 0);
  assert.ok(best.saved > 0);
  assert.equal(best.fees + best.saved, plan.total.fees);
  assert.equal(plan.advice, say(plan.suggested));
});

test('a blank fee is guessed from the opened bills and marked', () => {
  const orders = [order(0, 200, 40), order(100, 210, null), order(200, 220, 20), order(300, 230, 30)];
  const plan = makePlan({ orders, problems: [] });
  assert.deepEqual(plan.orders.map((one) => [one.fees, Boolean(one.guessed)]), [[40, false], [30, true], [20, false], [30, false]]);
  assert.equal(plan.total.bills, 3);
  assert.equal(plan.total.fees, 120);
});

test('gives no advice when no bill was opened', () => {
  const plan = makePlan({ orders: [order(0, 200, null), order(1, 200, null)], problems: [] });
  assert.match(plan.advice, /Open one bill/);
});

test('a combined cart costs its items and one fee', () => {
  const orders = [order(0, 150, 40), order(1, 160, 40), order(90, 270, 40)];
  const { tries } = makePlan({ orders, problems: [] });
  const [joined] = tries.find((result) => result.hours === 3).carts;
  assert.deepEqual([joined.paid, joined.fees], [270, 40]);
});

test('says to change nothing when waiting would not help', () => {
  const orders = [0, 5, 10, 15, 20].map((day) => order(day * 24, 500, 13));
  assert.equal(makePlan({ orders, problems: [] }).suggested, 0);
});

test('works with an empty file', () => {
  assert.deepEqual(makePlan({ orders: [], problems: [] }).tries, []);
});
