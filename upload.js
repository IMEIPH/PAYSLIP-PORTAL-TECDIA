import { db, doc, getDoc, getDocs, setDoc, deleteDoc, collection, writeBatch, serverTimestamp } from './firebase.js';
import { FIELDS, analyze, startMap, toSaved, extract, findDate, colLetter } from './parser.js';
import { payslipHTML, niceDate, money } from './payslip.js';
import { $, $$, esc, ask, friendly } from './ui.js';
import { design, images } from './design.js';

let me, root, sheet, map;
let open = { map: true, slip: true }, note = '';

export async function renderUpload(el, user) {
  me = user; root = el;
  el.innerHTML = `<div class="card"><h2>Upload payroll</h2>
    <p>Choose the Excel file. Only the <b>PAYROLL</b> tab is read; other tabs are ignored and the file itself is not stored.</p>
    <input type="file" id="file" accept=".xlsx,.xlsm,.xls,.xlsb"><p id="upMsg" class="msg"></p></div>
    <div id="review"></div><div class="card"><h3>Uploaded payrolls</h3><div id="history">Loading…</div></div>`;
  $('#file', el).onchange = e => e.target.files[0] && readFile(e.target.files[0]).catch(err => say(friendly(err)));
  await history();
}
const say = (t, ok) => { const m = $('#upMsg', root); m.textContent = t; m.classList.toggle('ok', !!ok); };

async function readFile(file) {
  say('Reading…', true);
  $('#review', root).innerHTML = '';
  const buf = await file.arrayBuffer();
  const names = XLSX.read(buf, { bookSheets: true }).SheetNames;
  const name = names.find(n => n.trim().toUpperCase() === 'PAYROLL');
  if (!name) throw new Error(`No tab named PAYROLL. Tabs found: ${names.join(', ')}`);
  // cellStyles tells us which columns are hidden; hidden cells are read like any other
  const ws = XLSX.read(buf, { sheets: name, cellStyles: true }).Sheets[name];
  const range = XLSX.utils.decode_range(ws['!ref']); range.s = { r: 0, c: 0 };
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range, blankrows: true });
  const text = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', range, blankrows: true });
  const info = analyze(rows, ws['!merges']);
  sheet = { rows, text, ...info, hidden: ws['!cols'] || [], company: String(text[0]?.[0] ?? '').trim() }; // cell A1
  const saved = (await getDoc(doc(db, 'config', 'mapping'))).data();
  map = startMap(info.cols, saved?.fields);
  open = { map: true, slip: true }; note = '';
  say('');
  review(findDate(rows, info.h));
}
// Company name (cell A1) is kept on each payslip.
const extras = () => ({ company: sheet.company });

function review(found) {
  const label = i => `${colLetter(i)}: ${sheet.cols[i].join(' › ') || '(blank)'}${sheet.hidden[i]?.hidden ? ' (hidden in Excel)' : ''}`;
  const missing = FIELDS.filter(([k]) => k !== 'payDate' && map[k] === undefined).map(f => f[1]);
  const rec = map.empId !== undefined && map.name !== undefined ? extract(sheet.rows, sheet.text, sheet.start, map) : { records: [], noId: [], off: [], dates: [] };
  const date = rec.dates.length === 1 ? rec.dates[0] : found.date;
  const dup = [...new Set(rec.records.map(r => r.empId).filter((id, i, a) => a.indexOf(id) !== i))];
  const problems = [];
  if (map.empId === undefined) problems.push('Choose the Employee ID column below.');
  if (map.name === undefined) problems.push('Choose the Name column below.');
  if (dup.length) problems.push('Same ID appears twice: ' + dup.join(', '));
  if (rec.dates.length > 1) problems.push('The sheet has more than one payroll date: ' + rec.dates.join(', '));
  if (!rec.records.length) problems.push('No employee rows found.');

  $('#review', root).innerHTML = `<div class="card">
    <h3>Check before uploading</h3>
    <p><b>${rec.records.length}</b> employees · total net pay <b>${money(rec.records.reduce((s, r) => s + r.values.net, 0))}</b></p>
    <label>Payroll date<input type="date" id="pDate" value="${date}"></label>
    ${found.label ? `<small>Found in the sheet: ${esc(found.label)}</small>` : ''}
    ${problems.map(p => `<p class="msg">⛔ ${esc(p)}</p>`).join('')}
    ${missing.length ? `<p class="msg">⚠️ No column matched for: ${esc(missing.join(', '))}. These will show 0.00.</p>` : ''}
    ${rec.off.length ? `<p class="msg">⚠️ The calculated Net Pay differs from the Excel for ${rec.off.length} employees: ${esc(rec.off.slice(0, 10).join(', '))}</p>` : ''}
    ${rec.noId.length ? `<p class="msg">⚠️ Skipped (no ID): ${esc(rec.noId.slice(0, 20).join(', '))}</p>` : ''}
    <details data-sec="map" ${open.map ? 'open' : ''}><summary>Column matching (check this on the first upload)</summary><div class="grid">
    ${FIELDS.map(([k, l]) => `<label>${l}<select data-field="${k}"><option value="">— none —</option>${sheet.cols.map((_, i) => `<option value="${i}" ${map[k] === i ? 'selected' : ''}>${esc(label(i))}</option>`).join('')}</select></label>`).join('')}
    </div><div class="actions"><button type="button" id="saveMap" class="ghost">Save mapping</button></div><p id="mapMsg" class="msg ok">${note}</p></details>
    ${rec.records[0] ? `<details data-sec="slip" ${open.slip ? 'open' : ''}><summary>Preview first payslip</summary>${payslipHTML({ ...rec.records[0], ...extras(), payDate: date || '2000-01-01' }, design, images.logo)}</details>` : ''}
    <div class="actions"><button id="go" ${problems.length ? 'disabled' : ''}>Upload ${rec.records.length} payslips</button></div></div>`;

  $$('[data-sec]', root).forEach(d => d.ontoggle = () => { if (d.isConnected) open[d.dataset.sec] = d.open; });
  $('#saveMap', root).onclick = async () => {
    const m = $('#mapMsg', root);
    try {
      await setDoc(doc(db, 'config', 'mapping'), { fields: toSaved(map, sheet.cols) });
      note = 'Mapping saved. It will be used for the next uploads.';
      m.classList.add('ok'); m.textContent = note;
    } catch (e) { m.classList.remove('ok'); m.textContent = friendly(e); }
  };
  $$('[data-field]', root).forEach(s => s.onchange = () => {
    if (s.value === '') delete map[s.dataset.field]; else map[s.dataset.field] = +s.value;
    note = 'Not saved yet. Press Save mapping to keep this change.';
    review({ ...found, date: $('#pDate', root).value || found.date });
  });
  $('#go', root).onclick = async () => {
    const btn = $('#go', root); btn.disabled = true;
    try { await upload(rec.records.map(r => ({ ...r, ...extras() })), $('#pDate', root).value); }
    catch (e) { say(friendly(e)); await ask(`<h2>❌ Upload failed</h2><p>${esc(friendly(e))}</p>`, 'OK', false); }
    btn.disabled = false;
  };
}

async function inBatches(items, fn, step = () => {}) {
  for (let i = 0; i < items.length; i += 50) { // small batches so the bar moves smoothly
    const b = writeBatch(db), part = items.slice(i, i + 50);
    part.forEach(x => fn(b, x));
    await b.commit();
    step(part.length);
  }
}
// Pop-up with a loading bar; it cannot be closed while uploading.
function progressBox(total) {
  const d = document.createElement('dialog');
  d.innerHTML = `<h2>Uploading…</h2><progress max="${total}" value="0" style="width:100%;height:1.2rem;accent-color:var(--primary)"></progress><p></p><p>Please keep this page open.</p>`;
  d.oncancel = e => e.preventDefault();
  document.body.append(d);
  d.showModal();
  let done = 0;
  const step = n => {
    done += n;
    d.querySelector('progress').value = done;
    d.querySelector('p').textContent = `${Math.round(done / total * 100)}%`;
  };
  step(0);
  return { step, close: () => { d.close(); d.remove(); } };
}
const slipRef = (id, date) => doc(db, 'payslips', `${id}__${date}`);

async function upload(records, date) {
  if (!date) return say('Enter the payroll date first.');
  const ref = doc(db, 'payrolls', date), old = (await getDoc(ref)).data();
  if (old) {
    const when = old.uploadedAt?.toDate().toLocaleString() || 'earlier';
    const ok = await ask(`<h2>⚠️ Already uploaded</h2><p>Payroll <b>${niceDate(date)}</b> was uploaded ${esc(when)} by <b>${esc(old.by)}</b> (${old.count} employees).</p>
      <p>Replacing it with this file (<b>${records.length}</b> employees) overwrites the old payslips. Anyone not in the new file loses the payslip for this date.</p>`, 'Replace');
    if (!ok) return say('Upload cancelled. Nothing was changed.', true);
  } else if (!await ask(`<h2>Upload payroll?</h2><p><b>${records.length}</b> payslips dated <b>${niceDate(date)}</b>.</p>`, 'Upload')) return;

  say('');
  const ids = records.map(r => r.empId), before = old?.empIds || [];
  const removed = before.filter(id => !ids.includes(id));
  const meta = { by: me.by, count: records.length, revision: (old?.revision || 0) + 1, uploadedAt: serverTimestamp() };
  const box = progressBox(records.length + removed.length + 2); // +2 for the start and finish records
  try {
    await setDoc(ref, { ...meta, empIds: [...new Set([...before, ...ids])], status: 'uploading' });
    box.step(1);
    await inBatches(records, (b, r) => b.set(slipRef(r.empId, date), { ...r, payDate: date, revision: meta.revision }), box.step);
    await inBatches(removed, (b, id) => b.delete(slipRef(id, date)), box.step);
    await setDoc(ref, { ...meta, empIds: ids, status: 'ready' });
    box.step(1);
  } catch (e) {
    box.close();
    const why = friendly(e) + ' The upload may be incomplete. Upload the same file again.';
    say(why);
    await ask(`<h2>❌ Upload failed</h2><p>${esc(why)}</p>`, 'OK', false);
    return;
  }
  box.close();
  $('#review', root).innerHTML = '';
  $('#file', root).value = '';
  say(`Done. ${records.length} payslips uploaded for ${niceDate(date)}.`, true);
  history().catch(e => console.warn(e));
  await ask(`<h2>✅ Upload complete</h2><p><b>${records.length}</b> payslips dated <b>${niceDate(date)}</b> were uploaded successfully.</p>`, 'OK', false);
}

async function history() {
  const snap = await getDocs(collection(db, 'payrolls'));
  const list = snap.docs.map(d => ({ date: d.id, ...d.data() })).sort((a, b) => b.date.localeCompare(a.date));
  $('#history', root).innerHTML = list.length ? `<div class="scroll"><table><tr><th>Payroll date</th><th>Employees</th><th>Rev.</th><th>By</th><th></th></tr>${list.map(p =>
    `<tr><td>${niceDate(p.date)}${p.status === 'ready' ? '' : ' ⚠️ incomplete'}</td><td>${p.count}</td><td>${p.revision}</td><td>${esc(p.by)}</td><td><button class="ghost small" data-del="${p.date}">Delete</button></td></tr>`).join('')}</table></div>` : 'None yet.';
  $$('[data-del]', root).forEach(b => b.onclick = async () => {
    const p = list.find(x => x.date === b.dataset.del);
    if (!await ask(`<p>Delete all payslips for <b>${niceDate(p.date)}</b>?</p>`, 'Delete')) return;
    try {
      await inBatches(p.empIds, (batch, id) => batch.delete(slipRef(id, p.date)));
      await deleteDoc(doc(db, 'payrolls', p.date));
      await history();
    } catch (e) { say(friendly(e)); }
  });
}
