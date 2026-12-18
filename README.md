<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/chartroom-logo.svg">
    <img src="assets/brand/chartroom-logo-on-light.svg" alt="Chartroom" width="320">
  </picture>
</p>

<p align="center"><b>See what your trades are telling you.</b><br>A trading journal that keeps your record in your own browser. No account, no subscription, nothing uploaded.</p>

<p align="center">
  <a href="https://amancollective.github.io/chartroom/"><b>Open Chartroom</b></a> ·
  <a href="#use-it">Use it</a> ·
  <a href="#getting-your-trades-out-of-your-broker">Getting your trades out</a> ·
  <a href="#host-your-own-copy">Host your own copy</a>
</p>

## What it does

Most traders know their account balance but not *why* it moved. Chartroom reads your broker's trade history and shows you which setups, symbols, days and hours make you money, and which quietly cost you.

- **Import from any broker.** Drop in the CSV of fills your broker gives you. Chartroom recognises the columns by name, and asks you once if it can't tell.
- **Real round trips.** Buys and sells are paired into whole trades, including scaling in and out, shorts, and a fill that flips you from long to short.
- **The numbers that matter:** net result after fees, win rate, profit factor, average win and loss, average per trade, biggest drop from a high, streaks, time held and R multiples.
- **Tags and notes.** Tag each trade with your setup or your mistake, write what happened, and note what you risked.
- **What works and what doesn't.** Compare results by tag, symbol, long or short, day of the week, hour, time held and month.
- **Equity curve and calendar,** so you can see good and bad stretches at a glance.
- **Futures and options** work too: set a contract size once, like 50 for ES.
- **Private.** Your trades stay in this browser. Save a backup file whenever you like.

Want to look around first? Open Chartroom and press **Try sample trades**.

## Use it

1. Open **[amancollective.github.io/chartroom](https://amancollective.github.io/chartroom/)**.
2. Go to **Import** and drop in your trade history CSV.
3. Check the columns Chartroom picked. The preview shows the first few fills as it reads them. Press **Import**.
4. Open **Review** to see your numbers, and **Trades** to tag trades and write notes.

Import a newer file later and Chartroom adds only what's new. Importing the same file twice changes nothing.

## Getting your trades out of your broker

Look for a page called **Trade history**, **Executions**, **Order history** or **Activity**, pick a date range, and download it as **CSV**. Chartroom needs one row per fill (each buy or sell) with:

| Column | Called something like |
| --- | --- |
| Symbol | Symbol, Ticker, Instrument, Contract |
| Buy or sell | Side, Action, Buy/Sell, B/S. Or leave it out if sells have a minus sign on the quantity. |
| Quantity | Quantity, Qty, Shares, Filled Qty, Contracts |
| Price | Price, Fill Price, Avg Price, T. Price |
| Date and time | Date/Time, Time, or a Date column and a Time column |
| Fees (optional) | Fees, Commission, Comm/Fee, Fees & Comm |

Extra columns are ignored, and so are rows that aren't buys or sells, like dividends. Chartroom tells you which rows it skipped and why.

If your broker only offers a list of closed trades rather than fills, or your file doesn't import well, [open an issue](https://github.com/amancollective/chartroom/issues/new/choose) with the header row and two made-up rows. Please don't share real account numbers.

## How the numbers work

- **A trade** starts when you open a position from flat and ends when you're flat again. Adding to it or taking partial profits stays one trade.
- **Net result** is what you sold for minus what you paid, times the contract size, minus fees.
- **Win rate** counts trades that made or lost more than half a cent. Break-even trades don't count either way.
- **Profit factor** is everything you won divided by everything you lost. Above 1 means you made money.
- **Biggest drop** is the largest fall in your running total from its highest point.
- **R** is the result divided by the amount you risked on that trade, if you noted it.
- Times are read as your broker wrote them, with no time zone changes.

## Host your own copy

The `app` folder is the whole app: plain files with no server code. Each copy keeps its own journal in the browser that opens it.

### Netlify, in one click

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/amancollective/chartroom)

Netlify copies this project into your GitHub account and publishes it at a web address of your own.

### GitHub Pages

1. Sign in to GitHub and press **Fork** at the top of this page.
2. In your copy, go to **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab, choose **Publish to GitHub Pages** and press **Run workflow**. Your copy appears at `https://your-name.github.io/chartroom/`.

### Any web server

Copy everything inside the `app` folder to your web server.

### On your own computer

You need [Node.js](https://nodejs.org) 22 or newer. Nothing else gets installed.

```bash
git clone https://github.com/amancollective/chartroom.git
cd chartroom
npm run dev
```

Then open http://localhost:4321.

## Privacy

Chartroom is a web page that does its work inside your browser. Your trade files are read on your computer and your journal is kept in the browser's own storage. There is no server, no account and no tracking. The page loads nothing from other companies and its security policy stops it from contacting any other site.

That also means clearing your browser's data clears your journal. Use **Settings > Save a backup** now and then, and **Restore from a backup** to move to another computer.

## Questions

**Which brokers does it work with?** Any that can export fills as CSV, which is most of them, for stocks, futures, options and crypto.

**Does it connect to my broker?** No. That would mean sharing your login with a server. You download the file and Chartroom reads it.

**Is it free?** Yes. Chartroom is open source and runs in your browser, so there's nothing to pay for.

**Can I use it on my phone?** Yes for reviewing and notes. Importing is easiest on a computer, where your broker's download lands.

## Want help?

Chartroom is made by **Aman Dudeja**. If you'd like it set up for your broker's exports, or a journal built for your trading desk or community, get in touch at **[amandudeja.com](https://amandudeja.com)**.

## Contributing

Bug reports, broker layouts and fixes are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Brand files and rules for the logo are in [docs/brand.md](docs/brand.md).

## Licence

Chartroom is released under the [GNU Affero General Public Licence, version 3](LICENSE). You can use it, change it and host it for free. If you change it and offer it to other people as a service, you share your changes under the same licence, so hosted versions stay as open and private as this one.

The fonts in `app/fonts` keep their own [SIL Open Font Licence](app/fonts/README.md). The Chartroom name and logo are covered by the rules in [docs/brand.md](docs/brand.md#using-the-name-and-logo).

Chartroom is a record-keeping tool. It doesn't give trading or investment advice.
