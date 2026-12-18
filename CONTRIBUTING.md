# Contributing to Chartroom

Thanks for helping. Chartroom is a trading journal that keeps your record on your own device. Changes that keep it private, fast and honest about the numbers are the easiest to accept.

## Before you start

- **Bugs:** open an issue with the "Something's broken" form. Say what you did, what you expected and what you saw.
- **Ideas:** open an issue with the "Idea" form before writing code, so we can agree on the shape first.
- **Small fixes** (typos, docs, a clear bug) can go straight to a pull request.

## Working on the code

You need [Node.js](https://nodejs.org) 22 or newer. There's nothing to install.

```bash
npm run dev     # open http://localhost:4321
npm test        # run the tests
```

How it fits together:

| Path | What it does |
| --- | --- |
| `app/lib/csv.js` | Reads CSV files, whatever the separator or quoting. |
| `app/lib/importer.js` | Recognises columns (symbol, side, quantity, price, time, fees) and reads the fills. |
| `app/lib/trades.js` | Pairs buys and sells into round-trip trades (first in, first out), longs and shorts. |
| `app/lib/stats.js` | Win rate, profit factor, expectancy, drawdown, and breakdowns by tag, day, hour and symbol. |
| `app/lib/chart.js` | Draws the equity curve and bars as SVG. |
| `app/lib/store.js` | Keeps your journal in this browser, with backup and restore. |
| `app/lib/format.js` | Money, prices, dates and durations as people read them. |
| `app/lib/demo.js` | The made-up sample trades. |
| `app/app.js` | The screens: review, trades, import and settings. |
| `app/index.html` | The app page. Open it straight from GitHub Pages or any static host. |
| `app/app.css` | All styling, with the brand colours as CSS variables at the top. |
| `app/fonts/` | The brand fonts, served from the app itself. |
| `scripts/serve.mjs` | A tiny local server for `npm run dev`. No dependencies. |
| `test/` | Tests using Node's built-in test runner. |

## Guidelines

- **No build step and no runtime dependencies.** The `app/` folder is the whole app and must work when copied to any static host.
- **Private by design.** Nothing a person opens or types may leave their browser. No analytics, no fonts or scripts from other sites.
- **Logic lives in `app/lib/`** as plain functions with no DOM access, so it can be tested in Node.
- **Accessible by default.** Everything works with a keyboard, controls have labels, and text keeps at least 4.5:1 contrast.
- **Numbers must be right.** Any change to how trades or statistics are worked out needs a test with figures checked by hand.
- **New broker formats:** add a short made-up example file in `test/fixtures/` in that broker's layout, and a test.
- **Plain language.** Messages and docs are read by people who aren't developers. Say what to do, not what went wrong inside.
- Add or update tests with your change, and run `npm test` before opening a pull request.

## Pull requests

Keep each one to a single change, describe what someone would see before and after, and add a screenshot for anything visual.

By contributing, you agree that your contribution is licensed under the [GNU Affero General Public Licence, version 3](LICENSE).

## Be kind

Assume good intent, keep feedback about the work, and help newcomers. Harassment of any kind isn't welcome here.
