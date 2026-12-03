/* =====================================================================================================
   PR Pay Tracker: screens, saved data and events
   -----------------------------------------------------------------------------------------------------
   Uses the math in js/engine.js (payHistory, taxes, rangeSummary…), which index.html loads first.

   HOW IT WORKS
   - Everything the user saves lives in one object, `state` (jobs, shifts, settings). It is stored in the
     browser's localStorage as JSON by save(). Nothing is sent to a server.
   - Things that only matter while the page is open (selected range, open sheet, form being typed…) live in `ui`.
   - Each screen is a function that returns an HTML string: home(), shift() (the Today screen), calendar(),
     options() (Settings), alerts() (Notifications). render() puts the current one into #screen.
   - The screen comes from the URL hash: #home, #shift, #calendar, #options, #alerts.
   - Buttons don't have their own handlers. They carry data-a="action" and ONE click listener at the bottom
     (see EVENTS) runs the matching `case`. Form fields carry data-f / data-j and are handled the same way.
     To add a button: put data-a="myAction" on it, then add `case 'myAction':` in the click listener.
   - After a change, the screen is simply drawn again (render). Typing in the Today form only redraws the
     pay preview, so the field you're typing in keeps focus.

   CONTENTS
     1. Translations + formatting (S, money, fmtDate…)
     2. Icons
     3. Sample data + saving (mockState, state, save)
     4. Theme (light / dark / system)
     5. UI state, holidays, results helpers, navigation
     6. Notifications
     7. Screens: Home, Today, Calendar + day card, Settings, Notifications
     8. Sheets (pop-ups from the bottom) + CSV export
     9. Render
    10. Events (clicks, typing, keyboard, back/forward)

   The whole file is wrapped in { … } so its names stay private and can't clash with the browser's globals.
   ===================================================================================================== */
{
/* ===== 1. Translations + formatting =================================================================
   Write UI text in English inside S('…'). When the language is Español, S() returns the Spanish from ES.
   To add text: use S('New text') in the screen, then add 'New text': 'Texto nuevo' below.
   Text with no entry here just shows in English. */
const ES = {
  'Home': 'Inicio', 'Today': 'Hoy', 'Calendar': 'Calendario', 'Settings': 'Ajustes', 'Notifications': 'Notificaciones', 'Back': 'Atrás',
  'Net': 'Neto', 'net': 'neto', 'Gross': 'Bruto', 'Hours': 'Horas', 'Overtime': 'Horas extra', 'hrs': 'hrs', 'hr': 'h', 'Taxes': 'Impuestos',
  'Social Security': 'Seguro Social', 'Income Tax': 'Contribución sobre ingresos', 'All jobs': 'Todos los trabajos', 'Job': 'Trabajo',
  'Net pay by day': 'Pago neto por día', 'Net pay by week': 'Pago neto por semana', 'Net pay by month': 'Pago neto por mes', 'Net pay by year': 'Pago neto por año',
  'Week': 'Semana', 'vs': 'vs', 'past week': 'semana anterior', 'past month': 'mes anterior', 'past 3 months': '3 meses anteriores',
  'past 6 months': '6 meses anteriores', 'past year': 'año anterior', 'last year': 'el año pasado',
  '1W': '1S', '1M': '1M', '3M': '3M', '6M': '6M', 'YTD': 'AÑO', '1Y': '1A', 'ALL': 'TODO',
  'Estimates. Real withholding uses Hacienda\'s tables, so compare with your pay stub.': 'Estimados. La retención real usa las tablas de Hacienda; compárala con tu talonario.',
  'Taxes are an estimate. Compare with your pay stub.': 'Los impuestos son un estimado. Compáralos con tu talonario.',
  'Start Time': 'Hora de entrada', 'End Time': 'Hora de salida', 'Break (minutes)': 'Descanso (minutos)', 'Tips ($)': 'Propinas ($)',
  'Notes:': 'Notas:', 'Save Shift': 'Guardar turno', 'Update Shift': 'Actualizar turno', 'Delete shift': 'Borrar turno', 'Yes, delete': 'Sí, borrar', 'Cancel': 'Cancelar',
  'Shift saved.': 'Turno guardado.', 'Shift deleted.': 'Turno borrado.', 'You can\'t log a shift for a future day.': 'No puedes registrar un turno en un día futuro.',
  'This shift has 0 hours. Check the times and break.': 'Este turno tiene 0 horas. Revisa las horas y el descanso.',
  'Add a job first, so we know your hourly rate.': 'Primero añade un trabajo para saber tu tarifa por hora.', 'Add job': 'Añadir trabajo',
  'Welcome! Add your job to start tracking your pay.': '¡Bienvenido! Añade tu trabajo para empezar a ver tu pago.',
  'Previous month': 'Mes anterior', 'Next month': 'Mes siguiente', 'No Data': 'Sin datos', 'Edit': 'Editar', 'Close': 'Cerrar',
  'Jobs': 'Trabajos', 'Filing status': 'Estado civil', 'Single': 'Soltero', 'Married, joint': 'Casado, conjunta', 'Married, separate': 'Casado, separada',
  'Head of household': 'Jefe de familia', 'Dependents': 'Dependientes', 'Date of birth': 'Fecha de nacimiento', 'Deductions': 'Deducciones',
  'Per year, from Form 499 R-4': 'Por año, del Formulario 499 R-4', 'Extra withholding': 'Retención adicional', 'Per paycheck': 'Por cheque',
  'Using Puerto Rico 2026 tax rules.': 'Usando las reglas contributivas de Puerto Rico 2026.',
  'Under 27? You may qualify for Puerto Rico\'s young-worker exemption. If your pay stub shows no income tax, turn off PR income tax above.': '¿Menor de 27? Podrías cualificar para la exención de jóvenes trabajadores. Si tu talonario no muestra contribución sobre ingresos, apaga la contribución de PR arriba.',
  'Time clock': 'Reloj ponchador', 'Round punches': 'Redondear ponches', 'Many time clocks round in/out to the nearest step': 'Muchos relojes redondean entradas y salidas',
  'No rounding': 'Sin redondeo', '6 min': '6 min', '15 min': '15 min', 'Meal penalty': 'Penalidad de comida',
  'Extra pay when you work through your meal period': 'Pago extra si trabajas durante tu periodo de comida',
  'Other deductions per paycheck': 'Otras deducciones por cheque', 'e.g. Health insurance': 'ej. Plan médico', 'Deduction name': 'Nombre de la deducción',
  'Amount': 'Cantidad', 'Remove': 'Quitar', 'Add deduction': 'Añadir deducción', 'Deduction': 'Deducción',
  'Taken out after taxes, like health insurance on a pay stub.': 'Se descuentan después de impuestos, como el plan médico en un talonario.',
  'Earlier this year': 'Antes este año', 'Earned before using the app': 'Ganado antes de usar la app',
  'Year-to-date gross from your last pay stub before you started logging': 'Bruto acumulado del año en tu último talonario antes de empezar a registrar',
  'Used so the SINOT ($9,000) and Social Security limits start from your real total.': 'Así los topes de SINOT ($9,000) y Seguro Social empiezan desde tu total real.',
  'Worked through meal break': 'Trabajé durante mi hora de comida', 'Adds a meal penalty': 'Añade penalidad de comida',
  'Times round to the nearest': 'Las horas se redondean a los', 'Other deductions': 'Otras deducciones',
  'Net includes this shift\'s share of other deductions': 'El neto incluye la parte de otras deducciones de este turno',
  'Holiday pay': 'Pago por día feriado', 'For hours worked on a paid holiday': 'Para horas trabajadas en un feriado pagado',
  'Paid holidays': 'Feriados pagados', 'of': 'de', 'Puerto Rico holidays': 'feriados de Puerto Rico', 'Done': 'Listo',
  'Hours worked on these days get holiday pay (set the rate in each job). Turn off the ones your job doesn\'t pay.':
    'Las horas trabajadas en estos días reciben pago de feriado (la tarifa se ajusta en cada trabajo). Apaga los que tu trabajo no paga.',
  'PR income tax': 'Contribución sobre ingresos de PR', 'Turn off if none is withheld on your pay stub, e.g. young-worker exemption': 'Apágala si tu talonario no la retiene, p. ej. exención de jóvenes trabajadores',
  'App': 'Aplicación', 'Log shift reminder': 'Recordatorio de turno', 'Payday': 'Día de pago', 'Weekly summary': 'Resumen semanal', 'Overtime warning': 'Aviso de horas extra',
  'Language': 'Idioma', 'Theme': 'Tema', 'System': 'Sistema', 'Light': 'Claro', 'Dark': 'Oscuro','Workweek starts': 'La semana laboral empieza', 'Same as your pay week': 'Igual que tu semana de pago',
  'Workweek start day': 'Día de inicio de la semana laboral', 'Workweek start time': 'Hora de inicio de la semana laboral',
  'Shifts that cross this moment are split: hours before it count in the earlier week and paycheck, hours after it in the next, like on your pay stub.':
    'Los turnos que cruzan este momento se dividen: las horas antes cuentan en la semana y el cheque anteriores, y las de después en el siguiente, como en tu talonario.',
'Data': 'Datos', 'Export to CSV': 'Exportar a CSV', 'Reset demo data': 'Restablecer datos demo',
  'Delete all data': 'Borrar todos los datos', 'Delete all your shifts, jobs and notifications? This can\'t be undone.': '¿Borrar todos tus turnos, trabajos y notificaciones? No se puede deshacer.',
  'Delete': 'Borrar', 'Estimates only — not tax advice. Check your pay stub.': 'Solo estimados, no es asesoría contributiva. Revisa tu talonario.',
  'Sample data. Changes are saved only in this browser.': 'Datos de muestra. Los cambios se guardan solo en este navegador.',
  'Copy': 'Copiar', 'Copied!': '¡Copiado!', 'Copy the text below into a spreadsheet.': 'Copia el texto de abajo en una hoja de cálculo.',
  'Edit job': 'Editar trabajo', 'Job name': 'Nombre del trabajo', 'e.g. Cashier': 'ej. Cajero', 'Hourly rate': 'Tarifa por hora', 'Overtime pay': 'Pago de horas extra',
  'None': 'Ninguno', 'Paid': 'Te pagan', 'Weekly': 'Semanal', 'Biweekly': 'Bisemanal', 'Semimonthly': 'Quincenal', 'Monthly': 'Mensual',
  'A recent payday': 'Un día de pago reciente', 'For payday reminders': 'Para los recordatorios de pago', 'Tips': 'Propinas', 'Usual shift': 'Turno habitual',
  'Save': 'Guardar', 'Delete job': 'Borrar trabajo', 'Delete job and its shifts': 'Borrar trabajo y sus turnos', 'Give the job a name.': 'Ponle un nombre al trabajo.',
  'Enter an hourly rate between $0 and $1,000.': 'Escribe una tarifa entre $0 y $1,000.',
  'This is below Puerto Rico\'s minimum wage ($10.50/hr).': 'Esto es menos que el salario mínimo de Puerto Rico ($10.50/h).',
  'Earlier': 'Anteriores', 'Mark all as read': 'Marcar todo como leído', 'Log today\'s shift': 'Registra el turno de hoy', 'Log this shift': 'Registra este turno',
  'Payday tomorrow': 'Mañana es día de pago', 'Overtime this week': 'Horas extra esta semana',
  'No notifications yet. We\'ll remind you to log shifts, and tell you about paydays, weekly totals and overtime.': 'Aún no hay notificaciones. Te recordaremos registrar turnos y te avisaremos de días de pago, totales semanales y horas extra.',
  'Notifications are off. Turn them on in Settings.': 'Las notificaciones están apagadas. Actívalas en Ajustes.', 'unread': 'sin leer',
};
const S = en => (state.lang === 'es' && ES[en]) || en;            // translate
const loc = () => state.lang === 'es' ? 'es-PR' : 'en-US';       // locale for dates and times
// esc(): make user text (job names, notes) safe to put inside HTML. Always use it for anything the user typed.
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });   // $1,234.56 (no sign)
const money0 = v => (v < 0 ? '-' : '') + '$' + Math.round(Math.abs(v)).toLocaleString('en-US');                         // $1,235 (whole dollars)
const num = v => (+v.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 });                                 // 7.5 (hours)
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// fmtDate("2026-11-26", { weekday: 'long' }) → "Thursday" in the current language. fmtTime("23:00") → "11:00 PM".
const fmtDate = (s, o) => cap(D(s).toLocaleDateString(loc(), { timeZone: 'UTC', ...o }));
const fmtTime = t => { const [h, m] = t.split(':').map(Number); return new Date(Date.UTC(2000, 0, 1, h, m)).toLocaleTimeString(loc(), { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }); };

/* "Now" in Puerto Rico time, whatever the viewer's time zone. */
function prNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Puerto_Rico', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
}
const TODAY = prNow().date;   // "YYYY-MM-DD" in Puerto Rico, fixed when the page loads

/* ===== 2. Icons: inline SVG strings, used as ${I.home} inside the screen HTML ===================== */
const I = {
  home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 19.5v-7.3a3 3 0 0 0-.9-2.1l-5.8-5.6a2 2 0 0 0-2.6 0L4.9 10.1a3 3 0 0 0-.9 2.1v7.3a1.5 1.5 0 0 0 1.5 1.5h3a1 1 0 0 0 1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v4a1 1 0 0 0 1 1h3a1.5 1.5 0 0 0 1.5-1.5Z"/></svg>',
  plus: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20V4M4 12h16"/></svg>',
  cal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="4" width="20" height="18" rx="4"/><path d="M2 10h20M8 2v4M16 2v4"/></svg>',
  gear: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>',
  bell: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8.5a6 6 0 1 0-12 0c0 6.5-3 8.5-3 8.5h18s-3-2-3-8.5M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  left: '<svg width="10" height="16" viewBox="0 0 10 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2 2 8l6 6"/></svg>',
  right: '<svg width="10" height="16" viewBox="0 0 10 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 2 6 6-6 6"/></svg>',
  down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>',
  clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  cash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
  chart: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 20v-8M12 20V5M19 20v-9"/></svg>',
  warn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>',
};

/* ===== 3. Sample data + saving =====================================================================
   mockState() builds the demo data shown on a first visit: one job, and weekday shifts for the past year
   (9 to 5, a few days off, some days with 1–2 hours of overtime). A fixed random seed makes it the same
   for everyone. "Reset demo data" in Settings calls it again. */
function mockState() {
  let seed = 42;   // small seeded random number generator, so the sample data is always the same
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let anchor = TODAY; while (dow(anchor) !== 5) anchor = addDays(anchor, -1);   // a recent Friday payday
  const shifts = [];
  let id = 1;
  for (let d = addMonths(monthStart(TODAY), -12); d < TODAY; d = addDays(d, 1)) {
    if (dow(d) === 0 || dow(d) === 6) continue;
    const off = rnd() < .04, extra = rnd() < .125 ? (rnd() < .5 ? 1 : 2) : 0;
    if (off) continue;
    shifts.push({ id: id++, jobId: 1, date: d, start: '09:00', end: `${17 + extra}:00`, brk: 0, tips: 0, note: '' });
  }
  // The shape of `state`. v = save format version; read = keys of notifications already read.
  return {
    v: 1, lang: 'en', weekStart: 0, weekTime: '00:00', nextId: id,
    notify: { on: true, shift: true, payday: true, weekly: true, ot: true, hour: 18 },
    profile: { status: 'single', dependents: 0, birth: '', deductions: 0, extra: 0, sinot: true },
    jobs: [{ id: 1, name: 'Data Analyst', rate: 8.75, ot: 1.5, freq: 'biweekly', anchor, start: '09:00', end: '17:00', brk: 0, tips: false }],
    shifts, read: [],
  };
}
// Load the saved state from this browser, or start with sample data. Changing KEY starts everyone fresh.
const KEY = 'pr-pay-tracker-demo-v1';
let state;
try { state = JSON.parse(localStorage.getItem(KEY)); } catch { state = null; }
if (!state || state.v !== 1) state = mockState();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage off: demo still works this visit */ } };
// Settings added after the first version: fill in defaults when an older save doesn't have them.
// (Add a line here whenever you add a new setting to state.)
if (!['system', 'light', 'dark'].includes(state.theme)) state.theme = 'system';
if (!/^\d\d:\d\d$/.test(state.weekTime || '')) state.weekTime = '00:00';   // workweek start time (older saves had none)
if (!Array.isArray(state.holidaysOff)) state.holidaysOff = [];             // holidays the user's job doesn't pay

/* ===== 4. Theme ======================================================================================
   The colours switch with the data-theme attribute on <html> ("light" / "dark"; none = follow the device).
   "System" keeps whatever the page's host (the device, or an embedding page) chose; Light/Dark override it. */
const root = document.documentElement;
let hostTheme = root.getAttribute('data-theme'), ourTheme = hostTheme;
function applyTheme() {
  const want = state.theme === 'system' ? hostTheme : state.theme;
  ourTheme = want;
  if (root.getAttribute('data-theme') === want) return;   // no change → no new mutation
  if (want) root.setAttribute('data-theme', want); else root.removeAttribute('data-theme');
}
// Observer callbacks run later (async), so compare values instead of using a flag.
const themeWatch = new MutationObserver(() => {
  const now = root.getAttribute('data-theme');
  if (now === ourTheme) return;                   // our own change
  hostTheme = now;                                // the host changed its theme
  if (state.theme !== 'system') applyTheme();     // keep the user's choice on top
  else ourTheme = now;
});
themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
applyTheme();

/* ===== 5. UI state, holidays, results helpers, navigation ===========================================
   ui: what's on screen right now (not saved; a reload starts over).
     range      Home's range pill ('1W' … 'ALL')         sel        index of the selected chart bar, or null
     taxesOpen  Home's Taxes card is open                 job        job filter on Home/Calendar (0 = all jobs)
     date       the day the Today screen is showing       shiftJob   the job picked on the Today screen
     form       the Today form's current values           msg        message under the form ({ t, err })
     cal        month shown on Calendar ("YYYY-MM")       day        day whose card is open on Calendar
     sheet      the open bottom sheet ({ type: 'job' | 'csv' | 'holidays' | 'wipe', … }), or null
     from       screen Today was opened from (for ‹ Back) keepDate   open Today on `date` instead of today */
const ui = { range: '1M', sel: null, taxesOpen: false, job: 0, date: TODAY, shiftJob: 0, form: null, msg: null, cal: TODAY.slice(0, 7), day: null, sheet: null, confirm: null };
const $ = id => document.getElementById(id);
/* Paid holidays: PR's official holidays, minus the ones switched off in Settings. */
const HOLIDAY_NAMES = {
  newyear: ["New Year's Day", 'Año Nuevo'], kings: ['Three Kings Day', 'Día de Reyes'], mlk: ['Martin Luther King Jr. Day', 'Natalicio de Martin Luther King Jr.'],
  presidents: ["Presidents' Day", 'Día de los Presidentes'], abolition: ['Emancipation Day', 'Día de la Abolición de la Esclavitud'],
  goodfriday: ['Good Friday', 'Viernes Santo'], memorial: ['Memorial Day', 'Día de la Recordación'], july4: ['Independence Day (U.S.)', 'Independencia de EE. UU.'],
  constitution: ['Constitution Day', 'Día de la Constitución'], labor: ['Labor Day', 'Día del Trabajo'], columbus: ['Columbus Day', 'Día de la Raza'],
  veterans: ['Veterans Day', 'Día del Veterano'], discovery: ['Discovery of Puerto Rico', 'Descubrimiento de Puerto Rico'],
  thanksgiving: ['Thanksgiving', 'Día de Acción de Gracias'], christmas: ['Christmas', 'Navidad'],
};
const holidayName = id => HOLIDAY_NAMES[id][state.lang === 'es' ? 1 : 0];
function holidaysIn(year) { return prHolidays(year).filter(h => !state.holidaysOff.includes(h.id)); }
function holidaySet() {
  const years = new Set([+TODAY.slice(0, 4), ...state.shifts.map(s => +s.date.slice(0, 4))]);
  const set = new Set();
  for (const y of years) for (const h of holidaysIn(y)) set.add(h.date);
  return set;
}
const holidayOn = d => holidaysIn(+d.slice(0, 4)).find(h => h.date === d);
// results(): pay and taxes for every saved shift with the current settings. Recalculated each time (it's fast).
const results = () => payHistory(state.shifts, state.jobs, state.profile, +state.weekStart, state.weekTime, holidaySet());
/* "Thanksgiving: 1 h paid 1.5×" for a shift (its holiday hours r.hol). */
const holidayText = (shift, r) => {
  const names = [shift.date, addDays(shift.date, 1)].map(holidayOn).filter(Boolean).map(h => holidayName(h.id));
  const job = state.jobs.find(j => j.id === shift.jobId), x = job?.hol ?? 1.5;
  return `${names.join(', ')}: ${num(r.hol)} h ${state.lang === 'es' ? 'pagada(s) a' : 'paid'} ${x}×`;
};
/* A split shift comes back as 2 result rows; this joins the rows of each shift back together. */
function byShift(rs) {
  const m = new Map();
  for (const r of rs) (m.get(r.shift) || m.set(r.shift, []).get(r.shift)).push(r);
  return [...m].map(([shift, parts]) => ({ shift, jobId: shift.jobId, parts, ...totals(parts) }));
}
/* "Thursday 12:00 AM": when the workweek (and pay week) starts. */
const workweekLabel = () => `${cap(D(addDays('2026-11-01', +state.weekStart)).toLocaleDateString(loc(), { timeZone: 'UTC', weekday: 'long' }))} ${fmtTime(state.weekTime)}`;
const splitText = parts => state.lang === 'es'
  ? `Cruza el inicio de tu semana laboral (${workweekLabel()}): ${num(parts[0].hours)} h cuentan en la semana anterior y ${num(parts[1].hours)} h en la siguiente.`
  : `Crosses your workweek start (${workweekLabel()}): ${num(parts[0].hours)} h count in the earlier week, ${num(parts[1].hours)} h in the next.`;
// Navigation: the screen name is the URL hash (#home…). go('calendar') switches screens.
const VIEWS = ['home', 'shift', 'calendar', 'options', 'alerts'];
const view = () => VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
const go = v => { if (location.hash.slice(1) === v) { ui.keepDate = false; render(); } else location.hash = v; };

/* ===== 6. Notifications ==============================================================================
   Not stored: rebuilt from the shifts each time, looking back 21 days. Each has a unique key
   (e.g. "shift:2026-11-26"); read ones are remembered in state.read. Types:
     shift    a usual workday (worked 2 of the same weekday in the past 4 weeks) with no shift logged
     weekly   last workweek's net pay and hours, on the first day of the new workweek
     paysoon / payday   estimated net pay the day before / on payday
     ot       36+ hours in the current workweek (4 or fewer before overtime) */
function notifications() {
  const n = state.notify, now = prNow();
  if (!n.on || !state.jobs.length) return [];
  const rs = results(), out = [], multi = state.jobs.length > 1;
  const worked = new Set(state.shifts.map(s => s.date));
  const add = (key, type, date, at, extra = {}) => out.push({ key, type, date, at, ...extra });
  for (let i = 20; i >= 0; i--) {
    const d = addDays(now.date, -i), isToday = i === 0;
    if (n.shift && !worked.has(d) && (!isToday || now.hour >= n.hour)) {
      let usual = 0;
      for (let k = 1; k <= 4; k++) if (worked.has(addDays(d, -7 * k))) usual++;
      if (usual >= 2) add('shift:' + d, 'shift', d, `${d}T${String(n.hour).padStart(2, '0')}:00`);
    }
    // Work weeks are identified by the minute they start (split shifts count in the right one).
    const weekOfDayEnd = weekStartAt(dayNum(d) * 1440 + 1439, +state.weekStart, state.weekTime);
    if (n.weekly && dow(d) === +state.weekStart && (!isToday || now.hour >= 8)) {
      const lastWeek = weekStartAt(dayNum(d) * 1440 + mins(state.weekTime), +state.weekStart, state.weekTime) - 7 * 1440;
      const wk = rs.filter(r => r.week === lastWeek);
      if (wk.length) add('week:' + d, 'weekly', addDays(d, -1), `${d}T08:00`, { amount: totals(wk).net, hours: totals(wk).hours });
    }
    for (const job of state.jobs) {
      const jr = rs.filter(r => r.jobId === job.id), jn = multi ? job.name : null;
      const p = nextPayday(job, d);
      if (n.payday && p && (p === d || p === addDays(d, 1)) && (!isToday || now.hour >= 9)) {
        const amount = jr.filter(r => r.date >= prevPayday(job, p) && r.date < p).reduce((a, r) => a + r.net, 0);
        add((p === d ? 'pay:' : 'paysoon:') + job.id + ':' + p, p === d ? 'payday' : 'paysoon', p, `${d}T09:00`, { amount, job: jn });
      }
      if (n.ot) {
        const inWeek = jr.filter(r => r.week === weekOfDayEnd);
        const h = inWeek.filter(r => r.date <= d).reduce((a, r) => a + r.hours, 0);
        const before = inWeek.filter(r => r.date < d).reduce((a, r) => a + r.hours, 0);
        if (h >= 36 && h < 40 && before < 36 && (!isToday || now.hour >= 20)) add('ot:' + job.id + ':' + weekOfDayEnd, 'ot', d, `${d}T20:00`, { hours: h, job: jn });
      }
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
const unreadCount = () => notifications().filter(x => !state.read.includes(x.key)).length;

/* ===== 7. Screens ====================================================================================
   Each function returns the HTML for one screen. Text goes through S() for Spanish, and anything the
   user typed through esc(). The CSS classes are in css/styles.css. */

/* Home: big net amount, Gross / Hours / Overtime, bar chart, range pills, Taxes card. */
function home() {
  const rs = results().filter(r => !ui.job || r.jobId === ui.job);
  const top = `<div class="top"><a class="ibtn" href="#options" aria-label="${S('Settings')}">${I.gear}</a>
    <a class="ibtn" href="#alerts" aria-label="${S('Notifications')}">${I.bell}${(c => c ? `<span class="badge">${c > 9 ? '9+' : c}</span>` : '')(unreadCount())}</a></div>`;
  if (!state.jobs.length) return top + `<div class="empty"><p>${S('Welcome! Add your job to start tracking your pay.')}</p><button class="btn" data-a="newjob">${S('Add job')}</button></div>`;
  const sum = rangeSummary(ui.range, TODAY, rs, loc()), t = sum.totals;
  const max = Math.max(1, ...sum.bars.map(b => b.net)), showAll = sum.bars.length <= 7;
  const bl = b => b.label.startsWith('Week ') ? S('Week') + ' ' + b.label.slice(5) : b.label;
  const df = s => fmtDate(s, sum.start.slice(0, 4) === sum.end.slice(0, 4) ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
  const chg = sum.change == null ? '—' : `${sum.change >= 0 ? '+' : '-'} ${money0(Math.abs(sum.change))} ${S('vs')} ${S(sum.prev)}`;
  const selTxt = b => ui.range === '1W' ? fmtDate(b.s, { weekday: 'long', month: 'short', day: 'numeric' })
    : ui.range === '1M' ? `${fmtDate(b.s, { month: 'short', day: 'numeric' })} – ${fmtDate(b.e, { month: 'short', day: 'numeric' })}`
    : ui.range === 'ALL' ? b.label : fmtDate(b.s, { month: 'long', year: 'numeric' });
  return top + `
  <div style="margin-top:4px">${jobPill('job', true)}</div>
  <section class="center" style="margin-top:14px">
    <div style="align-self:stretch;padding-left:20%" class="lbl">${S('Net')}</div>
    <div class="net">${money(t.net)}</div>
    <div class="stats"><div><span>${S('Gross')}</span><b>${money(t.gross)}</b></div><div><span>${S('Hours')}</span><b>${num(t.hours)}</b></div><div><span>${S('Overtime')}</span><b>${num(t.ot)} ${S('hrs')}</b></div></div>
  </section>
  <section class="card chart">
    <div class="chead"><span>${S(sum.title)}</span><span class="chg ${sum.change == null ? '' : sum.change >= 0 ? 'up' : 'down'}">${chg}</span></div>
    <div class="lbl" style="font-size:14px;margin-top:2px">${df(sum.start)} – ${df(sum.end)}</div>
    <div class="bars">${sum.bars.map((b, i) => `<button class="bc ${ui.sel != null && ui.sel !== i ? 'dim' : ''}" data-a="bar" data-i="${i}" aria-pressed="${ui.sel === i}" aria-label="${esc(bl(b))} ${b.sub || ''}: ${money(b.net)}">
      <em class="${showAll || ui.sel === i ? '' : 'hide'}">${b.net >= 10000 ? '$' + (b.net / 1000).toFixed(1) + 'k' : money0(b.net)}</em><i style="height:${(b.net > 0 ? b.net / max * 100 : 0).toFixed(1)}%"></i></button>`).join('')}</div>
    <div class="axis">${sum.bars.map(b => `<div>${esc(bl(b))}<small>${b.sub || ''}</small></div>`).join('')}</div>
    ${ui.sel != null && sum.bars[ui.sel] ? `<div class="selinfo">${selTxt(sum.bars[ui.sel])}: <b>${money(sum.bars[ui.sel].net)}</b> ${S('net')}</div>` : ''}
  </section>
  <nav class="pills" aria-label="Range">${['1W', '1M', '3M', '6M', 'YTD', '1Y', 'ALL'].map(r => `<button class="${r === ui.range ? 'on' : ''}" data-a="range" data-r="${r}" aria-pressed="${r === ui.range}">${S(r)}</button>`).join('')}</nav>
  <section class="card taxes ${ui.taxesOpen ? 'open' : ''}">
    <button class="thead" data-a="taxes" aria-expanded="${ui.taxesOpen}"><span>${S('Taxes')}</span>${I.down}</button>
    ${ui.taxesOpen ? `<div class="trows">
      <div class="tr"><span>${S('Gross')}</span><span>${money(t.gross)}</span></div>
      <div class="tr m"><span>${S('Social Security')}</span><span>-${money(t.ss)}</span></div>
      <div class="tr m"><span>Medicare</span><span>-${money(t.med)}</span></div>
      <div class="tr m"><span>SINOT</span><span>-${money(t.sinot)}</span></div>
      <div class="tr m"><span>${S('Income Tax')}</span><span>-${money(t.pr)}</span></div>
      ${t.ded > 0 ? `<div class="tr m"><span>${S('Other deductions')}</span><span>-${money(t.ded)}</span></div>` : ''}<hr>
      <div class="tr n"><span>${S('Net')}</span><span>${money(t.net)}</span></div>
      <p class="fine">${S('Estimates. Real withholding uses Hacienda\'s tables, so compare with your pay stub.')}</p></div>` : ''}
  </section>`;
}

/* The purple job picker. field = the ui key it sets ('job' or 'shiftJob'); allowAll adds "All jobs".
   With only one job it's just a label. */
function jobPill(field, allowAll) {
  if (state.jobs.length === 1 && !allowAll) return `<span class="pill-sel static">${esc(state.jobs[0].name)}</span>`;
  if (state.jobs.length === 1) return `<span class="pill-sel static">${esc(state.jobs[0].name)}</span>`;
  const cur = ui[field];
  return `<label class="pill-sel"><select data-f="${field}" aria-label="${S('Job')}">${allowAll ? `<option value="0">${S('All jobs')}</option>` : ''}
    ${state.jobs.map(j => `<option value="${j.id}" ${j.id === cur ? 'selected' : ''}>${esc(j.name)}</option>`).join('')}</select></label>`;
}

/* ----- Today screen (route #shift): log or edit the shift for ui.date ----- */

/* Fill ui.form with the saved shift for ui.date + job, or a new one. One shift per job per day. */
function loadForm() {
  if (!state.jobs.some(j => j.id === ui.shiftJob)) ui.shiftJob = state.jobs[0]?.id || 0;
  const s = state.shifts.find(x => x.jobId === ui.shiftJob && x.date === ui.date);
  const j = state.jobs.find(x => x.id === ui.shiftJob);
  // A new shift starts filled in with the job's usual start/end/break, ready to save. Nothing counts
  // toward Home/Calendar until Save. Clearing a field shows the usual value as a gray placeholder.
  ui.form = s ? { ...s } : { id: 0, jobId: ui.shiftJob, date: ui.date, start: j?.start || '', end: j?.end || '', brk: j?.brk ?? '', tips: 0, meal: false, note: '' };
  ui.confirmDel = false;
}
/* Pay for the form as typed (not saved yet). It runs payHistory with all OTHER shifts too, so weekly overtime
   and the yearly tax limits are the same as they'll be after Save. Returns totals + parts (2 if split). */
function estimate() {
  const f = ui.form;
  if (!f.start || !f.end) return null;
  const draft = { ...f, id: f.id || -1, jobId: ui.shiftJob, date: ui.date };
  const others = state.shifts.filter(s => !(s.jobId === ui.shiftJob && s.date === ui.date));
  const parts = payHistory([...others, draft], state.jobs, state.profile, +state.weekStart, state.weekTime, holidaySet()).filter(r => r.shift === draft);
  return parts.length ? { ...totals(parts), parts } : null;
}
/* The live Net / Gross / Hours / Overtime preview and its notes (holiday, meal penalty, deductions, split). */
function previewHtml() {
  const e = estimate();
  return `<span class="lbl" style="padding-left:6px">${S('Net')}</span><div class="net" style="text-align:center">${e ? money(e.net) : '—'}</div>
  <div class="stats"><div><span>${S('Gross')}</span><b>${e ? money(e.gross) : '—'}</b></div><div><span>${S('Hours')}</span><b>${e ? num(e.hours) : '—'}</b></div><div><span>${S('Overtime')}</span><b>${e ? num(e.ot) + ' ' + S('hrs') : '—'}</b></div></div>
  ${e && e.hol > 0 ? `<p class="split holiday">${holidayText(ui.form, e)}</p>` : ''}
  ${e && e.meal > 0 ? `<p class="split holiday">${S('Meal penalty')}: +${money(e.meal)}</p>` : ''}
  ${e && e.ded > 0 ? `<p class="fine" style="text-align:center;margin-top:6px">${S('Net includes this shift\'s share of other deductions')}: -${money(e.ded)}</p>` : ''}
  ${e && e.parts.length > 1 ? `<p class="split">${splitText(e.parts)}</p>` : ''}
  <p class="fine" style="text-align:center;margin-top:6px">${S('Taxes are an estimate. Compare with your pay stub.')}</p>`;
}
/* The Today screen itself. */
function shift() {
  if (!state.jobs.length) return `<div class="empty"><p>${S('Add a job first, so we know your hourly rate.')}</p><button class="btn" data-a="newjob">${S('Add job')}</button></div>`;
  if (!ui.form || ui.form.date !== ui.date || ui.form.jobId !== ui.shiftJob) loadForm();
  const f = ui.form, job = state.jobs.find(j => j.id === ui.shiftJob), future = ui.date > TODAY;
  const title = fmtDate(ui.date, state.lang === 'es' ? { weekday: 'long', day: 'numeric', month: 'short' } : { weekday: 'long', month: 'short', day: 'numeric' });
  // <input type="time"> has no placeholder, so a gray label sits on top while the field is empty.
  const timeField = (key, label, usual) => `<label class="f"><span>${S(label)}</span><span class="tbox">
    <input type="time" data-f="${key}" value="${f[key]}" ${usual ? 'required' : ''}>${usual ? `<em class="ph">${fmtTime(usual)}</em>` : ''}</span></label>`;
  return `<button class="backbtn" data-a="back">${I.left}<span>${S('Back')}</span></button>
  <div class="center">
    <h1 class="dtitle">${title}</h1>
    ${jobPill('shiftJob', false)}
    <div class="fields">
      ${timeField('start', 'Start Time', job.start)}
      ${timeField('end', 'End Time', job.end)}
      <div class="frow"><label class="f"><span>${S('Break (minutes)')}</span><input type="number" min="0" max="600" step="5" data-f="brk" value="${f.brk}" placeholder="${+job.brk || 0}"></label>
      ${job.tips ? `<label class="f"><span>${S('Tips ($)')}</span><input type="number" min="0" step="0.01" data-f="tips" value="${f.tips || 0}"></label>` : ''}</div>
      ${(job.meal ?? 0.5) > 0 ? `<label class="mealrow"><span class="two"><span>${S('Worked through meal break')}</span><small>${S('Adds a meal penalty')}: +${money(job.rate * (job.meal ?? 0.5))}</small></span>
        <input type="checkbox" class="sw" data-f="meal" ${f.meal ? 'checked' : ''}></label>` : ''}
      ${+job.round ? `<p class="fine">${S('Times round to the nearest')} ${job.round} min</p>` : ''}
    </div>
    <section class="preview" id="preview">${previewHtml()}</section>
    <label class="notes"><span>${S('Notes:')}</span><textarea data-f="note" maxlength="1000" rows="3">${esc(f.note)}</textarea></label>
    ${future ? `<p class="msg err">${S('You can\'t log a shift for a future day.')}</p>` : ui.msg ? `<p class="msg ${ui.msg.err ? 'err' : ''}">${S(ui.msg.t)}</p>` : ''}
    <div class="acts"><button class="btn" data-a="saveshift" id="savebtn" ${!f.start || !f.end || future ? 'disabled' : ''}>${f.id ? S('Update Shift') : S('Save Shift')}</button>
    ${f.id ? (ui.confirmDel ? `<button class="link red" data-a="delshift">${S('Yes, delete')}</button><button class="link" data-a="nodel">${S('Cancel')}</button>` : `<button class="link red" data-a="askdel">${S('Delete shift')}</button>`) : ''}</div>
  </div>`;
}

/* ----- Calendar: month grid; a green dot marks days with a shift; future days can't be tapped ----- */
function calendar() {
  const [y, m] = ui.cal.split('-').map(Number), first = ui.cal + '-01', ws = +state.weekStart;
  const canNext = ui.cal < TODAY.slice(0, 7);
  const days = new Set(state.shifts.filter(s => s.date.startsWith(ui.cal) && (!ui.job || s.jobId === ui.job)).map(s => s.date));
  const names = [...Array(7)].map((_, i) => cap(D(addDays('2026-11-01', (ws + i) % 7)).toLocaleDateString(loc(), { timeZone: 'UTC', weekday: 'short' }))[0]);
  let cells = '';
  for (let i = 0; i < (dow(first) - ws + 7) % 7; i++) cells += '<div></div>';
  for (let d = 1; d <= dim(y, m - 1); d++) {
    const ds = `${ui.cal}-${String(d).padStart(2, '0')}`, fut = ds > TODAY;
    cells += `<button class="day ${ds === TODAY ? 'today' : ''} ${ds === ui.day ? 'sel' : ''}" data-a="day" data-d="${ds}" ${fut ? 'disabled' : ''} aria-label="${fmtDate(ds, { dateStyle: 'full' })}${days.has(ds) ? ' ✓' : ''}"><span>${d}</span><span class="dot ${days.has(ds) ? 'on' : ''}"></span></button>`;
  }
  return `<div class="center">
    <div class="mhead"><button class="ibtn" data-a="month" data-n="-1" aria-label="${S('Previous month')}">${I.left}</button>
      <h1>${fmtDate(first, state.lang === 'es' ? { month: 'long', year: 'numeric' } : { month: 'long', year: 'numeric' })}</h1>
      <button class="ibtn" data-a="month" data-n="1" ${canNext ? '' : 'disabled style="opacity:.3"'} aria-label="${S('Next month')}">${I.right}</button></div>
    <div style="margin-top:12px">${jobPill('job', true)}</div>
    <div class="grid">${names.map(n => `<div class="wd">${n}</div>`).join('')}${cells}</div>
  </div>`;
}
/* The card shown over the Calendar for the tapped day (ui.day). Drawn into #overlay. */
function dayCard() {
  // A day's card shows the shifts that START that day, whole (both parts if split at the workweek start).
  const d = ui.day, rs = byShift(results().filter(r => r.shift.date === d && (!ui.job || r.jobId === ui.job))).sort((a, b) => a.shift.start.localeCompare(b.shift.start));
  const t = rs.length ? totals(rs) : null;
  const jobOf = id => state.jobs.find(j => j.id === id)?.name || '';
  return `<div class="scrim" data-a="closeday"></div>
  <section class="card daycard" role="dialog" aria-label="${fmtDate(d, { dateStyle: 'full' })}">
    <div class="dch"><h2>${fmtDate(d, state.lang === 'es' ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'long', month: 'long', day: 'numeric' })}</h2><button class="link" data-a="editday">${S('Edit')}</button></div>
    ${rs.length ? rs.map(r => `<p class="times">${fmtTime(r.shift.start)} - ${fmtTime(r.shift.end)}${state.jobs.length > 1 && !ui.job ? ' · ' + esc(jobOf(r.jobId)) : ''}</p>${r.hol > 0 ? `<p class="split holiday left">${holidayText(r.shift, r)}</p>` : ''}${r.meal > 0 ? `<p class="split holiday left">${S('Meal penalty')}: +${money(r.meal)}</p>` : ''}${r.parts.length > 1 ? `<p class="split left">${splitText(r.parts)}</p>` : ''}`).join('') : `<p class="times">${S('No Data')}</p>`}
    <div class="dstats"><div><span>${S('Net')}</span><b class="g">${t ? money(t.net) : '-'}</b></div><div><span>${S('Gross')}</span><b>${t ? money(t.gross) : '-'}</b></div>
    <div><span>${S('Hours')}</span><b>${t ? num(t.hours) : '-'}</b></div><div><span>${S('Overtime')}</span><b>${t ? num(t.ot) + ' ' + S('hrs') : '-'}</b></div></div>
  </section>`;
}

/* ----- Settings (route #options): Jobs, Taxes, App, Data -----
   Fields named data-f="p.xxx" save to state.profile.xxx, "n.xxx" to state.notify.xxx (see the change listener). */
function options() {
  const p = state.profile, n = state.notify;
  const freqName = f => S(cap(f));
  const age = p.birth ? Math.floor((D(TODAY) - D(p.birth)) / 31557600000) : null;
  const sw = (f, v, label) => `<input type="checkbox" class="sw" data-f="${f}" ${v ? 'checked' : ''} aria-label="${esc(label)}">`;
  return `<div class="phead"><a class="ibtn" href="#home" aria-label="${S('Back')}">${I.left}</a><h1>${S('Settings')}</h1></div>
  <h2 class="sec">${S('Jobs')}</h2><section class="card group">
    ${state.jobs.map(j => `<button class="row" data-a="editjob" data-id="${j.id}"><span class="two"><span>${esc(j.name)}</span><small>${money(j.rate)}/${S('hr')} · ${j.ot}× OT · ${freqName(j.freq)}</small></span>${I.right}</button>`).join('')}
    <button class="row add" data-a="newjob">+ ${S('Add job')}</button>
    <button class="row" data-a="holidays"><span class="two"><span>${S('Paid holidays')}</span><small>${holidaysIn(+TODAY.slice(0, 4)).length} ${S('of')} ${prHolidays(+TODAY.slice(0, 4)).length} ${S('Puerto Rico holidays')}</small></span>${I.right}</button></section>
  <h2 class="sec">${S('Taxes')}</h2><section class="card group">
    <label class="row"><span class="two"><span>${S('PR income tax')}</span><small>${S('Turn off if none is withheld on your pay stub, e.g. young-worker exemption')}</small></span>${sw('p.incomeTax', p.incomeTax !== false, S('PR income tax'))}</label>
    <label class="row"><span>${S('Filing status')}</span><select data-f="p.status">${[['single', 'Single'], ['joint', 'Married, joint'], ['separate', 'Married, separate'], ['head', 'Head of household']].map(([v, l]) => `<option value="${v}" ${p.status === v ? 'selected' : ''}>${S(l)}</option>`).join('')}</select></label>
    <label class="row"><span>${S('Dependents')}</span><input type="number" min="0" max="20" data-f="p.dependents" value="${p.dependents}"></label>
    <label class="row"><span>${S('Date of birth')}</span><input type="date" data-f="p.birth" value="${p.birth}" max="${TODAY}"></label>
    <label class="row"><span class="two"><span>${S('Deductions')}</span><small>${S('Per year, from Form 499 R-4')}</small></span><span>$<input type="number" min="0" step="100" data-f="p.deductions" value="${p.deductions}"></span></label>
    <label class="row"><span class="two"><span>${S('Extra withholding')}</span><small>${S('Per paycheck')}</small></span><span>$<input type="number" min="0" step="1" data-f="p.extra" value="${p.extra}"></span></label>
    <label class="row"><span>SINOT</span>${sw('p.sinot', p.sinot, 'SINOT')}</label></section>
  <p class="note">${S('Using Puerto Rico 2026 tax rules.')}</p>
  ${age != null && age >= 16 && age < 27 && p.incomeTax !== false ? `<p class="note warn">${S('Under 27? You may qualify for Puerto Rico\'s young-worker exemption. If your pay stub shows no income tax, turn off PR income tax above.')}</p>` : ''}
  <h2 class="sec">${S('App')}</h2><section class="card group">
    <label class="row"><span class="inl" style="color:var(--purple)">${I.bell.replace(/32/g, '18')}<span style="color:var(--ink)">${S('Notifications')}</span></span>${sw('n.on', n.on, S('Notifications'))}</label>
    ${n.on ? `<label class="row sub"><span>${S('Log shift reminder')}</span><span class="inl"><select data-f="n.hour" aria-label="${S('Log shift reminder')}">${[...Array(11)].map((_, i) => i + 12).map(h => `<option value="${h}" ${n.hour === h ? 'selected' : ''}>${fmtTime(h + ':00')}</option>`).join('')}</select>${sw('n.shift', n.shift, S('Log shift reminder'))}</span></label>
      <label class="row sub"><span>${S('Payday')}</span>${sw('n.payday', n.payday, S('Payday'))}</label>
      <label class="row sub"><span>${S('Weekly summary')}</span>${sw('n.weekly', n.weekly, S('Weekly summary'))}</label>
      <label class="row sub"><span>${S('Overtime warning')}</span>${sw('n.ot', n.ot, S('Overtime warning'))}</label>` : ''}
    <div class="row"><span>${S('Language')}</span><span class="seg"><button class="${state.lang === 'es' ? 'on' : ''}" data-a="lang" data-l="es" aria-pressed="${state.lang === 'es'}">Español</button><button class="${state.lang !== 'es' ? 'on' : ''}" data-a="lang" data-l="en" aria-pressed="${state.lang !== 'es'}">English</button></span></div>
    <div class="row"><span>${S('Theme')}</span><span class="seg">${['system', 'light', 'dark'].map(t => `<button class="${state.theme === t ? 'on' : ''}" data-a="theme" data-t="${t}" aria-pressed="${state.theme === t}">${S(cap(t))}</button>`).join('')}</span></div>
    <div class="row"><span class="two"><span>${S('Workweek starts')}</span><small>${S('Same as your pay week')}</small></span><span class="inl">
      <select data-f="weekStart" aria-label="${S('Workweek start day')}">${[...Array(7)].map((_, d) => `<option value="${d}" ${+state.weekStart === d ? 'selected' : ''}>${cap(D(addDays('2026-11-01', d)).toLocaleDateString(loc(), { timeZone: 'UTC', weekday: 'long' }))}</option>`).join('')}</select>
      <input type="time" data-f="weekTime" value="${state.weekTime}" aria-label="${S('Workweek start time')}"></span></div></section>
  <p class="note">${S('Shifts that cross this moment are split: hours before it count in the earlier week and paycheck, hours after it in the next, like on your pay stub.')}</p>
  <h2 class="sec">${S('Data')}</h2><section class="card group">
    <button class="row" data-a="csv">${S('Export to CSV')}<span style="color:var(--muted)">${I.chart.replace('M5 20v-8M12 20V5M19 20v-9', 'M12 4v11m0 0 5-5m-5 5-5-5M5 20h14')}</span></button>
    <button class="row" data-a="reset">${S('Reset demo data')}</button>
    <button class="row" style="color:var(--red)" data-a="askwipe">${S('Delete all data')}</button></section>
  <p class="note">${S('Sample data. Changes are saved only in this browser.')}</p>
  <p class="fine" style="margin:16px 2px 0">${S('Estimates only — not tax advice. Check your pay stub.')}</p>`;
}

/* ----- Notifications (route #alerts): grouped into Today and Earlier ----- */
function alerts() {
  const list = notifications();
  const head = `<div class="phead"><a class="ibtn" href="#home" aria-label="${S('Back')}">${I.left}</a><h1>${S('Notifications')}</h1></div>`;
  if (!state.notify.on) return head + `<p class="empty">${S('Notifications are off. Turn them on in Settings.')}</p>`;
  if (!list.length) return head + `<p class="empty">${S('No notifications yet. We\'ll remind you to log shifts, and tell you about paydays, weekly totals and overtime.')}</p>`;
  const meta = { shift: ['', I.clock], paysoon: ['g', I.cash], payday: ['g', I.cash], weekly: ['', I.chart], ot: ['o', I.warn] };
  const title = x => ({ shift: x.date === TODAY ? S('Log today\'s shift') : S('Log this shift'), paysoon: S('Payday tomorrow'), payday: S('Payday'), weekly: S('Weekly summary'), ot: S('Overtime this week') })[x.type];
  const es = state.lang === 'es', jn = x => x.job ? ' · ' + esc(x.job) : '';
  const body = x => {
    switch (x.type) {
      case 'shift': return es ? `No has registrado horas para el ${D(x.date).toLocaleDateString('es-PR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' })}.` : `You haven't logged hours for ${fmtDate(x.date, { weekday: 'long', month: 'short', day: 'numeric' })}.`;
      case 'paysoon': case 'payday': return (es ? 'Pago neto estimado: ' : 'Estimated net pay: ') + money(x.amount) + jn(x);
      case 'weekly': return es ? `Ganaste ${money(x.amount)} neto la semana pasada · ${num(x.hours)} hrs` : `You made ${money(x.amount)} net last week · ${num(x.hours)} hrs`;
      default: return (es ? `Llevas ${num(x.hours)} hrs; ${num(40 - x.hours)} más y empiezan las horas extra.` : `You're at ${num(x.hours)} hrs — ${num(40 - x.hours)} more and overtime starts.`) + jn(x);
    }
  };
  const when = x => x.at.slice(0, 10) === TODAY ? fmtTime(x.at.slice(11)) : fmtDate(x.at.slice(0, 10), { weekday: 'short', month: 'short', day: 'numeric' });
  const row = x => `<button class="nrow" data-a="note" data-k="${esc(x.key)}" data-d="${x.date}" data-t="${x.type}"><span class="nic ${meta[x.type][0]}">${meta[x.type][1]}</span>
    <span class="ntx"><b>${title(x)}</b><span>${body(x)}</span><small>${when(x)}</small></span>${state.read.includes(x.key) ? '' : `<span class="unread" aria-label="${S('unread')}"></span>`}</button>`;
  const today = list.filter(x => x.at.slice(0, 10) === TODAY), earlier = list.filter(x => x.at.slice(0, 10) !== TODAY);
  return head + (today.length ? `<h2 class="sec">${S('Today')}</h2><section class="card group">${today.map(row).join('')}</section>` : '')
    + (earlier.length ? `<h2 class="sec">${S('Earlier')}</h2><section class="card group">${earlier.map(row).join('')}</section>` : '')
    + (list.some(x => !state.read.includes(x.key)) ? `<div class="center"><button class="link" data-a="readall" style="margin-top:12px">${S('Mark all as read')}</button></div>` : '');
}

/* ===== 8. Sheets + CSV export =======================================================================
   A sheet is the panel that slides up from the bottom. ui.sheet.type picks which one:
     job       add / edit a job (edits a COPY in ui.sheet.job; Save writes it to state, Cancel drops it)
     csv       the CSV text with a Copy button (hosted pages can't download files)
     holidays  switch PR holidays on/off
     wipe      "Delete all data?" confirmation
   Job-sheet fields use data-j="key" (a job property) and data-jd="index:key" (a deduction row). */
function sheetHtml() {
  const sh = ui.sheet;
  if (!sh) return '';
  let inner = '';
  if (sh.type === 'job') {
    const j = sh.job, row = (l, c) => `<label class="row">${l}${c}</label>`;
    inner = `<h2>${sh.isNew ? S('Add job') : S('Edit job')}</h2><section class="card group">
      ${row(`<span>${S('Job name')}</span>`, `<input type="text" maxlength="60" data-j="name" value="${esc(j.name)}" placeholder="${S('e.g. Cashier')}">`)}
      ${row(`<span>${S('Hourly rate')}</span>`, `<span>$<input type="number" min="0" step="0.05" data-j="rate" value="${j.rate}"></span>`)}
      ${row(`<span>${S('Overtime pay')}</span>`, `<select data-j="ot">${[[1.5, '1.5×'], [2, '2×'], [1, S('None')]].map(([v, l]) => `<option value="${v}" ${j.ot == v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${row(`<span>${S('Paid')}</span>`, `<select data-j="freq">${['weekly', 'biweekly', 'semimonthly', 'monthly'].map(f => `<option value="${f}" ${j.freq === f ? 'selected' : ''}>${S(cap(f))}</option>`).join('')}</select>`)}
      ${j.freq === 'weekly' || j.freq === 'biweekly' ? row(`<span class="two"><span>${S('A recent payday')}</span><small>${S('For payday reminders')}</small></span>`, `<input type="date" data-j="anchor" value="${j.anchor || ''}">`) : ''}
      ${row(`<span class="two"><span>${S('Holiday pay')}</span><small>${S('For hours worked on a paid holiday')}</small></span>`, `<select data-j="hol">${[[1.5, '1.5×'], [2, '2×'], [1, S('None')]].map(([v, l]) => `<option value="${v}" ${(j.hol ?? 1.5) == v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${row(`<span>${S('Tips')}</span>`, `<input type="checkbox" class="sw" data-j="tips" ${j.tips ? 'checked' : ''}>`)}</section>
      ${j.rate > 0 && j.rate < 10.5 ? `<p class="note warn">${S('This is below Puerto Rico\'s minimum wage ($10.50/hr).')}</p>` : ''}
      <h2 class="sec">${S('Usual shift')}</h2><section class="card group">
      ${row(`<span>${S('Start Time')}</span>`, `<input type="time" data-j="start" value="${j.start}">`)}
      ${row(`<span>${S('End Time')}</span>`, `<input type="time" data-j="end" value="${j.end}">`)}
      ${row(`<span>${S('Break (minutes)')}</span>`, `<input type="number" min="0" max="600" step="5" data-j="brk" value="${j.brk}">`)}</section>
      <h2 class="sec">${S('Time clock')}</h2><section class="card group">
      ${row(`<span class="two"><span>${S('Round punches')}</span><small>${S('Many time clocks round in/out to the nearest step')}</small></span>`,
        `<select data-j="round">${[[0, S('No rounding')], [6, S('6 min')], [15, S('15 min')]].map(([v, l]) => `<option value="${v}" ${(+j.round || 0) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${row(`<span class="two"><span>${S('Meal penalty')}</span><small>${S('Extra pay when you work through your meal period')}</small></span>`,
        `<select data-j="meal">${[[0.5, '1.5×'], [1, '2×'], [0, S('None')]].map(([v, l]) => `<option value="${v}" ${(j.meal ?? 0.5) == v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}</section>
      <h2 class="sec">${S('Other deductions per paycheck')}</h2><section class="card group">
      ${(j.deds || []).map((dd, i) => `<div class="row ded"><input type="text" maxlength="40" data-jd="${i}:name" value="${esc(dd.name)}" placeholder="${S('e.g. Health insurance')}" aria-label="${S('Deduction name')}">
        <span>$<input type="number" min="0" step="0.01" data-jd="${i}:amount" value="${dd.amount || ''}" aria-label="${S('Amount')}"></span>
        <button class="link red" data-a="delded" data-i="${i}" aria-label="${S('Remove')}">✕</button></div>`).join('')}
      <button class="row add" data-a="addded">+ ${S('Add deduction')}</button></section>
      <p class="note">${S('Taken out after taxes, like health insurance on a pay stub.')}</p>
      <h2 class="sec">${S('Earlier this year')}</h2><section class="card group">
      ${row(`<span class="two"><span>${S('Earned before using the app')}</span><small>${S('Year-to-date gross from your last pay stub before you started logging')}</small></span>`,
        `<span>$<input type="number" class="wide" min="0" step="0.01" data-j="ytdWages" value="${+j.ytdYear === +TODAY.slice(0, 4) ? (j.ytdWages || '') : ''}"></span>`)}</section>
      <p class="note">${S('Used so the SINOT ($9,000) and Social Security limits start from your real total.')}</p>
      ${sh.err ? `<p class="msg err">${S(sh.err)}</p>` : ''}
      <div class="sacts"><span class="inl"><button class="btn" data-a="savejob">${S('Save')}</button><button class="link" data-a="closesheet">${S('Cancel')}</button></span>
      ${sh.isNew ? '' : sh.confirmDel ? `<button class="btn red" data-a="deljob">${S('Delete job and its shifts')}</button>` : `<button class="link red" data-a="askdeljob">${S('Delete job')}</button>`}</div>`;
  } else if (sh.type === 'csv') {
    inner = `<h2>${S('Export to CSV')}</h2><p class="lbl" style="margin:0 0 8px">${S('Copy the text below into a spreadsheet.')}</p>
      <textarea readonly id="csvtext" aria-label="CSV">${esc(csv())}</textarea>
      <div class="sacts"><button class="btn" data-a="copycsv" id="copybtn">${S('Copy')}</button><button class="link" data-a="closesheet">${S('Close')}</button></div>`;
  } else if (sh.type === 'holidays') {
    const y = +TODAY.slice(0, 4);
    inner = `<h2>${S('Paid holidays')} ${y}</h2><p class="lbl" style="margin:0 0 10px">${S('Hours worked on these days get holiday pay (set the rate in each job). Turn off the ones your job doesn\'t pay.')}</p>
      <section class="card group">${prHolidays(y).map(h => `<label class="row"><span class="two"><span>${holidayName(h.id)}</span><small>${fmtDate(h.date, { weekday: 'short', month: 'short', day: 'numeric' })}</small></span>
        <input type="checkbox" class="sw" data-hol="${h.id}" ${state.holidaysOff.includes(h.id) ? '' : 'checked'} aria-label="${esc(holidayName(h.id))}"></label>`).join('')}</section>
      <div class="sacts"><button class="btn" data-a="closesheet">${S('Done')}</button></div>`;
  } else if (sh.type === 'wipe') {
    inner = `<h2>${S('Delete all data')}</h2><p>${S('Delete all your shifts, jobs and notifications? This can\'t be undone.')}</p>
      <div class="sacts"><button class="btn red" data-a="wipe">${S('Delete')}</button><button class="link" data-a="closesheet">${S('Cancel')}</button></div>`;
  }
  return `<div class="scrim top" data-a="closesheet"></div><section class="sheet" role="dialog" aria-modal="true">${inner}</section>`;
}
/* All shifts as CSV text (one row per shift). q() quotes a value, and puts ' before =, +, - or @ so a
   spreadsheet won't run it as a formula. */
function csv() {
  const q = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const name = id => state.jobs.find(j => j.id === id)?.name || '';
  // One row per shift; a shift split at the workweek start also says how many hours went to the next week.
  return ['Date,Job,Start,End,Break (min),Hours,Overtime hours,Holiday hours,Hours in next workweek,Tips,Meal penalty,Gross,Social Security,Medicare,SINOT,PR income tax,Other deductions,Net,Note',
    ...byShift(results()).map(r => [r.shift.date, q(name(r.jobId)), r.shift.start, r.shift.end, r.shift.brk || 0, num(r.hours), num(r.ot),
      num(r.hol), r.parts.length > 1 ? num(r.parts[1].hours) : 0, (+r.shift.tips || 0).toFixed(2), r.meal.toFixed(2),
      r.gross.toFixed(2), r.ss.toFixed(2), r.med.toFixed(2), r.sinot.toFixed(2), r.pr.toFixed(2), r.ded.toFixed(2), r.net.toFixed(2), q(r.shift.note)].join(','))].join('\n');
}

/* ===== 9. Render: draw the current screen, the bottom nav and any overlay ============================ */
function render() {
  const v = view();
  document.documentElement.lang = state.lang;
  $('screen').innerHTML = { home, shift, calendar, options, alerts }[v]();
  $('nav').innerHTML = [['home', 'Home', I.home], ['shift', 'Today', I.plus], ['calendar', 'Calendar', I.cal]]
    .map(([k, l, ic]) => `<a href="#${k}" ${k === 'shift' ? 'data-a="gotoday"' : ''} class="${v === k ? 'on' : ''}" ${v === k ? 'aria-current="page"' : ''}>${ic}<span>${S(l)}</span></a>`).join('');
  $('overlay').innerHTML = (v === 'calendar' && ui.day ? dayCard() : '') + sheetHtml();
}
// Redraw without jumping back to the top of the screen.
const rerenderKeepScroll = () => { const y = $('screen').scrollTop; render(); $('screen').scrollTop = y; };

/* ===== 10. Events ====================================================================================
   One listener per event type for the whole page. A click finds the nearest element with data-a="…"
   and runs that case. Cases that `break` redraw the screen afterwards; cases that `return` handle it themselves. */
document.addEventListener('click', e => {
  const a = e.target.closest('[data-a]');
  if (!a) return;
  const d = a.dataset;
  switch (d.a) {
    // --- Home ---
    case 'range': ui.range = d.r; ui.sel = null; break;
    case 'bar': ui.sel = ui.sel === +d.i ? null : +d.i; break;
    case 'taxes': ui.taxesOpen = !ui.taxesOpen; break;
    // --- Calendar ---
    case 'month': { const n = addMonths(ui.cal + '-01', +d.n).slice(0, 7); if (n <= TODAY.slice(0, 7)) { ui.cal = n; ui.day = null; } break; }
    case 'day': ui.day = d.d; break;
    case 'closeday': ui.day = null; break;
    case 'editday': { const r = state.shifts.find(s => s.date === ui.day && (!ui.job || s.jobId === ui.job)); ui.date = ui.day; ui.shiftJob = r ? r.jobId : (ui.job || state.jobs[0]?.id || 0); ui.form = null; ui.msg = null; ui.day = null; ui.keepDate = true; go('shift'); return; }
    // Bottom-nav "Today" always means today, even if you were looking at another day.
    case 'gotoday': e.preventDefault(); ui.date = TODAY; ui.form = null; ui.msg = null; go('shift'); return;
    // ‹ on Today: back to the screen you came from (Home, Calendar, Notifications…); Home if none.
    case 'back': go(ui.from && ui.from !== 'shift' ? ui.from : 'home'); return;
    // --- Today form ---
    case 'saveshift': {
      const f = ui.form;
      if (!f.start || !f.end || ui.date > TODAY) return;
      if (hours(f) === 0) { ui.msg = { t: 'This shift has 0 hours. Check the times and break.', err: true }; break; }
      const rec = { ...f, jobId: ui.shiftJob, date: ui.date, brk: Math.min(600, Math.max(0, +f.brk || 0)), tips: Math.max(0, +f.tips || 0) };
      if (f.id) state.shifts = state.shifts.map(s => s.id === f.id ? rec : s);
      else { rec.id = state.nextId++; state.shifts.push(rec); }
      ui.form = { ...rec }; ui.msg = { t: 'Shift saved.' }; save(); break;
    }
    case 'askdel': ui.confirmDel = true; break;
    case 'nodel': ui.confirmDel = false; break;
    case 'delshift': state.shifts = state.shifts.filter(s => s.id !== ui.form.id); save(); loadForm(); ui.msg = { t: 'Shift deleted.' }; break;
    // --- Settings + job sheet ---
    case 'lang': state.lang = d.l; save(); break;
    case 'theme': state.theme = d.t; save(); applyTheme(); break;
    case 'newjob': ui.sheet = { type: 'job', isNew: true, job: { id: 0, name: '', rate: 10.5, ot: 1.5, hol: 1.5, freq: 'biweekly', anchor: '', start: '09:00', end: '17:00', brk: 0, tips: false } }; break;
    case 'holidays': ui.sheet = { type: 'holidays' }; break;
    case 'editjob': { const src = state.jobs.find(j => j.id === +d.id); ui.sheet = { type: 'job', job: { ...src, deds: (src.deds || []).map(x => ({ ...x })) } }; break; }   // copy, so Cancel discards edits
    case 'savejob': {
      const j = ui.sheet.job;
      j.name = j.name.trim();
      if (!j.name) { ui.sheet.err = 'Give the job a name.'; break; }
      if (!(j.rate > 0 && j.rate <= 1000)) { ui.sheet.err = 'Enter an hourly rate between $0 and $1,000.'; break; }
      if (j.freq === 'semimonthly' || j.freq === 'monthly') j.anchor = '';
      j.deds = (j.deds || []).filter(x => +x.amount > 0).map(x => ({ name: x.name.trim() || S('Deduction'), amount: Math.round(+x.amount * 100) / 100 }));
      j.ytdWages = Math.max(0, +j.ytdWages || 0); j.ytdYear = +TODAY.slice(0, 4);   // earlier wages count for this year only
      if (ui.sheet.isNew) { j.id = Math.max(0, ...state.jobs.map(x => x.id)) + 1; state.jobs.push(j); }
      else state.jobs = state.jobs.map(x => x.id === j.id ? j : x);
      ui.sheet = null; ui.form = null; save(); break;
    }
    case 'addded': ui.sheet.job.deds = [...(ui.sheet.job.deds || []), { name: '', amount: 0 }]; rerenderSheet(); return;
    case 'delded': ui.sheet.job.deds = ui.sheet.job.deds.filter((_, i) => i !== +d.i); rerenderSheet(); return;
    case 'askdeljob': ui.sheet.confirmDel = true; break;
    case 'deljob': { const id = ui.sheet.job.id; state.jobs = state.jobs.filter(j => j.id !== id); state.shifts = state.shifts.filter(s => s.jobId !== id); ui.sheet = null; ui.job = 0; ui.form = null; save(); break; }
    // --- Data (CSV, reset, delete all) ---
    case 'csv': ui.sheet = { type: 'csv' }; break;
    case 'copycsv': {
      const ta = $('csvtext');
      const done = () => { a.textContent = S('Copied!'); };
      try { navigator.clipboard.writeText(ta.value).then(done, () => { ta.select(); }); } catch { ta.select(); }
      return;
    }
    case 'askwipe': ui.sheet = { type: 'wipe' }; break;
    case 'wipe': state.shifts = []; state.jobs = []; state.read = []; ui.sheet = null; ui.form = null; ui.job = 0; save(); break;
    case 'reset': { const { lang, theme } = state; state = mockState(); Object.assign(state, { lang, theme });ui.form = null; ui.job = 0; ui.sel = null; save(); break; }
    case 'closesheet': ui.sheet = null; break;
    // --- Notifications: tapping one marks it read, then opens that day (shift reminders) or Home ---
    case 'note': {
      if (!state.read.includes(d.k)) state.read.push(d.k);
      save();
      if (d.t === 'shift') { ui.date = d.d; ui.form = null; ui.msg = null; ui.keepDate = true; go('shift'); } else go('home');
      return;
    }
    case 'readall': notifications().forEach(x => { if (!state.read.includes(x.key)) state.read.push(x.key); }); save(); break;
    default: return;
  }
  rerenderKeepScroll();
});

/* Typing in the Today form updates only the preview, so the field keeps focus. */
document.addEventListener('input', e => {
  const t = e.target, f = t.dataset.f;
  if (t.dataset.jd) {   // Other deductions rows in the job sheet (no re-render, so typing keeps focus)
    const [i, key] = t.dataset.jd.split(':');
    ui.sheet.job.deds[+i][key] = key === 'amount' ? +t.value : t.value;
    return;
  }
  if (view() === 'shift' && ['start', 'end', 'brk', 'tips', 'note', 'meal'].includes(f)) {
    ui.form[f] = t.type === 'checkbox' ? t.checked : t.value; ui.msg = null;
    if (f !== 'note') { $('preview').innerHTML = previewHtml(); $('savebtn').disabled = !ui.form.start || !ui.form.end || ui.date > TODAY; }
  }
  if (t.dataset.j && t.type !== 'checkbox' && t.tagName !== 'SELECT') {
    const j = ui.sheet.job, k = t.dataset.j;
    j[k] = t.type === 'number' ? +t.value : t.value;
  }
});
/* "change" fires when a field is done changing (a switch flipped, a dropdown picked, a field left).
   data-j = job sheet, data-hol = holidays sheet, data-f = everything else (job filter, settings). */
document.addEventListener('change', e => {
  const t = e.target, f = t.dataset.f, k = t.dataset.j;
  if (t.dataset.jd) return;
  if (k) { ui.sheet.job[k] = t.type === 'checkbox' ? t.checked : t.type === 'number' || ['ot', 'hol', 'round', 'meal'].includes(k) ? +t.value : t.value; ui.sheet.err = null; rerenderSheet(); return; }
  if (t.dataset.hol) {   // Paid holidays sheet: switch a holiday on/off
    const id = t.dataset.hol;
    state.holidaysOff = t.checked ? state.holidaysOff.filter(x => x !== id) : [...state.holidaysOff, id];
    save(); rerenderSheet(); return;
  }
  if (!f) return;
  if (f === 'job') { ui.job = +t.value; ui.sel = null; ui.day = null; }
  else if (f === 'shiftJob') { ui.shiftJob = +t.value; ui.form = null; ui.msg = null; }
  else if (f === 'weekStart') { state.weekStart = +t.value; save(); }
  else if (f === 'weekTime') { if (/^\d\d:\d\d$/.test(t.value)) { state.weekTime = t.value; save(); } }
  else if (f.startsWith('p.')) {
    const key = f.slice(2), p = state.profile;
    p[key] = t.type === 'checkbox' ? t.checked : t.type === 'number' ? Math.max(0, +t.value || 0) : t.value;
    if (key === 'dependents') p.dependents = Math.min(20, p.dependents);
    save();
  } else if (f.startsWith('n.')) {
    const key = f.slice(2);
    state.notify[key] = t.type === 'checkbox' ? t.checked : +t.value;
    save();
  } else return;
  rerenderKeepScroll();
});
// Redraw only the overlay (sheet / day card), keeping the sheet's scroll position.
function rerenderSheet() { const s = document.querySelector('.sheet'), y = s ? s.scrollTop : 0; $('overlay').innerHTML = (view() === 'calendar' && ui.day ? dayCard() : '') + sheetHtml(); const n = document.querySelector('.sheet'); if (n) n.scrollTop = y; }
// Escape closes an open sheet or day card.
document.addEventListener('keydown', e => { if (e.key === 'Escape' && (ui.sheet || ui.day)) { ui.sheet = null; ui.day = null; render(); } });
let lastView = view();
window.addEventListener('hashchange', () => {
  // Remember which screen Today was opened from, for its ‹ back button.
  const v = view();
  if (v !== lastView) { if (v === 'shift') ui.from = lastView; lastView = v; }
  // Reaching Today any other way (browser back/forward, a typed link) also opens today;
  // only Calendar → Edit and a "Log this shift" notification open a chosen day.
  if (view() === 'shift' && !ui.keepDate) { ui.date = TODAY; ui.form = null; ui.msg = null; }
  ui.keepDate = false;
  ui.day = null; ui.sheet = null; render(); $('screen').scrollTop = 0;
});

render();   // first draw when the page loads
}
