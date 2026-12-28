// Prints the answer without the website: node cli.js, or node cli.js other-file.csv
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readOrders } from './lib/orders.js';
import { makePlan } from './lib/plan.js';

const file = process.argv[2] ?? fileURLToPath(new URL('data.csv', import.meta.url));
const rupees = (number) => `₹${Math.round(number).toLocaleString('en-IN')}`;
const date = (time) => new Date(time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const plan = makePlan(readOrders(readFileSync(file, 'utf8')));

for (const { line, error } of plan.problems) console.log(`Skipped line ${line}: ${error}`);
if (plan.problems.length) console.log('');

if (!plan.total) {
  console.log('No orders to work with yet. Add some to data.csv.');
} else if (!plan.total.bills) {
  console.log('No fees to work with yet. Open a bill and add its fees to data.csv.');
} else {
  const { total, tries, suggested } = plan;
  const best = tries.find((result) => result.hours === suggested);
  console.log(plan.advice);
  const guesses = plan.orders.length - total.bills;
  console.log(`${plan.orders.length} orders from ${date(total.first)} to ${date(total.last)}. ${guesses ? 'About ' : ''}${rupees(total.fees)} of the ${rupees(total.paid)} paid was fees.`);
  if (guesses) console.log(`Bills opened: ${total.bills}. The fees of the other ${guesses} orders are guesses.`);
  if (suggested > 0) {
    const saving = total.longEnough ? `${rupees(best.perMonth)} saved a month` : `${rupees(best.saved)} saved`;
    console.log(`Ordering this way would have been ${best.carts.length} orders and about ${rupees(best.fees)}. That is about ${saving}.`);
  } else if (total.longEnough) {
    console.log(`Waiting would save ${rupees(total.most)} a month at most. That is not worth it.`);
  } else {
    console.log('Waiting would not save enough to be worth it.');
  }
  console.log('\nWait       Orders   Fees     Saved');
  for (const result of tries) {
    const wait = result.hours ? `${result.hours} hours` : 'none';
    console.log(`${wait.padEnd(10)} ${String(result.carts.length).padEnd(8)} ${rupees(result.fees).padEnd(8)} ${rupees(result.saved)}`);
  }
}
