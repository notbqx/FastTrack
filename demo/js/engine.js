/* ===== Pay + Puerto Rico tax engine (port of PayTracker.Core; same test cases) ===== */
const RULES = {
  2025: { ssRate: .062, ssBase: 176100, med: .0145, sinotRate: .003, sinotBase: 9000, pers: 3500, dep: 2500,
          br: [[0, 0, 0], [9000, 0, .07], [25000, 1120, .14], [41500, 3430, .25], [61500, 8430, .33]], f: .92, hi: 100000, fHi: .95 },
  2026: { ssRate: .062, ssBase: 184500, med: .0145, sinotRate: .003, sinotBase: 9000, pers: 3500, dep: 2500,
          br: [[0, 0, 0], [9000, 0, .07], [25000, 1120, .14], [41500, 3430, .25], [61500, 8430, .33]], f: .92, hi: 100000, fHi: .95 },
};
const rulesFor = y => RULES[y] || (y < 2025 ? RULES[2025] : RULES[2026]); // no file for a year → closest year
const r2 = x => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;       // cents, halves away from zero

function bracketTax(R, t) {
  if (t <= 0) return 0;
  let b = R.br[0];
  for (const x of R.br) if (t > x[0]) b = x;
  return b[1] + b[2] * (t - b[0]);
}
/* One pay period: annualize → exemptions → brackets → × 92% (95% over $100k) → back to the period. */
function taxes(gross, periods, P, ytd, year) {
  const R = rulesFor(year);
  const capped = base => Math.min(Math.max(base - ytd, 0), gross);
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

/* Dates are "YYYY-MM-DD" strings, handled in UTC so time zones never shift a day. */
const D = s => new Date(s + 'T00:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = s => D(s).getUTCDay();
const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
function addMonths(s, n) {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return iso(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, dim(t.getUTCFullYear(), t.getUTCMonth())))));
}
const monthStart = s => s.slice(0, 8) + '01';
const weekStartOf = (s, ws) => addDays(s, -((dow(s) - ws + 7) % 7));
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const spanMins = s => { let span = mins(s.end) - mins(s.start); return span <= 0 ? span + 1440 : span; }; // ends after midnight
const hours = s => Math.max(0, spanMins(s) - (+s.brk || 0)) / 60;

/* Workweek boundaries. Times are "absolute minutes" (minutes since 1970-01-01, in local clock time).
   The workweek starts on day `ws` (0 = Sunday) at clock time `wt` ("HH:MM"), e.g. Friday 00:00. */
const dayNum = s => Math.round(D(s) / 864e5);
const dateOfMin = m => iso(new Date(Math.floor(m / 1440) * 864e5));
function weekStartAt(m, ws, wt = '00:00') {          // start of the workweek that contains minute m
  const d = Math.floor(m / 1440), dw = (d + 4) % 7;  // 1970-01-01 was a Thursday
  let c = (d - ((dw - ws + 7) % 7)) * 1440 + mins(wt);
  if (c > m) c -= 7 * 1440;
  return c;
}

/* Puerto Rico's official holidays for a year (the actual dates; check which ones your employer pays). */
function nthWeekday(y, m, wd, n) {                    // n-th weekday wd (0=Sun) of month m (0-based); n=-1 → last
  if (n > 0) { const first = new Date(Date.UTC(y, m, 1)).getUTCDay(); return iso(new Date(Date.UTC(y, m, 1 + ((wd - first + 7) % 7) + 7 * (n - 1)))); }
  const lastDay = dim(y, m), last = new Date(Date.UTC(y, m, lastDay)).getUTCDay();
  return iso(new Date(Date.UTC(y, m, lastDay - ((last - wd + 7) % 7))));
}
function easter(y) {                                  // Gregorian Easter Sunday (anonymous algorithm)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31),
    da = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(new Date(Date.UTC(y, mo - 1, da)));
}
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

/* Every shift's pay and its share of its week's taxes. Per job (each employer has its own caps), caps reset Jan 1.
   Overtime: over 8 hours in a shift's day, then over 40 regular hours in a workweek (never counted twice).
   A shift that crosses the workweek start is SPLIT there, like on a real pay stub: the hours before count in the
   old week/paycheck, the hours after in the new one. Each piece is one result row (part 1 of 2, 2 of 2).
   Holiday pay: regular hours worked ON a holiday date (by the clock) are paid × job.hol (default 1.5; 1 = none).
   They still count as regular hours toward 40; overtime hours are paid the overtime rate. */
function payHistory(shifts, jobs, P, ws, wt = '00:00', holidays = new Set()) {
  const out = [];
  const holidayMins = (a, b) => {                       // minutes of [a, b) that fall on a holiday date
    let m = 0;
    for (let x = a; x < b;) { const y = Math.min(b, (Math.floor(x / 1440) + 1) * 1440); if (holidays.has(dateOfMin(x))) m += y - x; x = y; }
    return m;
  };
  const push = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v);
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
const totals = rs => rs.reduce((t, r) => ({ gross: t.gross + r.gross, ss: t.ss + r.ss, med: t.med + r.med, sinot: t.sinot + r.sinot,
  pr: t.pr + r.pr, net: t.net + r.net, hours: t.hours + r.hours, ot: t.ot + r.ot, hol: t.hol + (r.hol || 0),
  meal: t.meal + (r.meal || 0), ded: t.ded + (r.ded || 0) }),
  { gross: 0, ss: 0, med: 0, sinot: 0, pr: 0, net: 0, hours: 0, ot: 0, hol: 0, meal: 0, ded: 0 });

/* Range pills. 1W: last 7 days by day · 1M: last 4 weeks by week · 3M/6M/1Y: months ·
   YTD: Jan 1 → today by month · ALL: first shift → today by year. */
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

/* Paydays: weekly/biweekly from a known payday; semimonthly 15th + last day; monthly last day. */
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
function prevPayday(job, p) {
  if (job.freq === 'weekly') return addDays(p, -7);
  if (job.freq === 'biweekly') return addDays(p, -14);
  const lastOfPrev = addDays(monthStart(p), -1);
  if (job.freq === 'semimonthly') return p.slice(8) === '15' ? lastOfPrev : p.slice(0, 8) + '15';
  return lastOfPrev;
}
if (typeof module !== 'undefined') module.exports = { taxes, payHistory, rangeSummary, nextPayday, prevPayday, hours, addMonths, totals, r2, weekStartAt, dayNum, prHolidays };
