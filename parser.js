// Reads the PAYROLL sheet layout. Pure functions (no browser/Firebase code).
export const EARNINGS = [
  ['reg', 'Regular Working', 'Regular Working Hours', 'Regular Working Hours Amount'],
  ['regOt', 'Regular OT', 'Regular OT Hours', 'Regular OT Amount'],
  ['np', 'Night Premium', 'Night Premium Hours', 'Night Premium Amount'],
  ['npOt', 'Night Premium OT', 'Night Premium OT Hours', 'Night Premium OT Amount'],
  ['rhp', 'Regular Holiday Pay', 'Regular Holiday Pay Hours', 'Regular Holiday Pay Amount'],
  ['rh', 'Regular Holiday', 'Regular Holiday Hours', 'Regular Holiday Amount'],
  ['rhOt', 'Regular Holiday Duty OT', 'Regular Holiday Duty OT Hours', 'Regular Holiday Duty OT Amount'],
  ['rhNp', 'Regular Holiday Duty Night Premium', 'Regular Holiday Duty Night Premium Hours', 'Regular Holiday Duty Night Premium Amount'],
  ['rhNpOt', 'Regular Holiday Duty Night Premium OT', 'Regular Holiday Duty Night Premium OT Hours', 'Regular Holiday Duty Night Premium OT Amount'],
  ['sh', 'Special Holiday', 'Special Holiday Hours', 'Special Holiday Amount'],
  ['shOt', 'Special Holiday OT', 'Special Holiday OT Hours', 'Special Holiday OT Amount'],
  ['shNp', 'Special Holiday Night Premium', 'Special Holiday Night Premium Hours', 'Special Holiday Night Premium Amount'],
  ['shNpOt', 'Special Holiday Night Premium OT', 'Special Holiday Night Premium OT Hours', 'Special Holiday Night Premium OT Amount'],
  ['rd', 'Rest Day', 'Rest Day Hours', 'Rest Day Amount'],
  ['rdOt', 'Rest Day OT', 'Rest Day OT Hours', 'Rest Day OT Amount'],
  ['rdNp', 'Rest Day Night Premium', 'Rest Day Night Premium Hours', 'Rest Day Night Premium Amount'],
  ['rdNpOt', 'Rest Day Night Premium OT', 'Rest Day Night Premium OT Hours', 'Rest Day Night Premium OT Amount'],
  ['leave', 'Leave With Pay', 'Leave With Pay (Days)', 'Leave With Pay Amount']
];
export const DEDUCTIONS = [
  ['welfare', 'Welfare', /WELFARE/],
  ['hip', 'Health Insurance Premium', /HEALTH.*(INS|PREM)/],
  ['card', 'Insurance Card', /INS(URANCE|\.)? ?CARD/],
  ['gai', 'Group Accident Insurance', /ACCIDENT/],
  ['misc', 'Misc.', /^MISC/],
  ['annualMed', 'Annual Medical', /ANNUAL ?MED/],
  ['medical', 'Medical', /^MEDICAL/],
  ['card2', 'Insurance Card 2', /INS(URANCE|\.)? ?CARD ?2/],
  ['loan1', 'Salary Loan 1', /(SALARY|SAL) ?LOAN ?#? ?1/],
  ['loan2', 'Salary Loan 2', /(SALARY|SAL) ?LOAN ?#? ?2/],
  ['loan3', 'Salary Loan 3', /(SALARY|SAL) ?LOAN ?#? ?3/],
  ['sssLoan', 'SSS Loan Deduction', /SSS.*LOAN/],
  ['sss', 'SSS W/Held', /^SSS(?!.*LOAN)/],
  ['phic', 'PHIC W/Held', /PHIC|PHIL ?HEALTH/],
  ['hdmf', 'HDMF W/Held', /HDMF|PAG.?IBIG/]
];
export const ADJUSTMENTS = [['adj', 'Adjustment 1'], ['adj2', 'Adjustment 2']];
export const FIELDS = [
  ['empId', 'Employee ID'], ['name', 'Name'], ['payDate', 'Payroll Date (if it is a column)'],
  ...EARNINGS.flatMap(([k, , h, a]) => [[k + '_h', h], [k + '_a', a]]),
  ['gross', 'Gross Pay'],
  ...DEDUCTIONS.map(([k, l]) => [k, l]),
  ...ADJUSTMENTS, ['net', 'Net Pay (only used to check)']
];

export const norm = v => String(v ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
export const empKey = v => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '').replace(/\//g, '-');
export const colLetter = i => (i >= 26 ? colLetter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

const ID_RE = /^(ID|I\.D\.|(EMP|EMPLOYEE|WORKER|STAFF)\.? ?(ID|NO|NUMBER|#|CODE)|ID ?(NO|NUMBER|#))\.? ?(NO\.?|NUMBER)?$/;
const NAME_RE = /^((EMPLOYEE|EMP\.?|FULL|WORKER) ?)?NAME( OF EMPLOYEE)?$|^EMPLOYEE$/;
const UNIT_H = /^(NO\.? ?(OF )?)?(HRS?\.?|HOURS?|DAYS?)( ?WORKED)?$/;
const UNIT_A = /^(AMT\.?|AMOUNT|PESOS?|PAY)$/;

function earningGroup(t) {
  const rest = /REST ?DAY|\bRD(?=\b|OT|NP)/.test(t), np = /\bNP|NIGHT|\bND\b/.test(t), ot = /OT\b|OVERTIME/.test(t);
  if (/LEAVE|\bLWP\b/.test(t)) return 'leave';
  if (/HOLIDAY/.test(t)) {
    if (rest) return null; // rest day + holiday is a separate column group
    if (/NO ?DUTY/.test(t)) return 'rhp';
    const k = /SPECIAL/.test(t) ? 'sh' : 'rh';
    return np ? (ot ? k + 'NpOt' : k + 'Np') : (ot ? k + 'Ot' : k);
  }
  if (rest) return np ? (ot ? 'rdNpOt' : 'rdNp') : (ot ? 'rdOt' : 'rd');
  if (np) return ot ? 'npOt' : 'np';
  if (/\bREG/.test(t)) return ot ? 'regOt' : 'reg';
  return null;
}

// Fill merged header cells so every column "sees" its group title.
function fillMerges(rows, merges) {
  const g = rows.map(r => (r || []).slice());
  for (const m of merges || []) {
    const v = g[m.s.r]?.[m.s.c];
    for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) if (g[r]) g[r][c] = v;
  }
  return g;
}

export function analyze(rows, merges = []) {
  const grid = fillMerges(rows, merges);
  // header row = the row (first 40) holding the Name column
  let h = -1;
  for (let r = 0; r < Math.min(grid.length, 40); r++) if (grid[r].some(c => NAME_RE.test(norm(c)))) { h = r; break; }
  if (h < 0) for (let r = 0; r < Math.min(grid.length, 40); r++) if (grid[r].some(c => ID_RE.test(norm(c)))) { h = r; break; }
  if (h < 0) throw new Error('Could not find the header row. The PAYROLL tab needs a "NAME" column.');
  // data starts at the first row after the header that has text in the name column and a number somewhere
  const nameCol = Math.max(0, grid[h].findIndex(c => NAME_RE.test(norm(c))));
  let start = h + 1;
  while (start < grid.length && start < h + 8) {
    const row = rows[start] || [], nm = norm(row[nameCol]);
    if (nm && !NAME_RE.test(nm) && row.some((c, i) => i !== nameCol && typeof c === 'number')) break;
    start++;
  }
  const top = Math.max(0, h - 2), width = Math.max(...grid.slice(top, start).map(r => r.length));
  const cols = [];
  for (let c = 0; c < width; c++) {
    const parts = [];
    for (let r = top; r < start; r++) {
      const t = norm(grid[r]?.[c]);
      // ignore title rows that are a single wide merged banner
      const banner = (merges || []).some(m => m.s.r === r && m.s.r < h && m.s.c <= c && c <= m.e.c && m.e.c - m.s.c > 5);
      if (t && !banner && typeof grid[r][c] !== 'number' && parts.at(-1) !== t) parts.push(t);
    }
    cols.push(parts);
  }
  return { h, start, cols, grid };
}

export function autoMap(cols) {
  const map = {}, set = (k, i) => { if (map[k] === undefined) map[k] = i; };
  const groups = {};
  let prev = null;
  cols.forEach((parts, i) => {
    const full = parts.join(' '), last = parts.at(-1) || '';
    const has = re => parts.some(p => re.test(p));
    if (!full) { prev = null; return; }
    if (has(ID_RE)) return set('empId', i);
    if (has(NAME_RE)) return set('name', i);
    if (has(/PAY(ROLL)? ?DATE|DATE OF PAY|^DATE$/)) return set('payDate', i);
    if (/NET ?(PAY|SALARY)/.test(full)) return set('net', i);
    if (/GROSS/.test(full)) return set('gross', i);
    if (/TOTAL.*DED/.test(full) || /^DED.*TOTAL/.test(full)) return; // calculated, not read
    if (has(/^ADJ/)) return set(map.adj === undefined ? 'adj' : 'adj2', i);
    if (has(/INS(URANCE|\.)? ?CARD/)) return set(map.card === undefined ? 'card' : 'card2', i);
    for (const [k, , re] of DEDUCTIONS) if (re.test(last) || parts.some(p => re.test(p))) return set(k, i);
    let g = earningGroup(full);
    const isUnit = UNIT_H.test(last) || UNIT_A.test(last);
    // unmerged group titles: an "AMOUNT" column right after its "HRS" column
    if (!g && isUnit && prev) g = prev;
    if (!g) { prev = null; return; }
    (groups[g] ||= []).push({ i, last });
    prev = g;
  });
  for (const [g, list] of Object.entries(groups)) {
    const rest = [];
    for (const { i, last: text } of list) {
      const last = text.replace(/\(.*?\)/g, '').trim(); // "(BEYOND 8 HRS)" is not a unit label
      if (UNIT_H.test(last) || /(HRS?|HOURS|IN DAYS)\b/.test(last) && !/AMT|AMOUNT/.test(last)) set(g + '_h', i);
      else if (UNIT_A.test(last) || /AMT|AMOUNT/.test(last)) set(g + '_a', i);
      else rest.push(i);
    }
    for (const i of rest) set(map[g + '_h'] === undefined ? g + '_h' : g + '_a', i);
  }
  return map;
}

// The mapping used until someone presses "Save mapping".
const DEFAULT_COLS = 'empId:F name:G payDate:A reg_h:AQ reg_a:AS regOt_h:AV regOt_a:AW np_h:AZ np_a:BA npOt_h:BB npOt_a:BC rhp_h:BD rhp_a:BE rh_h:BF rh_a:BG rhOt_h:BH rhOt_a:BI rhNp_h:BJ rhNp_a:BK rhNpOt_h:BL rhNpOt_a:BM sh_h:BN sh_a:BO shOt_h:BP shOt_a:BQ shNp_h:BR shNp_a:BS shNpOt_h:BT shNpOt_a:BU rd_h:BV rd_a:BW rdOt_h:BX rdOt_a:BY rdNp_h:BZ rdNp_a:CA rdNpOt_h:CB rdNpOt_a:CC leave_h:CT leave_a:CU gross:CX welfare:DB hip:DC card:DD misc:DF loan1:DJ loan2:DK loan3:DP sssLoan:DS sss:DL phic:DM hdmf:DN adj:DQ adj2:DR net:DT gai:DE annualMed:DG medical:DH card2:DI';
const colIndex = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
// Header text without dates, so "ADJ. 06/30/2026" still matches next payroll.
const headKey = parts => (parts || []).join(' | ')
  .replace(/\d\d?\/\d\d?\/\d{2,4}|\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.? \d[\d, \-]*/g, '#');

export const toSaved = (map, cols) => Object.fromEntries(FIELDS.map(([k]) =>
  [k, map[k] === undefined ? { col: -1, head: '' } : { col: map[k], head: headKey(cols[map[k]]) }]));

export function startMap(cols, saved) {
  let auto = autoMap(cols);
    const def = Object.fromEntries(DEFAULT_COLS.split(' ').map(x => x.split(':')).map(([k, c]) => [k, colIndex(c)]));
  if (/NET ?PAY/.test((cols[def.net] || []).join(' '))) auto = def; // also fills fields added after a save
  if (!saved) return auto;
  const map = {};
  for (const [k] of FIELDS) {
    const s = saved[k];
    if (!s) { if (auto[k] !== undefined) map[k] = auto[k]; continue; }
    if (s.col < 0) continue;
    // same heading, nearest to where it was (handles inserted columns)
    const hits = cols.map((p, i) => i).filter(i => headKey(cols[i]) === s.head)
      .sort((a, b) => Math.abs(a - s.col) - Math.abs(b - s.col));
    if (hits.length) map[k] = hits[0];
    else if (auto[k] !== undefined) map[k] = auto[k];
  }
  return map;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const iso = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : '';
};
export function toISO(v) {
  if (typeof v === 'number') return v > 36000 && v < 80000 ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : '';
  const t = norm(v);
  let m;
  if ((m = t.match(/(20\d\d)-(\d\d?)-(\d\d?)/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = t.match(/(\d\d?)\/(\d\d?)\/(20\d\d)(?!.*\d\d?\/\d)/))) return iso(+m[3], +m[1], +m[2]); // month/day/year
  const mon = t.match(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.? (\d\d?)(?: ?(?:-|TO) ?(?:[A-Z]+\.? )?(\d\d?))?,? (20\d\d)/);
  if (mon) {
    const all = [...t.matchAll(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)/g)];
    return iso(+mon[4], MONTHS.indexOf(all.at(-1)[1]) + 1, +(mon[3] || mon[2])); // a range uses its end date
  }
  return '';
}

export function findDate(rows, h) {
  for (let r = 0; r < h; r++) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c++) {
      const t = norm(row[c]);
      if (!/DATE|PERIOD|PAYROLL|PAY ?OUT/.test(t)) continue;
      for (const v of [row[c], ...row.slice(c + 1, c + 6)]) { const d = toISO(v); if (d) return { date: d, label: t }; }
    }
  }
  for (let r = 0; r < h; r++) for (const v of rows[r] || []) { const d = toISO(v); if (d) return { date: d, label: norm(v) }; }
  return { date: '', label: '' };
}

const num = v => {
  if (typeof v === 'number') return Math.round(v * 100) / 100;
  let t = String(v ?? '').replace(/[,\s₱]|PHP/gi, '');
  if (/^\(.*\)$/.test(t)) t = '-' + t.slice(1, -1);
  return t === '' || t === '-' ? 0 : Number.isFinite(+t) ? Math.round(+t * 100) / 100 : 0;
};

// rows = raw values, textRows = displayed text (keeps leading zeros in IDs)
export function extract(rows, textRows, start, map) {
  const records = [], noId = [], off = [], dates = new Set();
  for (let r = start; r < rows.length; r++) {
    const row = rows[r] || [];
    const name = String(row[map.name] ?? '').trim();
    const empId = empKey(textRows[r]?.[map.empId]);
    if (/^(GRAND |SUB ?)?TOTALS?\b/.test(norm(name)) || /TOTAL/.test(empId)) continue;
    if (!name) continue;
    if (!empId) { noId.push(name); continue; }
    const values = {};
    for (const [k] of FIELDS.slice(3)) values[k] = map[k] === undefined ? 0 : num(row[map[k]]);
    if (map.payDate !== undefined) { const d = toISO(row[map.payDate]); if (d) dates.add(d); }
    // These two are typed as negative numbers in the sheet; show them as normal deductions.
    for (const k of ['loan3', 'sssLoan']) values[k] = 0 - values[k];
    values.totalDed = Math.round(DEDUCTIONS.reduce((s, [k]) => s + values[k], 0) * 100) / 100;
    // Like the Excel formula, add the unrounded figures and round only the result.
    const raw = k => typeof row[map[k]] === 'number' ? row[map[k]] : values[k];
    const loan = k => k === 'loan3' || k === 'sssLoan';
    const ded = DEDUCTIONS.reduce((s, [k]) => loan(k) ? s : s + raw(k), 0);
    // same order as the Excel formula; raw loan3 and sssLoan are already negative
    const exact = raw('gross') - ded + (map.loan3 === undefined ? 0 : row[map.loan3] || 0) + raw('adj') + raw('adj2') + (map.sssLoan === undefined ? 0 : row[map.sssLoan] || 0);
    // Excel works to 15 significant digits before rounding half cents up.
    const net = Math.sign(exact) * Math.round(+(Math.abs(exact) * 100).toPrecision(15)) / 100;
    if (map.net !== undefined && Math.abs(net - values.net) > 0.05) off.push(name);
    values.net = net;
    records.push({ empId, name, values });
  }
  return { records, noId, off, dates: [...dates] };
}
