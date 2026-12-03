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

## Live demo

**[Open PR Pay Tracker](https://gregarious-capybara-fe4c84.netlify.app/)** (hosted on Netlify). It works best on a phone,
or in a narrow browser window.

The app is plain HTML, CSS and JavaScript (no build step, no server code). Sample data is generated
on first load, and your changes are saved in your browser (localStorage), so they stay on that device only.

## Project layout

```
demo/
├─ index.html       page shell (phone frame) + SEO and social-preview tags
├─ robots.txt       tells search engines they may index the site
├─ sitemap.xml      the page list for search engines
├─ css/styles.css   all styles, light + dark theme
└─ js/
   ├─ engine.js     pay + PR tax engine (no DOM; can be loaded in Node for testing)
   └─ app.js        screens, translations, sample data, events
```

Each file starts with a comment explaining how it works and a numbered table of contents.

## Editing the code

| To change… | Look in |
|---|---|
| Tax rates or add a tax year | `RULES` at the top of `js/engine.js` |
| Overtime, holiday pay, split shifts | `payHistory()` in `js/engine.js` |
| PR holiday list | `prHolidays()` in `js/engine.js` + `HOLIDAY_NAMES` in `js/app.js` |
| Spanish text | the `ES` list at the top of `js/app.js` (write English in `S('…')`, add the Spanish there) |
| A screen's layout | `home()`, `shift()` (Today), `calendar()`, `options()` (Settings), `alerts()` in `js/app.js` |
| What a button does | its `data-a="…"` name → the matching `case` in the click listener at the end of `js/app.js` |
| Colours | the variables in section 1 of `css/styles.css` (each has a light and a dark value) |
| Sample data | `mockState()` in `js/app.js` |
| Site address (if the URL changes) | `index.html`, `robots.txt` and `sitemap.xml` |

## Tax test cases

The tax engine (`demo/js/engine.js`) matches these cases (simplified method: annualize the period's gross, subtract the
exemption, apply the brackets, take 92%, and divide back to the period):

| Gross (monthly) | SS | Medicare | SINOT | PR tax | Net |
|---|---|---|---|---|---|
| $1,400.00 | $86.80 | $20.30 | $4.20 | $23.08 | **$1,265.62** |
| $1,452.50 | $90.06 | $21.06 | $4.36 | $26.46 | **$1,310.56** |
| $1,505.00 | $93.31 | $21.82 | $4.52 | $29.84 | **$1,355.51** |
| $1,426.25 | $88.43 | $20.68 | $4.28 | $24.77 | **$1,288.09** |

## Design

UI based on a Figma design. Font: Inter. Colors: purple `#474FAD`, money green `#426B1F`, deduction red `#A32D2D`.

## Roadmap

- Accounts and sync between devices
- iOS and Android apps (Capacitor wrapper) with real phone notifications
- Choferil and filing-status options
