import { EARNINGS, DEDUCTIONS, ADJUSTMENTS } from './parser.js';
export const money = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const niceDate = d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

export function payslipHTML(p, design = {}, logo = '') {
  const v = p.values;
  return `<article class="payslip">
  <header>${logo ? `<img src="${esc(logo)}" alt="">` : ''}<div><h2>${esc(p.company || design.companyName || 'Company Name')}</h2><p>PAYSLIP</p></div></header>
  <dl><div><dt>Name</dt><dd>${esc(p.name)}</dd></div><div><dt>Employee ID</dt><dd>${esc(p.empId)}</dd></div><div><dt>Payroll date</dt><dd>${niceDate(p.payDate)}</dd></div></dl>
  <table><thead><tr><th>Earnings</th><th>Hours / Days</th><th>Amount</th></tr></thead><tbody>
  ${EARNINGS.map(([k, label]) => `<tr><td>${label}${k === 'leave' ? ' (days)' : ''}</td><td>${money(v[k + '_h'])}</td><td>${money(v[k + '_a'])}</td></tr>`).join('')}
  <tr class="total"><td colspan="2">Gross Pay</td><td>${money(v.gross)}</td></tr></tbody></table>
  <table><thead><tr><th colspan="2">Deductions</th><th>Amount</th></tr></thead><tbody>
  ${DEDUCTIONS.map(([k, label]) => `<tr><td colspan="2">${label}</td><td>${money(v[k])}</td></tr>`).join('')}
  <tr class="total"><td colspan="2">Total Deduction</td><td>${money(v.totalDed)}</td></tr>
  ${ADJUSTMENTS.map(([k, label]) => `<tr><td colspan="2">${label}</td><td>${money(v[k])}</td></tr>`).join('')}</tbody></table>
  <div class="net"><span>NET PAY</span><strong>${money(v.net)}</strong></div>
  ${design.payslipNote ? `<p class="note">${esc(design.payslipNote)}</p>` : ''}
</article>`;
}

export function makePDF(p, design = {}, logo = '') {
  const { jsPDF } = window.jspdf;
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  const L = 15, R = 195; let y = 16;
  const text = (s, x, yy, opt) => d.text(String(s), x, yy, opt);
  const font = (size, bold) => { d.setFont('helvetica', bold ? 'bold' : 'normal'); d.setFontSize(size); };
  let x = L;
  if (logo) try { const i = d.getImageProperties(logo); const w = Math.min(35, 16 * i.width / i.height); d.addImage(logo, L, y - 6, w, w * i.height / i.width); x = L + w + 5; } catch { /* unsupported image */ }
  font(15, true); text(p.company || design.companyName || 'Company Name', x, y);
  font(10); text('PAYSLIP', x, y + 6); y += 18;
  font(10);
  for (const [k, val] of [['Name', p.name], ['Employee ID', p.empId], ['Payroll date', niceDate(p.payDate)]]) { text(k, L, y); font(10, true); text(val, L + 30, y); font(10); y += 5.5; }
  const line = (a, b, c, bold, shade) => {
    if (shade) { d.setFillColor(235, 238, 243); d.rect(L, y - 3.4, R - L, 4.7, 'F'); }
    font(9, bold); text(a, L + 2, y); if (b !== '') text(b, 145, y, { align: 'right' }); text(c, R - 2, y, { align: 'right' });
    d.setDrawColor(220); d.line(L, y + 1.3, R, y + 1.3); y += 4.7;
  };
  y += 4; line('Earnings', 'Hours / Days', 'Amount', true, true);
  for (const [k, label] of EARNINGS) line(label + (k === 'leave' ? ' (days)' : ''), money(p.values[k + '_h']), money(p.values[k + '_a']));
  line('Gross Pay', '', money(p.values.gross), true);
  y += 4; line('Deductions', '', 'Amount', true, true);
  for (const [k, label] of DEDUCTIONS) line(label, '', money(p.values[k]));
  line('Total Deduction', '', money(p.values.totalDed), true);
  for (const [k, label] of ADJUSTMENTS) line(label, '', money(p.values[k]));
  y += 5; d.setFillColor(30, 41, 59); d.rect(L, y - 5, R - L, 10, 'F'); d.setTextColor(255);
  font(12, true); text('NET PAY', L + 3, y + 1.5); text('PHP ' + money(p.values.net), R - 3, y + 1.5, { align: 'right' }); d.setTextColor(0);
  if (design.payslipNote) { font(8.5); text(d.splitTextToSize(design.payslipNote, R - L), L, y + 12); }
  return d.output('blob');
}

// Draws the payslip on a canvas, for "Save as image". No extra library needed.
export function payslipCanvas(p, design = {}, logo = null) {
  const W = 760, L = 32, R = W - 32, S = 2, v = p.values;
  const cv = document.createElement('canvas');
  const paint = c => {
    let y = 32, x = L;
    const text = (s, xx, yy, size = 14, bold = false, color = '#0f172a', align = 'left', max) => {
      c.font = `${bold ? 700 : 400} ${size}px system-ui, -apple-system, Roboto, Arial, sans-serif`;
      c.fillStyle = color; c.textAlign = align; c.fillText(String(s), xx, yy, max);
    };
    const box = (yy, h, color) => { c.fillStyle = color; c.fillRect(L, yy, R - L, h); };
    const row = (a, b, amount, bold, head) => {
      if (head) box(y, 24, '#f1f5f9');
      text(a, L + 6, y + 17, 13, bold || head);
      if (b !== '') text(b, 560, y + 17, 13, head, '#0f172a', 'right');
      text(amount, R - 6, y + 17, 13, bold || head, '#0f172a', 'right');
      box(y + 24, 1, '#e2e8f0'); y += 25;
    };
    if (logo) { const w = Math.min(130, 56 * logo.width / logo.height); c.drawImage(logo, L, y, w, w * logo.height / logo.width); x = L + w + 16; }
    text(p.company || design.companyName || 'Company Name', x, y + 24, 22, true, '#0f172a', 'left', R - x);
    text('PAYSLIP', x, y + 46, 12);
    y += 62; box(y, 3, design.primary || '#1d4ed8'); y += 30;
    for (const [k, val] of [['Name', p.name], ['Employee ID', p.empId], ['Payroll date', niceDate(p.payDate)]]) {
      text(k, L, y, 14, false, '#475569'); text(val, L + 130, y, 14, true, '#0f172a', 'left', R - L - 130); y += 22;
    }
    y += 4; row('Earnings', 'Hours / Days', 'Amount', false, true);
    for (const [k, label] of EARNINGS) row(label + (k === 'leave' ? ' (days)' : ''), money(v[k + '_h']), money(v[k + '_a']));
    row('Gross Pay', '', money(v.gross), true);
    y += 10; row('Deductions', '', 'Amount', false, true);
    for (const [k, label] of DEDUCTIONS) row(label, '', money(v[k]));
    row('Total Deduction', '', money(v.totalDed), true);
    for (const [k, label] of ADJUSTMENTS) row(label, '', money(v[k]));
    y += 12; box(y, 44, '#1e293b');
    text('NET PAY', L + 14, y + 28, 17, false, '#fff'); text(money(v.net), R - 14, y + 28, 18, true, '#fff', 'right'); y += 44;
    // wrap the optional note
    for (const para of String(design.payslipNote || '').split('\n').filter(Boolean)) {
      let line = '';
      for (const word of para.split(' ')) {
        c.font = '400 12px system-ui, sans-serif';
        if (line && c.measureText(line + ' ' + word).width > R - L) { y += 18; text(line, L, y, 12, false, '#475569'); line = word; }
        else line = line ? line + ' ' + word : word;
      }
      y += 18; text(line, L, y, 12, false, '#475569', 'left', R - L);
    }
    return y + 32;
  };
  cv.width = W * S; cv.height = 10;
  const height = paint(cv.getContext('2d')); // first pass measures
  cv.height = height * S;
  const c = cv.getContext('2d');
  c.scale(S, S); c.fillStyle = '#fff'; c.fillRect(0, 0, W, height);
  paint(c);
  return cv;
}
