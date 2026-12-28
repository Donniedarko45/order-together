# Order together

[Name] orders groceries from [apps] several times a week, and most of the orders are small. Each one pays its own handling and delivery fee.

This tool reads [name]'s past orders and says how long to keep a shopping list before ordering, so the fees are paid once.

## Run it

You need Node 18 or newer. There is nothing to install.

```
node cli.js        prints the answer
node server.js     starts the website at http://localhost:3000
node --test        runs the tests
```

## The answer for [name]

```
[Paste what node cli.js prints with your real data.]
```

[Add a screenshot of the website.]

Screen recording, 3 minutes: [link]

## How it works

1. `lib/orders.js` reads `data.csv` and checks every row. A bad row is skipped and reported with its line number.
2. `lib/plan.js` goes through the orders by time and tries waiting 0, 3, 6, 12, 24 and 48 hours. Orders that could wait go on a list. The list is sent when it is old enough, or earlier if something urgent comes up.
3. The fee for a combined order is the average fee of the 5 past orders closest to it in size.
4. The tool suggests the shortest wait that gets at least 75% of the biggest saving. If the saving is under ₹50 a month, it says to change nothing.
5. `lib/app.js` is the backend. It serves the page and reads and writes `data.csv`.

## What it gets wrong

- The fee for a combined order is a guess. Rain, surge, coupons and memberships can change it.
- Whether an order could have waited comes from memory.
- It assumes everything on the list can be bought from one app.
- It only knows these few weeks. A festival month could look different.
- [Add what you found with the real data.]
