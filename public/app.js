// Draws the page. All the maths is done by the backend, in lib/plan.js.
import { store } from './store.js';

const NEEDED = 20;
const $ = (id) => document.getElementById(id);
const rupees = (number) => `₹${Math.round(number).toLocaleString('en-IN')}`;
const two = (number) => String(number).padStart(2, '0');
const day = (time) => new Date(time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const clock = (time) => `${two(new Date(time).getHours())}:${two(new Date(time).getMinutes())}`;
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const waitName = (hours) => (hours === 0 ? 'No wait' : hours % 24 ? `${hours} hours` : plural(hours / 24, 'day'));

let plan;
let picked = null; // the wait clicked by hand. null means: show the suggested one

// Makes an element. Text is always set as text, so nothing typed into data.csv can run as code.
function make(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

function drawAnswer() {
  const { orders, total, tries, suggested } = plan;
  $('waits').hidden = !orders.length;
  if (!orders.length) {
    $('advice').textContent = 'Add your first order.';
    $('why').textContent = `Open the order history in the delivery app, pick an order and copy its bill here. You need at least ${NEEDED} orders.`;
    return;
  }
  const best = tries.find((result) => result.hours === suggested);
  const paid = `${plural(orders.length, 'order')} from ${day(total.first)} to ${day(total.last)} cost ${rupees(total.fees)} in fees.`;
  const change = suggested === 0
    ? 'Waiting would not save enough to be worth it.'
    : `Ordering this way would have been ${plural(best.carts.length, 'order')} and about ${rupees(best.fees)}.`
      + (total.longEnough ? ` That is about ${rupees(best.perMonth)} less a month.` : '');
  const early = orders.length < NEEDED ? ` Only ${orders.length} of ${NEEDED} orders are in, so this may still change.` : '';
  $('advice').textContent = plan.advice;
  $('why').textContent = `${paid} ${change}${early}`;
}

function drawWaits(hours) {
  const most = Math.max(1, ...plan.tries.map((result) => result.saved));
  if (plan.total) $('bars').textContent = `The bars show what would have been saved in these ${plural(plan.total.days, 'day')}.`;
  $('wait-rows').replaceChildren(...plan.tries.map((result) => {
    const radio = make('input', { type: 'radio', name: 'wait', value: result.hours, checked: result.hours === hours });
    radio.onchange = () => { picked = result.hours; draw(); document.querySelector('#waits :checked').focus(); };
    const bar = make('i');
    bar.style.width = `${Math.max(0, result.saved / most) * 100}%`;
    const tag = result.hours === plan.suggested && result.saved / most > 0.3 ? [make('em', { textContent: 'Suggested' })] : [];
    return make('label', { className: 'wait' }, radio, waitName(result.hours),
      make('span', { className: 'bar' }, bar, ...tag), make('b', { textContent: rupees(result.saved) }));
  }));
}

function drawBill(hours) {
  const { orders, total, tries, problems } = plan;
  const result = tries.find((one) => one.hours === hours);
  const byLine = new Map(orders.map((order) => [order.line, order]));

  $('bill-title').textContent = !orders.length ? 'No orders yet'
    : result.carts.length === orders.length ? plural(orders.length, 'order')
    : `${orders.length} orders become ${result.carts.length}`;
  $('bill-dates').textContent = total ? `${day(total.first)} to ${day(total.last)}` : 'They will be listed here like a bill.';

  $('carts').replaceChildren(...(result?.carts ?? []).map((cart) => {
    const rows = cart.lines.map((line) => {
      const order = byLine.get(line);
      const remove = make('button', { type: 'button', textContent: '×' });
      remove.setAttribute('aria-label', `Remove the order of ${day(order.at)}, ${clock(order.at)}`);
      remove.onclick = () => removeOrder(order);
      return make('div', { className: 'row' },
        make('span', {}, day(order.at), make('small', { textContent: clock(order.at) })),
        make('span', {}, order.what || order.app, make('small', { textContent: (order.what ? order.app : '') + (order.couldWait ? '' : `${order.what ? ', ' : ''}urgent`) })),
        make('span', { textContent: Math.round(order.items) }),
        make('span', { textContent: Math.round(order.fees) }), remove);
    });
    const together = cart.lines.length > 1;
    if (together) {
      rows.push(make('div', { className: 'row sum' }, make('span'), make('span', { textContent: 'Sent together' }),
        make('span', { textContent: Math.round(cart.items) }), make('span', { textContent: Math.round(cart.fees) })));
    }
    return make('li', { className: together ? 'cart together' : 'cart' }, ...rows);
  }));

  $('heads').hidden = !orders.length;
  $('totals').hidden = !orders.length;
  if (total) {
    $('items-total').textContent = rupees(total.items);
    $('paid').textContent = rupees(total.fees);
    $('together').textContent = rupees(result.fees);
    $('saved').textContent = rupees(result.saved);
    document.querySelector('.saved').hidden = result.saved <= 0;
  }
  $('skipped').hidden = !problems.length;
  $('problems').replaceChildren(...problems.map(({ line, error }) => make('li', { textContent: `Line ${line}: ${error}` })));
  $('place').textContent = store.place;
}

function draw() {
  const hours = plan.tries.some((result) => result.hours === picked) ? picked : plan.suggested;
  drawAnswer();
  drawWaits(hours);
  drawBill(hours);
}

function tell(message, isWrong = false, undo) {
  $('status').className = isWrong ? 'wrong' : '';
  $('status').textContent = message;
  if (undo) $('status').append(make('button', { type: 'button', textContent: 'Undo', onclick: undo }));
}

// Shows the new plan, or the reason there isn't one. Says whether it worked.
function use(result) {
  if (result.error) { tell(result.error, true); return false; }
  plan = result;
  draw();
  return true;
}

const asRow = (order) => {
  const at = new Date(order.at);
  return { date: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`, time: clock(at), app: order.app,
    items: order.items, fees: order.fees, could_wait: order.couldWait ? 'yes' : 'no', what: order.what };
};

async function removeOrder(order) {
  if (use(await store.remove(order))) {
    tell('Removed.', false, async () => use(await store.add(asRow(order))) && tell('Put back.'));
  }
}

/* The form */
const FIELDS = ['date', 'time', 'app', 'items', 'fees', 'what'];
const waitChoice = () => document.querySelector('[name=could_wait]:checked');

// "13 + 30" becomes 43. Anything that isn't a sum is left alone, so the backend can explain what is wrong.
function addUp(text) {
  const parts = text.replace(/[₹\s]/g, '').split('+');
  return parts.every((part) => /^\d+(\.\d+)?$/.test(part)) ? Math.round(parts.reduce((sum, part) => sum + Number(part), 0) * 100) / 100 : text;
}

const feeHint = $('fee-hint').textContent;
function rememberDraft() {
  const fees = addUp($('fees').value);
  $('fee-hint').textContent = $('fees').value.includes('+') && typeof fees === 'number' ? `That makes ₹${fees}.` : feeHint;
  try { localStorage.setItem('draft', JSON.stringify(Object.fromEntries([...FIELDS.map((id) => [id, $(id).value]), ['could_wait', waitChoice()?.value]]))); } catch { /* private window */ }
}
$('add').addEventListener('input', rememberDraft);
try {
  const draft = JSON.parse(localStorage.getItem('draft')) ?? {};
  for (const id of FIELDS) if (draft[id]) $(id).value = draft[id];
  const choice = document.querySelector(`[name=could_wait][value=${draft.could_wait === 'no' ? 'no' : 'yes'}]`);
  if (draft.could_wait) choice.checked = true;
} catch { /* no draft */ }

$('add').addEventListener('submit', async (event) => {
  event.preventDefault();
  const row = { ...Object.fromEntries(FIELDS.map((id) => [id, $(id).value])), fees: addUp($('fees').value), could_wait: waitChoice().value };
  if (!use(await store.add(row))) return;
  tell(plan.orders.length < NEEDED ? `Added. ${plan.orders.length} of ${NEEDED} orders.` : `Added. ${plan.orders.length} orders.`);
  for (const id of ['time', 'items', 'fees', 'what']) $(id).value = ''; // the next order is often from the same day and app
  waitChoice().checked = false;
  rememberDraft();
  $('time').focus();
});

const fonts = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;700&family=IBM+Plex+Sans+Condensed:wght@700&family=IBM+Plex+Sans:wght@400;600&display=swap';
document.head.append(make('link', { rel: 'stylesheet', href: fonts }));

const first = await store.load();
if (!use(first)) $('advice').textContent = 'The page could not load the orders.';
