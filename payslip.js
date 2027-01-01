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
  ${ADJUSTMENTS.map(([k, label]) => `<tr><td colspan="2">${esc(p[k + 'Label'] || label)}</td><td>${money(v[k])}</td></tr>`).join('')}</tbody></table>
  <div class="net"><span>NET PAY</span><strong>${money(v.net)}</strong></div>
  ${design.payslipNote ? `<p class="note">${esc(design.payslipNote)}</p>` : ''}
</article>`;
}

export function downloadPDF(p, design = {}, logo = '') {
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
    if (shade) { d.setFillColor(235, 238, 243); d.rect(L, y - 4, R - L, 5.6, 'F'); }
    font(9.5, bold); text(a, L + 2, y); if (b !== '') text(b, 145, y, { align: 'right' }); text(c, R - 2, y, { align: 'right' });
    d.setDrawColor(220); d.line(L, y + 1.6, R, y + 1.6); y += 5.6;
  };
  y += 4; line('Earnings', 'Hours / Days', 'Amount', true, true);
  for (const [k, label] of EARNINGS) line(label + (k === 'leave' ? ' (days)' : ''), money(p.values[k + '_h']), money(p.values[k + '_a']));
  line('Gross Pay', '', money(p.values.gross), true);
  y += 4; line('Deductions', '', 'Amount', true, true);
  for (const [k, label] of DEDUCTIONS) line(label, '', money(p.values[k]));
  line('Total Deduction', '', money(p.values.totalDed), true);
  for (const [k, label] of ADJUSTMENTS) line(p[k + 'Label'] || label, '', money(p.values[k]));
  y += 5; d.setFillColor(30, 41, 59); d.rect(L, y - 5, R - L, 10, 'F'); d.setTextColor(255);
  font(12, true); text('NET PAY', L + 3, y + 1.5); text('PHP ' + money(p.values.net), R - 3, y + 1.5, { align: 'right' }); d.setTextColor(0);
  if (design.payslipNote) { font(8.5); text(d.splitTextToSize(design.payslipNote, R - L), L, y + 12); }
  d.save(`Payslip_${p.empId}_${p.payDate}.pdf`);
}
