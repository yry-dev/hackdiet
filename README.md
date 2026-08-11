# Hacker's Diet

A single-page weight tracker built on the method from John Walker's
[*The Hacker's Diet*](https://www.fourmilab.ch/hackdiet/e4/): weigh yourself
every morning, plot the number, and pay attention to the smoothed **trend**
rather than the day-to-day noise.

Vue 3 + Tailwind CSS. Everything is stored in your browser's `localStorage` —
no accounts, no server, no network requests at all.

## Running it

```sh
npm install
npm run dev      # development server
npm run build    # production build into dist/
npm test         # unit tests
```

The build is fully static and uses relative asset paths, so `dist/` can be
dropped on any static host or opened from a file share.

## What it does

- **Log** a weight, an exercise rung (0–48), a flag, and a note for any day.
  The monthly view shows every day of the month, so skipped days are visible.
  Alongside them the log shows two **calculated, non-editable** columns:
  **Trend**, and **Var.** — the day's weight minus the trend, written green
  when you are below the trend and red when above. Var. is what tells you a
  three-pound jump was water rather than fat: it swings about while the trend
  it is measured against barely moves.
- **Chart** the daily scale readings as points with the trend drawn through
  them, plus an optional goal line and the exercise rungs on their own scale.
  Presets for 1 month, 3 months (a quarter), 6 months, 1 year and everything,
  plus a **custom** start and end date. The statistics above the chart always
  describe the range you are looking at, so narrowing to a single month tells
  you that month's rate and calorie balance.
- **Statistics**: current trend, weekly rate of change, the daily calorie
  deficit or excess that rate implies, and BMI.
- **Diet calculator**: give it a goal weight and a daily calorie balance and it
  tells you when you get there — or give it a target date and it tells you the
  balance you need.
- **Import and export**, on its own tab and from the Backup button in the
  header: CSV in the same format as Hacker's Diet Online, plus a full JSON
  backup that is a byte-for-byte dump of what is held in local storage,
  settings and plan included. Restoring puts all of it back.

Weights are stored internally in kilograms, so switching between kg, lb and
stone is purely a display change and never rewrites your log.

## The arithmetic

Every formula is ported from the
[Fourmilab reference implementation](https://github.com/Fourmilab/hackers_diet_online)
(`src/hdiet.w`) and cross-checked against the book. Source line references are
in the comments of each module.

**Trend** — an exponentially smoothed moving average, the book's "10% rule"
(`monthlog::computeTrend`):

```
T_n = T_(n-1) + (W_n - T_(n-1)) / 10
```

The first recorded weight seeds the trend. Days without a weigh-in carry the
previous trend forward unchanged. Worked example from the Pencil and Paper
chapter: a weight of 171.5 against a previous trend of 173.2 gives 173.0.

**Variance** — the day's deviation from the trend (`hdiet.w:1768`), shown only
for days that have both a weight and a trend:

```
var = weight - trend
```

Written with an explicit sign, except when it rounds to zero, which is printed
bare and coloured neutrally rather than as a misleading "+0.0"
(`monthlog::var`, hdiet.w:2024).

**Rate of change** — the slope of a least-squares line fitted to the trend
series (`trendfit::fitSlope`):

```
slope = (n·Σxy - Σx·Σy) / (n·Σx² - (Σx)²)
```

**Calorie balance** — a pound of fat is about 3500 calories, a kilogram about
7716 (`CALORIES_PER_WEIGHT_UNIT`):

```
daily_calories = slope_per_day × calories_per_weight_unit
```

The book's worked example: a trend that falls from 167 to 160 lb over 31 days
is a deficit of about 790 calories a day. The tests assert exactly that.

**Diet plan** — `user::dietPlanLimits`, which also refuses any plan whose
calorie balance points the opposite way from the goal:

```
days_to_goal = (goal - start) / (daily_balance / calories_per_weight_unit)
```

## Layout

```
src/
  lib/          pure, dependency-free, unit-tested
    trend.js      the trend and its slope
    stats.js      rate of change, calorie balance, BMI
    planner.js    the diet calculator
    units.js      weight and energy conversion
    csv.js        Fourmilab-compatible import/export
    dates.js      ISO calendar-date helpers
    ticks.js      axis tick selection
    window.js     chart date-range presets and resolution
    coerce.js     input coercion shared by forms and storage
    storage.js    versioned localStorage
  stores/
    useDiary.js   reactive log and derived series
  components/     the UI
```

All the arithmetic lives in `lib/` with no Vue dependency, which is why it can
be tested directly against the book's published examples.

## A caveat

This is a tool for looking at your own numbers, not medical advice. The calorie
model is the book's deliberately simple one — a fixed 3500 calories per pound —
which is good enough to steer by and not a physiological claim.

## Credit

The method, and all of the formulas, are John Walker's. The original book and
the reference web tool are at [fourmilab.ch/hackdiet](https://www.fourmilab.ch/hackdiet/e4/).
