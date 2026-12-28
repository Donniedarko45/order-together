# Order together

My sister Kirti buys groceries on Blinkit, often just a few things at a time. Every order pays its own fees.

This tool reads her past orders and says how long to keep a shopping list before ordering, so the fees are paid once.

## Run it

You need Node 18 or newer. There is nothing to install.

```
node cli.js        prints the answer
node server.js     starts the website at http://localhost:3000
node --test        runs the tests
```

## The answer for Kirti

```
Order as you do now.
24 orders from 7 May to 24 Dec. About ₹317 of the ₹9,469 paid was fees.
Bills opened: 8. The fees of the other 16 orders are guesses.
Waiting would save ₹2 a month at most. That is not worth it.

Wait       Orders   Fees     Saved
none       24       ₹317     ₹0
3 hours    23       ₹305     ₹12
6 hours    23       ₹305     ₹12
12 hours   23       ₹305     ₹12
24 hours   23       ₹305     ₹12
48 hours   23       ₹305     ₹12
```

![The website with her orders](screenshot.png)

She can keep ordering the way she does now. The fees are small: ₹11 to ₹13 for handling, and delivery was free on every bill I opened, even with only ₹185 of items. Only two of her 24 orders could have been joined: the ones on 20 October, when she forgot some products and ordered again.

The biggest fee was a ₹30 surge charge on 17 May. That one charge is more than the ₹12 that waiting would have saved since May.

Screen recording, 3 minutes: not added yet.

## The data

`data.csv` has 24 real orders from her Blinkit order history. `fieldwork.md` says how I collected them.

| Column | What it means |
|---|---|
| `date`, `time` | when the order was placed |
| `app` | the delivery app |
| `paid` | the bill total |
| `fees` | handling, delivery, small cart and surge charges in that total. Blank if I didn't open the bill |
| `could_wait` | `yes` if the order could have waited a few hours |
| `what` | what was in it, in short |

## How it works

1. `lib/orders.js` reads `data.csv` and checks every row. A bad row is skipped and reported, for example `Skipped line 26: "2026-12-32" is not a real date`.
2. `lib/plan.js` goes through the orders by time and tries waiting 0, 3, 6, 12, 24 and 48 hours. An order that could wait starts a list. The list is sent when it is old enough, or earlier if something urgent has to be ordered.
3. When a fee is blank, or two orders are joined, it looks at the 5 opened bills closest in size and takes the middle fee. I didn't use the average, because one surge charge would push up every guess.
4. It suggests the shortest wait that gets at least 75% of the biggest saving. If that saving is under ₹50 a month, it says to change nothing.
5. `lib/app.js` is the backend. It serves the page and reads and writes `data.csv`.

The numbers that decide the advice are at the top of `lib/plan.js`.

## What it gets wrong

- I opened only 8 of the 24 bills. The other fees are guesses, and a surge charge on one of those bills would be missed.
- Kirti confirmed the nine orders marked "yes" in `could_wait`. The 15 marked "no" are still a guess: they have something fresh in them (milk, bread, curd, paneer, vegetables or fruit). The advice is the same even if every order could have waited.
- The order list shows only the first few items, so I may have missed something fresh in the bigger orders.
- One order between 8 and 12 September is missing. It was cut off in my screenshots.
- It assumes everything on the list can be bought from one app at the same price later.
