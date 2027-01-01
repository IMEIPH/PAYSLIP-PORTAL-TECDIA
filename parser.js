// Reads the PAYROLL sheet layout. Pure functions (no browser/Firebase code).
export const EARNINGS = [
  ['reg', 'Regular Working', 'Regular Working Hours', 'Regular Working Hours Amount'],
  ['regOt', 'Regular OT', 'Regular OT Hours', 'Regular OT Amount'],
  ['np', 'Night Premium', 'Night Premium Hours', 'Night Premium Amount'],
  ['npOt', 'Night Premium OT', 'Night Premium OT Hours', 'Night Premium OT Amount'],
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
  ['misc', 'Misc.', /^MISC/],
  ['loan1', 'Salary Loan 1', /(SALARY|SAL) ?LOAN ?#? ?1/],
  ['loan2', 'Salary Loan 2', /(SALARY|SAL) ?LOAN ?#? ?2/],
  ['loan3', 'Salary Loan 3', /(SALARY|SAL) ?LOAN ?#? ?3/],
  ['sssLoan', 'SSS Loan Deduction', /SSS.*LOAN/],
  ['sss', 'SSS W/Held', /^SSS(?!.*LOAN)/],
  ['phic', 'PHIC W/Held', /PHIC|PHIL ?HEALTH/],
  ['hdmf', 'HDMF W/Held', /HDMF|PAG.?IBIG/],
  ['adj', 'Adjustment', /^ADJ/]
];
export const FIELDS = [
  ['empId', 'Employee ID'], ['name', 'Name'], ['payDate', 'Payroll Date (if it is a column)'],
  ...EARNINGS.flatMap(([k, , h, a]) => [[k + '_h', h], [k + '_a', a]]),
  ['gross', 'Gross Pay'],
  ...DEDUCTIONS.map(([k, l]) => [k, l]),
  ['totalDed', 'Total Deduction'], ['net', 'Net Pay']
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
    if (/TOTAL.*DED/.test(full) || /^DED.*TOTAL/.test(full)) return set('totalDed', i);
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
    for (const { i, last } of list) {
      if (UNIT_H.test(last) || /(HRS?|HOURS|IN DAYS)\b/.test(last) && !/AMT|AMOUNT/.test(last)) set(g + '_h', i);
      else if (UNIT_A.test(last) || /AMT|AMOUNT/.test(last)) set(g + '_a', i);
      else rest.push(i);
    }
    for (const i of rest) set(map[g + '_h'] === undefined ? g + '_h' : g + '_a', i);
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
  const records = [], noId = [], dates = new Set();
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
    records.push({ empId, name, values });
  }
  return { records, noId, dates: [...dates] };
}
