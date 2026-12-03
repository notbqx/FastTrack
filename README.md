# PR Pay Tracker

A mobile-first app for workers in **Puerto Rico**: log your shifts and see your **gross and net pay**, with
PR taxes (Social Security, Medicare, SINOT, PR income tax) calculated automatically.

> **Estimates only.** Real withholding uses Hacienda's tables and your Form 499 R-4 choices.
> Always compare with your pay stub.

## Features

- **Home:** net pay, gross pay, hours and overtime for 1W / 1M / 3M / 6M / YTD / 1Y / ALL, a bar chart
  of net pay, a comparison with the previous period, and a breakdown of taxes and deductions.
- **Today:** log or edit a shift (start, end, break). The form is pre-filled with your usual shift,
  and a live preview shows net pay, gross pay and hours.
- **Calendar:** a month view with worked days marked. Tap a day to see its pay or edit it.
- **Settings:** jobs, taxes, paid holidays, language (English / Español), light / dark theme,
  workweek start, CSV export.
- **Notifications:** reminders to log shifts, payday, weekly summary, overtime warnings.

### Pay rules
- Overtime at 1.5×, counted **daily (over 8 hours)** and **weekly (over 40 hours)**, never twice.
- A workweek can start on any day and time. A shift that crosses it is split between the two pay weeks.
- **PR holiday pay** for all 15 official holidays (1.5×, 2× or none per job; each holiday can be turned on or off).
- Pay-stub details: punch rounding (6 or 15 min), meal-break penalty, per-paycheck deductions
  (e.g. health insurance), and wages earned earlier in the year before using the app.

### PR taxes
- Social Security 6.2% (up to the annual wage base) and Medicare 1.45%
- SINOT 0.3% on the first $9,000 of wages per year
- PR income tax by bracket (92% / 95% of the computed tax), $3,500 personal exemption, $2,500 per dependent
- A switch to turn off PR income tax withholding (young-worker exemption)
- No federal income tax on PR-source wages for bona fide residents (IRC §933)

Rates are kept per year in the engine, so a new tax year is easy to add.

## Running it

The demo is plain HTML, CSS and JavaScript, with no build step and no server code.
Serve the `demo/` folder with any static server (opening it with `file://` breaks the routes), for example:

```bash
npx serve demo
```

Sample data is generated on first load, and your changes are saved in the browser (localStorage).

## Project layout

```
demo/
├─ index.html       page shell (phone frame, screens, bottom nav)
├─ css/styles.css   all styles, light + dark theme
└─ js/
   ├─ engine.js     pay + PR tax engine (no DOM; can be loaded in Node for testing)
   └─ app.js        screens, translations, sample data, events
PayTracker.Core/    the original C# pay/tax calculator
PayTracker.Tests/   xUnit tests for the C# calculator
_archive/           earlier full-stack version (Blazor Server, sign-in, SQLite)
```

## Tests

The tax engine must match these cases (simplified method: annualize the period's gross, subtract the
exemption, apply the brackets, take 92%, and divide back to the period):

| Gross (monthly) | SS | Medicare | SINOT | PR tax | Net |
|---|---|---|---|---|---|
| $1,400.00 | $86.80 | $20.30 | $4.20 | $23.08 | **$1,265.62** |
| $1,452.50 | $90.06 | $21.06 | $4.36 | $26.46 | **$1,310.56** |
| $1,505.00 | $93.31 | $21.82 | $4.52 | $29.84 | **$1,355.51** |
| $1,426.25 | $88.43 | $20.68 | $4.28 | $24.77 | **$1,288.09** |

Run the C# tests with:

```bash
dotnet test
```

## Design

UI based on a Figma design. Font: Inter. Colors: purple `#474FAD`, money green `#426B1F`, deduction red `#A32D2D`.

## Roadmap

- Accounts and sync between devices
- iOS and Android apps (Capacitor wrapper) with real phone notifications
- Choferil and filing-status options
