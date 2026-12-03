/* =====================================================================================================
   PR Pay Tracker: pay + Puerto Rico tax engine
   -----------------------------------------------------------------------------------------------------
   Pure math: no screen, no DOM, no saved data. Give it shifts and jobs, get back pay and taxes.
   Loaded first by index.html, so its functions are globals that js/app.js uses.
   It also runs in Node for testing:  const E = require('./engine.js');

   CONTENTS
     1. Tax rules per year (RULES)          → change rates here when Hacienda / the SSA update them
     2. Taxes for one pay period (taxes)
     3. Date + time helpers
     4. Workweek boundaries (weekStartAt)
     5. Puerto Rico holidays (prHolidays)
     6. Pay history: every shift's pay and taxes (payHistory)   ← the heart of the app
     7. Home screen ranges + chart bars (rangeSummary)
     8. Paydays (nextPayday, prevPayday)

   DATA SHAPES (plain objects, as saved by app.js)
     Shift   { id, jobId, date:"YYYY-MM-DD", start:"HH:MM", end:"HH:MM", brk: break minutes,
               tips: $, meal: true if worked through the meal break, note }
             An end time earlier than the start means the shift ends the next day (e.g. 23:00 → 07:00).
     Job     { id, name, rate: $/hr, ot: overtime multiplier (1.5), hol: holiday multiplier (1.5 / 2 / 1 = none),
               freq: "weekly" | "biweekly" | "semimonthly" | "monthly", anchor: a known payday (weekly/biweekly),
               start / end / brk: usual shift, tips: true/false, round: punch rounding 0 / 6 / 15 minutes,
               meal: meal-penalty multiplier (0.5 = half an hour's extra pay; 0 = none),
               deds: [{ name, amount }] per paycheck, ytdWages + ytdYear: gross earned before using the app }
     Profile { sinot: true/false, incomeTax: true/false, dependents, deductions: $ per year, extra: $ per paycheck }

   MONEY: every amount is rounded to cents with r2() at the same points as a real pay stub, so totals
   can differ from a stub by a cent or two at most.
   ===================================================================================================== */

/* ----- 1. Tax rules per year ------------------------------------------------------------------------
   ssRate / ssBase       Social Security rate and the yearly wage limit it stops at
   med                   Medicare rate (no limit)
   sinotRate / sinotBase SINOT (PR disability insurance) rate and the yearly wage limit
   pers / dep            personal exemption and the exemption per dependent ($ per year)
   br                    PR income tax brackets: [over this income, base tax, rate on the excess]
   f / hi / fHi          the tax due is f (92%) of the bracket tax, or fHi (95%) when yearly income is over hi
   To add a year, copy the latest block, change the year and the numbers that changed. */
const RULES = {
  2025: { ssRate: .062, ssBase: 176100, med: .0145, sinotRate: .003, sinotBase: 9000, pers: 3500, dep: 2500,
          br: [[0, 0, 0], [9000, 0, .07], [25000, 1120, .14], [41500, 3430, .25], [61500, 8430, .33]], f: .92, hi: 100000, fHi: .95 },
  2026: { ssRate: .062, ssBase: 184500, med: .0145, sinotRate: .003, sinotBase: 9000, pers: 3500, dep: 2500,
          br: [[0, 0, 0], [9000, 0, .07], [25000, 1120, .14], [41500, 3430, .25], [61500, 8430, .33]], f: .92, hi: 100000, fHi: .95 },
};
/** Rules for a year. A year with no block uses the closest one (update this when adding a year). */
const rulesFor = y => RULES[y] || (y < 2025 ? RULES[2025] : RULES[2026]);
/** Round to cents, halves away from zero (the tiny 1e-9 stops 0.125 becoming 0.12 from float error). */
const r2 = x => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;

/* ----- 2. Taxes for one pay period ------------------------------------------------------------------ */

/** PR income tax on a yearly taxable income `t`, from the bracket table (before the 92% / 95% factor). */
function bracketTax(R, t) {
  if (t <= 0) return 0;
  let b = R.br[0];
  for (const x of R.br) if (t > x[0]) b = x;
  return b[1] + b[2] * (t - b[0]);
}
/**
 * Taxes withheld from one pay period.
 * Income tax uses the simplified method: annualize the period's gross → subtract exemptions → brackets
 * → × 92% (95% over $100k) → divide back to one period.
 * @param {number} gross    gross pay for the period
 * @param {number} periods  pay periods per year (52 = weekly)
 * @param {object} P        the tax Profile (see DATA SHAPES)
 * @param {number} ytd      gross already earned this year BEFORE this period (for the SS and SINOT limits)
 * @param {number} year     tax year, picks the RULES
 * @returns {{ss, med, sinot, pr, net}} Social Security, Medicare, SINOT, PR income tax, and what's left
 */
function taxes(gross, periods, P, ytd, year) {
  const R = rulesFor(year);
  const capped = base => Math.min(Math.max(base - ytd, 0), gross);   // part of this gross still under a yearly limit
  const ss = r2(capped(R.ssBase) * R.ssRate);
  const med = r2(gross * R.med);
  const sinot = P.sinot === false ? 0 : r2(capped(R.sinotBase) * R.sinotRate);
  const annual = gross * periods;
  const taxable = annual - R.pers - R.dep * (+P.dependents || 0) - (+P.deductions || 0);
  const f = annual > R.hi ? R.fHi : R.f;
  // P.incomeTax === false: no PR income tax withheld (e.g. young-worker exemption); extra withholding still applies.
  const pr = P.incomeTax === false ? r2(+P.extra || 0) : r2(bracketTax(R, taxable) * f / periods + (+P.extra || 0));
  return { ss, med, sinot, pr, net: gross - ss - med - sinot - pr };
}

/* ----- 3. Date + time helpers -----------------------------------------------------------------------
   Dates are "YYYY-MM-DD" strings, handled in UTC so the viewer's time zone never shifts a day.
   Times are "HH:MM" strings (24-hour). */
const D = s => new Date(s + 'T00:00:00Z');                       // "YYYY-MM-DD" → Date
const iso = d => d.toISOString().slice(0, 10);                   // Date → "YYYY-MM-DD"
const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = s => D(s).getUTCDay();                               // day of week, 0 = Sunday
const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();   // days in month m (0-based)
/** Add n months; the day is clamped to the month's length (Jan 31 + 1 month → Feb 28). */
function addMonths(s, n) {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return iso(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, dim(t.getUTCFullYear(), t.getUTCMonth())))));
}
const monthStart = s => s.slice(0, 8) + '01';                    // first day of the date's month
const weekStartOf = (s, ws) => addDays(s, -((dow(s) - ws + 7) % 7));   // date the week starts (week starts on day ws)
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };   // "HH:MM" → minutes after midnight
/** Length of a shift in minutes, break included. An end at or before the start means it ends the next day. */
const spanMins = s => { let span = mins(s.end) - mins(s.start); return span <= 0 ? span + 1440 : span; };
/** Hours worked in a shift (break taken out), before any punch rounding. */
const hours = s => Math.max(0, spanMins(s) - (+s.brk || 0)) / 60;

/* ----- 4. Workweek boundaries -----------------------------------------------------------------------
   Moments are "absolute minutes": minutes since 1970-01-01 00:00 in local clock time (1440 per day).
   That makes a shift that crosses midnight, or the workweek start, simple subtraction.
   The workweek starts on day `ws` (0 = Sunday … 6 = Saturday) at clock time `wt` ("HH:MM"),
   e.g. ws = 5, wt = "00:00" is Friday 12:00 AM. It is also treated as the pay week. */
const dayNum = s => Math.round(D(s) / 864e5);                    // "YYYY-MM-DD" → days since 1970-01-01
const dateOfMin = m => iso(new Date(Math.floor(m / 1440) * 864e5));   // absolute minute → its date
/** The absolute minute when the workweek containing minute `m` started. Used as each week's id. */
function weekStartAt(m, ws, wt = '00:00') {
  const d = Math.floor(m / 1440), dw = (d + 4) % 7;  // 1970-01-01 was a Thursday
  let c = (d - ((dw - ws + 7) % 7)) * 1440 + mins(wt);
  if (c > m) c -= 7 * 1440;
  return c;
}

/* ----- 5. Puerto Rico holidays ----------------------------------------------------------------------
   The actual dates of PR's 15 official holidays (not "observed" Mondays). Employers choose which they pay;
   the user switches them on/off in Settings. To add or remove a holiday, edit the list in prHolidays()
   and its name in HOLIDAY_NAMES (js/app.js). */

/** Date of the n-th weekday `wd` (0 = Sunday) of month `m` (0 = January) in year `y`. n = -1 → the last one. */
function nthWeekday(y, m, wd, n) {
  if (n > 0) { const first = new Date(Date.UTC(y, m, 1)).getUTCDay(); return iso(new Date(Date.UTC(y, m, 1 + ((wd - first + 7) % 7) + 7 * (n - 1)))); }
  const lastDay = dim(y, m), last = new Date(Date.UTC(y, m, lastDay)).getUTCDay();
  return iso(new Date(Date.UTC(y, m, lastDay - ((last - wd + 7) % 7))));
}
/** Easter Sunday for year y (the standard "anonymous Gregorian" formula). Good Friday is 2 days before. */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31),
    da = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(new Date(Date.UTC(y, mo - 1, da)));
}
/** PR's official holidays for year y: [{ id, date }]. The ids are the keys of HOLIDAY_NAMES in app.js. */
function prHolidays(y) {
  const f = (m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return [
    { id: 'newyear', date: f(1, 1) }, { id: 'kings', date: f(1, 6) }, { id: 'mlk', date: nthWeekday(y, 0, 1, 3) },
    { id: 'presidents', date: nthWeekday(y, 1, 1, 3) }, { id: 'abolition', date: f(3, 22) }, { id: 'goodfriday', date: addDays(easter(y), -2) },
    { id: 'memorial', date: nthWeekday(y, 4, 1, -1) }, { id: 'july4', date: f(7, 4) }, { id: 'constitution', date: f(7, 25) },
    { id: 'labor', date: nthWeekday(y, 8, 1, 1) }, { id: 'columbus', date: nthWeekday(y, 9, 1, 2) }, { id: 'veterans', date: f(11, 11) },
    { id: 'discovery', date: f(11, 19) }, { id: 'thanksgiving', date: nthWeekday(y, 10, 4, 4) }, { id: 'christmas', date: f(12, 25) },
  ];
}

/* ----- 6. Pay history -------------------------------------------------------------------------------- */

/**
 * Every shift's pay and its share of its week's taxes. Nothing is stored: the app calls this again whenever
 * data or settings change, so editing a job or a tax setting updates all of history.
 *
 * Rules, in the order they are applied (steps 0–2 below):
 *  - Each job is handled on its own (each employer has its own SS / SINOT limits); limits reset Jan 1.
 *  - Punch rounding (job.round) moves start and end to the nearest 6 or 15 minutes first.
 *  - Overtime: hours over 8 in one day, then regular hours over 40 in a workweek (never counted twice).
 *  - A shift that crosses the workweek start is SPLIT there, like on a real pay stub: hours before count in
 *    the earlier week and paycheck, hours after in the next. Each piece is one result row (part 1 of 2, 2 of 2).
 *  - Holiday pay: regular hours worked ON a holiday date (by the clock) are paid × job.hol (1 = none). They still
 *    count toward the 40 regular hours; overtime hours keep the overtime rate.
 *  - Taxes are worked out per workweek (52 periods a year) and shared among that week's shifts by gross.
 *  - Other deductions (job.deds) come out after taxes, shared the same way.
 *
 * @param {Shift[]} shifts   all saved shifts
 * @param {Job[]}   jobs     all jobs
 * @param {object}  P        tax Profile
 * @param {number}  ws       workweek start day (0 = Sunday)
 * @param {string}  wt       workweek start time "HH:MM"
 * @param {Set<string>} holidays  paid holiday dates "YYYY-MM-DD"
 * @returns {object[]} one row per shift (two for a split shift), sorted by start:
 *   { shift (the Shift object), date, start (absolute minute), week (id = absolute minute it starts), part, parts,
 *     jobId, hours, ot (overtime hours), hol (holiday hours), meal ($), gross, ss, med, sinot, pr, tax, ded, net }
 */
function payHistory(shifts, jobs, P, ws, wt = '00:00', holidays = new Set()) {
  const out = [];
  const holidayMins = (a, b) => {                       // minutes of [a, b) that fall on a holiday date
    let m = 0;
    for (let x = a; x < b;) { const y = Math.min(b, (Math.floor(x / 1440) + 1) * 1440); if (holidays.has(dateOfMin(x))) m += y - x; x = y; }
    return m;
  };
  const push = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v);   // add v to the list at map key k
  const byJob = new Map();
  for (const s of shifts) push(byJob, s.jobId, s);
  for (const [jobId, list] of byJob) {
    const job = jobs.find(j => j.id === jobId);
    if (!job) continue;

    // 0. Punch rounding (job.round = 0, 6 or 15 minutes): start and end go to the nearest step, like a time clock.
    const step = +job.round || 0, roundTo = m => step ? Math.round(m / step) * step : m;
    const clock = s => {
      const raw = dayNum(s.date) * 1440 + mins(s.start);
      const start = roundTo(raw), end = roundTo(raw + spanMins(s)), span = Math.max(0, end - start);
      return { start, end, span, h: Math.max(0, span - (+s.brk || 0)) / 60 };
    };

    // 1. Daily overtime (over 8 hours) by the day a shift starts; then cut each shift at the workweek start.
    const segs = [], days = new Map();
    for (const s of list) push(days, s.date, s);
    for (const ds of days.values()) {
      const dh = ds.reduce((a, s) => a + clock(s).h, 0), dr = Math.min(dh, 8);
      for (const s of ds) {
        const { start, end, span, h } = clock(s), reg = dh ? dr * h / dh : 0;
        if (!span) continue;
        const cut = weekStartAt(end - 0.001, ws, wt);              // a workweek start inside the shift?
        const pieces = cut > start ? [[start, cut], [cut, end]] : [[start, end]];
        let regLeft = reg;                                         // regular hours come first, overtime last
        pieces.forEach(([a, b], i) => {
          const ph = h * (b - a) / span, pr = Math.min(ph, regLeft);
          regLeft -= pr;
          segs.push({ shift: s, start: a, date: dateOfMin(a), week: weekStartAt(a, ws, wt), part: i + 1, parts: pieces.length,
                      h: ph, reg: pr, ot: ph - pr, hol: h * holidayMins(a, b) / span, tips: (+s.tips || 0) * (ph / (h || 1)),
                      // Meal penalty (worked through the meal period): 1 hour × rate × job.meal (0.5 = PR's usual half-time extra).
                      // Paid on the shift's first part; it's pay, not extra hours, so it doesn't count toward overtime.
                      meal: i === 0 && s.meal ? r2(job.rate * (job.meal ?? 0.5)) : 0 });
        });
      }
    }

    // 2. Weekly overtime (over 40 regular hours) and taxes, per tax year and workweek.
    const years = new Map();
    for (const g of segs) push(years, g.date.slice(0, 4), g);
    // Other deductions (health insurance…) are per paycheck: turned into a per-week amount and taken from weeks you worked.
    const perYear = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 }[job.freq] || 52;
    const dedWeek = (job.deds || []).reduce((a, d) => a + (+d.amount || 0), 0) * perYear / 52;
    for (const [y, ys] of years) {
      let ytd = +job.ytdYear === +y ? +job.ytdWages || 0 : 0;   // wages from this job earlier in the year, before the app
      const weeks = new Map();
      for (const g of ys) push(weeks, g.week, g);
      for (const w of [...weeks.keys()].sort((a, b) => a - b)) {
        const wk = weeks.get(w).sort((a, b) => a.start - b.start);
        let weekReg = 0;
        for (const g of wk) {
          const r = Math.min(g.reg, Math.max(0, 40 - weekReg));
          g.ot += g.reg - r; g.reg = r; weekReg += r;
          g.holReg = g.h ? g.reg * g.hol / g.h : 0;            // regular hours that fall on the holiday
          const holExtra = g.holReg * job.rate * ((job.hol ?? 1.5) - 1);
          g.gross = r2(g.reg * job.rate + g.ot * job.rate * job.ot + holExtra + (job.tips ? g.tips : 0) + g.meal);
        }
        const wg = wk.reduce((a, g) => a + g.gross, 0);
        const t = taxes(wg, 52, P, ytd, +y);
        ytd += wg;
        for (const g of wk) {
          const sh = wg ? g.gross / wg : 0;
          const ss = r2(t.ss * sh), med = r2(t.med * sh), sinot = r2(t.sinot * sh), pr = r2(t.pr * sh), ded = r2(dedWeek * sh);
          out.push({ shift: g.shift, date: g.date, start: g.start, week: g.week, part: g.part, parts: g.parts, jobId,
                     hours: g.h, ot: g.ot, hol: (job.hol ?? 1.5) > 1 ? g.holReg : 0, meal: g.meal, gross: g.gross,
                     ss, med, sinot, pr, tax: ss + med + sinot + pr, ded, net: g.gross - ss - med - sinot - pr - ded });
        }
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
/** Add up result rows from payHistory (for a day, a week, a range…). */
const totals = rs => rs.reduce((t, r) => ({ gross: t.gross + r.gross, ss: t.ss + r.ss, med: t.med + r.med, sinot: t.sinot + r.sinot,
  pr: t.pr + r.pr, net: t.net + r.net, hours: t.hours + r.hours, ot: t.ot + r.ot, hol: t.hol + (r.hol || 0),
  meal: t.meal + (r.meal || 0), ded: t.ded + (r.ded || 0) }),
  { gross: 0, ss: 0, med: 0, sinot: 0, pr: 0, net: 0, hours: 0, ot: 0, hol: 0, meal: 0, ded: 0 });

/* ----- 7. Home screen ranges + chart bars ----------------------------------------------------------- */

/**
 * Totals, chart bars and "vs previous period" for one range pill on Home.
 *   1W: last 7 days, a bar per day      1M: last 4 weeks, a bar per week
 *   3M / 6M / 1Y: this month and the 2 / 5 / 11 before it, a bar per month
 *   YTD: Jan 1 → today, by month        ALL: first shift → today, a bar per year
 * The comparison (`change`) is null (shown as "—") unless the data covers the whole previous period.
 * @param {string} range   '1W' | '1M' | '3M' | '6M' | 'YTD' | '1Y' | 'ALL'
 * @param {string} today   "YYYY-MM-DD"
 * @param {object[]} rs    rows from payHistory, sorted by date
 * @param {string} locale  for the bar labels ('en-US' or 'es-PR')
 */
function rangeSummary(range, today, rs, locale = 'en-US') {
  const ms = monthStart(today);
  let start, prevStart = null, prevEnd = null, prev = null;
  if (range === '1W') { start = addDays(today, -6); prevStart = addDays(today, -13); prevEnd = addDays(today, -7); prev = 'past week'; }
  else if (range === '1M') { start = addDays(today, -27); prevStart = addDays(today, -55); prevEnd = addDays(today, -28); prev = 'past month'; }
  else if (range === 'YTD') { start = today.slice(0, 4) + '-01-01'; prevStart = addMonths(start, -12); prevEnd = addMonths(today, -12); prev = 'last year'; }
  else if (range === 'ALL') { start = rs.length ? (rs[0].date < today ? rs[0].date : today) : today; }
  else {
    const n = { '3M': 3, '6M': 6, '1Y': 12 }[range];
    start = addMonths(ms, -(n - 1)); prevStart = addMonths(start, -n); prevEnd = addMonths(today, -n);
    prev = { 3: 'past 3 months', 6: 'past 6 months', 12: 'past year' }[n];
  }
  const inR = rs.filter(r => r.date >= start && r.date <= today);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1).replace('.', '');
  const fmt = (s, o) => cap(D(s).toLocaleDateString(locale, { timeZone: 'UTC', ...o }));
  const bars = [];
  if (range === '1W') for (let d = start; d <= today; d = addDays(d, 1)) bars.push({ label: fmt(d, { weekday: 'short' }), s: d, e: d });
  else if (range === '1M') for (let i = 0; i < 4; i++) { const s = addDays(start, 7 * i); bars.push({ label: 'Week ' + (i + 1), s, e: addDays(s, 6) }); }
  else if (range === 'ALL') for (let y = +start.slice(0, 4); y <= +today.slice(0, 4); y++) bars.push({ label: String(y), s: y === +start.slice(0, 4) ? start : y + '-01-01', e: y + '-12-31' });
  else for (let m = start; m <= today; m = addMonths(m, 1))
    bars.push({ label: fmt(m, { month: 'short' }), sub: m === start || m.slice(5, 7) === '01' ? m.slice(0, 4) : '', s: m, e: addDays(addMonths(m, 1), -1) });
  for (const b of bars) b.net = inR.filter(r => r.date >= b.s && r.date <= b.e).reduce((a, r) => a + r.net, 0);
  let change = null;
  const earliest = rs.length ? rs[0].date : null;
  if (prev && earliest && earliest <= addDays(prevStart, 7)) {     // only if data covers the previous period
    const pn = rs.filter(r => r.date >= prevStart && r.date <= prevEnd).reduce((a, r) => a + r.net, 0);
    change = inR.reduce((a, r) => a + r.net, 0) - pn;
  }
  const title = { '1W': 'Net pay by day', '1M': 'Net pay by week', 'ALL': 'Net pay by year' }[range] || 'Net pay by month';
  return { start, end: today, title, totals: totals(inR), bars, change, prev };
}

/* ----- 8. Paydays ----------------------------------------------------------------------------------
   Weekly / biweekly: counted from a known payday (job.anchor). Semimonthly: the 15th and the last day.
   Monthly: the last day. Used for payday notifications. */

/** The first payday on or after `from` ("YYYY-MM-DD"), or null if a weekly/biweekly job has no known payday. */
function nextPayday(job, from) {
  if (job.freq === 'weekly' || job.freq === 'biweekly') {
    if (!job.anchor) return null;
    const step = job.freq === 'weekly' ? 7 : 14;
    const diff = (D(from) - D(job.anchor)) / 864e5;
    return addDays(job.anchor, Math.ceil(diff / step) * step);
  }
  const [y, m] = from.split('-').map(Number);
  const last = `${from.slice(0, 7)}-${String(dim(y, m - 1)).padStart(2, '0')}`;
  if (job.freq === 'semimonthly') return from <= from.slice(0, 8) + '15' ? from.slice(0, 8) + '15' : last;
  return last;
}
/** The payday before payday `p` (so a paycheck covers work from prevPayday up to the day before p). */
function prevPayday(job, p) {
  if (job.freq === 'weekly') return addDays(p, -7);
  if (job.freq === 'biweekly') return addDays(p, -14);
  const lastOfPrev = addDays(monthStart(p), -1);
  if (job.freq === 'semimonthly') return p.slice(8) === '15' ? lastOfPrev : p.slice(0, 8) + '15';
  return lastOfPrev;
}
// In Node (tests), export the functions; in the browser they are already globals for app.js.
if (typeof module !== 'undefined') module.exports = { taxes, payHistory, rangeSummary, nextPayday, prevPayday, hours, addMonths, totals, r2, weekStartAt, dayNum, prHolidays };
