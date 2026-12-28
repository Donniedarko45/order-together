// Works out how long to keep a shopping list before ordering, so that fees are paid once and not many times.

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const WAITS = [0, 3, 6, 12, 24, 48]; // hours to try. 0 means order as you do now
export const SIMILAR = 5;                   // how many opened bills to look at when guessing a fee
export const ENOUGH = 0.75;                 // suggest the shortest wait that gets this share of the biggest saving
export const WORTH_IT = 50;                 // rupees a month. Below this, the advice is to change nothing

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);
const middle = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

// What would an order of this size cost in fees? The middle value of the opened bills closest to it in size.
// Not the average, because one bill with a surge charge would push up every guess.
export function usualFee(bills, paid) {
  const similar = [...bills]
    .sort((a, b) => Math.abs(a.paid - paid) - Math.abs(b.paid - paid))
    .slice(0, SIMILAR);
  return similar.length ? middle(similar.map((bill) => bill.fees)) : 0;
}

// A blank fee means nobody opened that bill. It gets the usual fee for its size, and is marked as a guess.
export function fillFees(orders, bills) {
  return orders.map((order) => (order.fees === null ? { ...order, fees: usualFee(bills, order.paid), guessed: true } : order));
}

// Puts orders into carts. The first thing that can wait starts a list. The list is sent when
// it is `hours` old, or earlier if something that can't wait has to be ordered.
export function combine(orders, hours) {
  const carts = [];
  let list = [];
  const send = () => {
    if (list.length) carts.push(list);
    list = [];
  };
  for (const order of orders) {
    if (list.length && order.at - list[0].at > hours * HOUR) send();
    list.push(order);
    if (hours === 0 || !order.couldWait) send();
  }
  send();
  return carts;
}

// The fee for one cart. A single order keeps its own fee.
// A combined cart gets the usual fee for its size, and never more than the separate orders cost.
export function cartFee(bills, cart) {
  const apart = sum(cart, (order) => order.fees);
  if (cart.length === 1) return apart;
  return Math.min(apart, usualFee(bills, sum(cart, (order) => order.paid)));
}

export function tryWait(orders, bills, hours) {
  const carts = combine(orders, hours).map((cart) => {
    const fees = cartFee(bills, cart);
    const items = sum(cart, (order) => order.paid - order.fees);
    return { lines: cart.map((order) => order.line), paid: items + fees, fees };
  });
  const fees = Math.round(sum(carts, (cart) => cart.fees));
  return { hours, carts, fees, saved: Math.round(sum(orders, (order) => order.fees)) - fees };
}

// The advice in words.
export function say(hours) {
  if (hours === 0) return 'Order as you do now.';
  if (hours === 24) return 'Keep a list. Order once a day.';
  if (hours === 48) return 'Keep a list. Order every two days.';
  return `Keep a list. Order ${hours} hours after you start it.`;
}

export function makePlan({ orders: rows, problems }) {
  if (!rows.length) return { orders: rows, problems, total: null, tries: [], suggested: 0, advice: '' };

  const bills = rows.filter((order) => order.fees !== null);
  const orders = fillFees(rows, bills);
  const first = orders[0].at;
  const last = orders[orders.length - 1].at;
  const days = Math.floor((last - first) / DAY) + 1;
  const tries = WAITS.map((hours) => {
    const result = tryWait(orders, bills, hours);
    return { ...result, perMonth: (result.saved / days) * 30 };
  });

  const most = Math.max(...tries.map((result) => result.perMonth));
  const best = most < WORTH_IT ? tries[0] : tries.find((result) => result.perMonth >= ENOUGH * most);
  const total = {
    first,
    last,
    days,
    bills: bills.length,
    paid: Math.round(sum(orders, (order) => order.paid)),
    fees: Math.round(sum(orders, (order) => order.fees)),
    most: Math.max(0, most),              // rupees a month, with the best wait
    worthIt: (WORTH_IT / 30) * days,      // what a saving of WORTH_IT a month adds up to over these days
    longEnough: days >= 14, // with less than two weeks, a monthly figure would be a wild guess
  };
  const advice = bills.length ? say(best.hours) : 'Open one bill and add its fees.';
  return { orders, problems, total, tries, suggested: best.hours, advice };
}
