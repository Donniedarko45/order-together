// Works out how long to keep a shopping list before ordering, so that fees are paid once and not many times.

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const WAITS = [0, 3, 6, 12, 24, 48]; // hours to try. 0 means order as you do now
export const SIMILAR = 5;                   // how many similar past orders to look at when guessing a fee
export const ENOUGH = 0.75;                 // suggest the shortest wait that gets this share of the biggest saving
export const WORTH_IT = 50;                 // rupees a month. Below this, the advice is to change nothing

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

// What would a cart of this size cost in fees? The average of the most similar past orders.
export function usualFee(orders, cartValue) {
  const similar = [...orders]
    .sort((a, b) => Math.abs(a.items - cartValue) - Math.abs(b.items - cartValue))
    .slice(0, SIMILAR);
  return sum(similar, (order) => order.fees) / similar.length;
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

// The fee for one cart. A single order keeps the fee that was really paid.
// A combined cart gets the usual fee for its size, and never more than what was paid separately.
export function cartFee(orders, cart) {
  const paid = sum(cart, (order) => order.fees);
  if (cart.length === 1) return paid;
  return Math.min(paid, usualFee(orders, sum(cart, (order) => order.items)));
}

export function tryWait(orders, hours) {
  const carts = combine(orders, hours).map((cart) => ({
    lines: cart.map((order) => order.line),
    items: sum(cart, (order) => order.items),
    fees: cartFee(orders, cart),
  }));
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

export function makePlan({ orders, problems }) {
  if (!orders.length) return { orders, problems, total: null, tries: [], suggested: 0, advice: '' };

  const first = orders[0].at;
  const last = orders[orders.length - 1].at;
  const days = Math.floor((last - first) / DAY) + 1;
  const tries = WAITS.map((hours) => {
    const result = tryWait(orders, hours);
    return { ...result, perMonth: (result.saved / days) * 30 };
  });

  const most = Math.max(...tries.map((result) => result.perMonth));
  const best = most < WORTH_IT ? tries[0] : tries.find((result) => result.perMonth >= ENOUGH * most);
  const total = {
    first,
    last,
    days,
    items: Math.round(sum(orders, (order) => order.items)),
    fees: Math.round(sum(orders, (order) => order.fees)),
    longEnough: days >= 14, // with less than two weeks, a monthly figure would be a wild guess
  };
  return { orders, problems, total, tries, suggested: best.hours, advice: say(best.hours) };
}
