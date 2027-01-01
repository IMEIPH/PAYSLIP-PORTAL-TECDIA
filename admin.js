import { db, auth, doc, getDoc, getDocs, setDoc, deleteDoc, collection, writeBatch, GoogleAuthProvider, reauthenticateWithPopup } from './firebase.js';
import { empKey, norm } from './parser.js';
import { $, $$, esc, ask, friendly } from './ui.js';
import { design, images, apply, DEFAULTS, FONTS } from './design.js';

let root, people = [];

export async function renderAdmin(el) {
  root = el;
  const sheetCfg = (await getDoc(doc(db, 'config', 'sheet'))).data() || { url: 'https://docs.google.com/spreadsheets/d/1U8CTbdkGL_rn6WozmJ0zzLYfMT-CLYhzyxJSHCV8SRA/edit', tab: 'TECDIA', idCol: 'G', nameCol: 'H,I' };
  el.innerHTML = `
  <div class="card"><h2>Masterlist</h2>
    <p>Only IDs in this list can register. Sync again whenever you hire someone.</p>
    <label>Google Sheet link<input id="gUrl" value="${esc(sheetCfg.url)}" placeholder="https://docs.google.com/spreadsheets/d/…"></label>
    <label>Tab name<input id="gTab" value="${esc(sheetCfg.tab)}"></label>
    <div class="grid"><label>Column with ID numbers<input id="gIdCol" value="${esc(sheetCfg.idCol || 'G')}"></label>
    <label>Name columns (family, first)<input id="gNameCol" value="${esc(sheetCfg.nameCol || 'H,I')}" placeholder="e.g. H,I"></label></div>
    <div class="actions"><button id="sync">Sync from Google Sheet</button></div>
    <label>…or upload the masterlist as Excel / CSV<input type="file" id="mFile" accept=".xlsx,.xls,.csv"></label>
    <p id="mMsg" class="msg"></p></div>
  <div class="card"><h2>Employees and uploaders</h2>
    <p>Tick <b>Uploader</b> to let that ID upload payroll. Give each person their registration code privately.</p>
    <p>A new uploader has <b>24 hours</b> to open the site, tap <b>Register</b> and choose a password. No code is needed.</p>
    <form id="addUp"><label>Add an uploader by ID number<input id="upId" required autocomplete="off"></label><button>Add uploader</button></form>
    <p id="uMsg" class="msg"></p><div id="uploaders"></div>
    <input id="filter" placeholder="Search ID or name">
    <div class="actions"><button id="csv" class="ghost">Download codes (CSV)</button></div>
    <div class="scroll" id="people">Loading…</div></div>
  <div class="card"><h2>Design</h2><p>Changes preview instantly. Press <b>Save design</b> to publish.</p>
    <div class="grid">${fields()}</div>
    <label>Footer text<textarea data-d="footer">${esc(design.footer)}</textarea></label>
    <label>Note at the bottom of each payslip<textarea data-d="payslipNote">${esc(design.payslipNote)}</textarea></label>
    <label>Custom CSS (advanced)<textarea data-d="customCss" rows="4" placeholder=".top { justify-content: center; }">${esc(design.customCss)}</textarea></label>
    <div class="grid">${[['logo', 'Logo'], ['header', 'Header banner'], ['bg', 'Background image']].map(([k, l]) =>
      `<div><label>${l}<input type="file" accept="image/*" data-img="${k}"></label><button class="ghost small" data-clear="${k}">Remove</button></div>`).join('')}</div>
    <div class="actions"><button id="reset" class="ghost">Reset to default</button><button id="save">Save design</button></div>
    <p id="dMsg" class="msg"></p></div>`;

  $('#sync', el).onclick = () => run('#mMsg', syncSheet);
  $('#mFile', el).onchange = e => e.target.files[0] && run('#mMsg', () => fromFile(e.target.files[0]));
  $('#addUp', el).onsubmit = e => { e.preventDefault(); addUploader(); };
  $('#filter', el).oninput = drawPeople;
  $('#csv', el).onclick = csv;
  $$('[data-d]', el).forEach(i => i.oninput = () => { design[i.dataset.d] = ['range'].includes(i.type) ? +i.value : i.value; apply(); });
  $$('[data-img]', el).forEach(i => i.onchange = () => i.files[0] && run('#dMsg', async () => {
    images[i.dataset.img] = await shrink(i.files[0], i.dataset.img); apply(); return 'Preview ready. Press Save design.';
  }));
  $$('[data-clear]', el).forEach(b => b.onclick = () => { images[b.dataset.clear] = ''; apply(); });
  $('#save', el).onclick = () => run('#dMsg', async () => {
    await setDoc(doc(db, 'public', 'design'), { ...design });
    for (const k of Object.keys(images)) await setDoc(doc(db, 'public', k), { data: images[k] });
    return 'Saved.';
  });
  $('#reset', el).onclick = () => { Object.assign(design, DEFAULTS); images.logo = images.header = images.bg = ''; apply(); renderAdmin(el); };
  await loadPeople();
}

function fields() {
  const t = (k, l) => `<label>${l}<input data-d="${k}" value="${esc(design[k])}"></label>`;
  const c = (k, l) => `<label>${l}<input type="color" data-d="${k}" value="${esc(design[k])}"></label>`;
  const r = (k, l, min, max) => `<label>${l}<input type="range" data-d="${k}" min="${min}" max="${max}" value="${design[k]}"></label>`;
  const f = (k, l) => `<label>${l}<select data-d="${k}">${FONTS.map(x => `<option ${design[k] === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;
  return t('siteTitle', 'Page title') + t('subtitle', 'Subtitle') + t('companyName', 'Company name') + f('font', 'Body font') + f('headFont', 'Heading font') +
    r('size', 'Font size', 13, 20) + c('primary', 'Main colour') + c('text', 'Text colour') + c('bg', 'Background colour') + c('card', 'Panel colour') +
    r('cardOpacity', 'Panel opacity', 40, 100) + r('overlay', 'Darken background', 0, 80) + r('radius', 'Corner roundness', 0, 32) +
    t('searchTitle', 'Search box title') + t('idLabel', 'ID label') + t('dateLabel', 'Date label') + t('buttonText', 'Button text') +
    r('sWidth', 'Search box width', 260, 900) + c('sBg', 'Search box colour') + c('sBorder', 'Search box border') + r('sRadius', 'Search box roundness', 0, 40);
}

async function run(msgSel, fn) {
  const m = $(msgSel, root); m.classList.add('ok'); m.textContent = 'Working…';
  try { m.textContent = await fn() || ''; }
  catch (e) { m.classList.remove('ok'); m.textContent = friendly(e); }
}

// Images are resized so each one fits in a free Firestore document (1 MB limit).
async function shrink(file, kind) {
  const img = await createImageBitmap(file);
  let max = kind === 'logo' ? 400 : 1600, q = .82, out;
  do {
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    out = cv.toDataURL(kind === 'logo' ? 'image/png' : 'image/jpeg', q);
    max = Math.round(max * .8); q -= .05;
  } while (out.length > 700000);
  return out;
}

async function syncSheet() {
  const url = $('#gUrl', root).value.trim(), tab = $('#gTab', root).value.trim() || 'Masterlist';
  const id = url.match(/\/d\/([\w-]+)/)?.[1];
  if (!id) throw new Error('Paste the full Google Sheet link.');
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/spreadsheets.readonly');
  const res = await reauthenticateWithPopup(auth.currentUser, provider);
  const token = GoogleAuthProvider.credentialFromResult(res).accessToken;
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(`'${tab.replace(/'/g, "''")}'`)}`, { headers: { Authorization: 'Bearer ' + token } });
  const body = await r.json();
  if (!r.ok) throw new Error(body.error?.message || 'Could not read the sheet.');
  await setDoc(doc(db, 'config', 'sheet'), { url, tab, ...columns() });
  return save(body.values || []);
}

async function fromFile(file) {
  const wb = XLSX.read(await file.arrayBuffer());
  const tab = norm($('#gTab', root).value);
  const name = wb.SheetNames.find(n => norm(n) === tab) || wb.SheetNames[0];
  return save(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' }));
}

const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

const columns = () => ({ idCol: norm($('#gIdCol', root).value) || 'G', nameCol: norm($('#gNameCol', root).value) });
const colIndex = letters => {
  if (!/^[A-Z]{1,2}$/.test(letters)) throw new Error('Enter a column letter, for example G.');
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
};

async function save(rows) {
  const cfg = columns(), idCol = colIndex(cfg.idCol);
  // names: the chosen column, otherwise any header containing "NAME"
  let nameCols = cfg.nameCol ? cfg.nameCol.split(/[\s,+&]+/).filter(Boolean).map(colIndex) : [];
  if (!nameCols.length) {
    const head = rows.slice(0, 10).find(r => r.some(c => /NAME/.test(norm(c))));
    nameCols = (head || []).map((c, i) => /NAME/.test(norm(c)) && i !== idCol ? i : -1).filter(i => i >= 0);
  }
  const existing = new Map(people.map(p => [p.key, p]));
  const list = new Map();
  for (const row of rows) {
    const key = empKey(row[idCol]);
    if (!/\d/.test(key)) continue; // skips blanks and header cells
    list.set(key, { empId: key, name: nameCols.map(i => row[i]).filter(Boolean).join(', '), code: existing.get(key)?.code || newCode() });
  }
  const items = [...list];
  if (!items.length) throw new Error(`No ID numbers found in column ${cfg.idCol}.`);
  for (let i = 0; i < items.length; i += 400) {
    const b = writeBatch(db);
    items.slice(i, i + 400).forEach(([k, v]) => b.set(doc(db, 'masterlist', k), v));
    await b.commit();
  }
  const gone = people.filter(p => !list.has(p.key) && !p.manual); // keep IDs the admin added by hand
  if (gone.length && await ask(`<p>${gone.length} employee(s) are no longer in the masterlist:</p><p>${esc(gone.map(p => p.key).slice(0, 30).join(', '))}</p><p>Remove their portal access?</p>`, 'Remove access')) {
    for (const p of gone) await remove(p);
  }
  await loadPeople();
  return `${items.length} employees in the masterlist.`;
}

async function remove(p) {
  if (p.uid) await deleteDoc(doc(db, 'registrations', p.uid));
  await deleteDoc(doc(db, 'claims', p.key));
  await deleteDoc(doc(db, 'uploaders', p.key));
  await deleteDoc(doc(db, 'masterlist', p.key));
}

async function loadPeople() {
  const [m, c, u] = await Promise.all(['masterlist', 'claims', 'uploaders'].map(n => getDocs(collection(db, n))));
  const claims = new Map(c.docs.map(d => [d.id, d.data()])), up = new Map(u.docs.map(d => [d.id, d.data()]));
  people = m.docs.map(d => ({ key: d.id, ...d.data(), uid: claims.get(d.id)?.uid, uploader: up.has(d.id), openUntil: up.get(d.id)?.openUntil || 0 })).sort((a, b) => a.key.localeCompare(b.key));
  drawUploaders();
  drawPeople();
}

// openUntil = how long this uploader may register without a code
const openUploader = key => setDoc(doc(db, 'uploaders', key), { enabled: true, openUntil: Date.now() + 864e5 });

async function addUploader() {
  const key = empKey($('#upId', root).value);
  if (!key) return;
  const p = people.find(x => x.key === key);
  // Only the admin reaches this screen, and only the admin may write these records (see firestore.rules).
  if (!p && !await ask(`<p><b>${esc(key)}</b> is not in the masterlist.</p><p>As admin, add this ID and make it an uploader?</p>`, 'Add')) return;
  run('#uMsg', async () => {
    if (!p) await setDoc(doc(db, 'masterlist', key), { empId: key, name: '', code: newCode(), manual: true });
    await openUploader(key);
    $('#upId', root).value = '';
    await loadPeople();
    return p?.uid ? `${key} is now an uploader. They keep their current password.` : `${key} is now an uploader. Ask them to register within 24 hours.`;
  });
}

function drawUploaders() {
  const list = people.filter(p => p.uploader);
  $('#uploaders', root).innerHTML = list.length ? `<p><b>Current uploaders:</b></p>${list.map(p =>
    `<p>${esc(p.key)} ${esc(p.name)} ${p.uid ? `(registered) <button class="ghost small" data-reset="${esc(p.key)}">Reset password</button>` : Date.now() < p.openUntil ? `(waiting to register, until ${new Date(p.openUntil).toLocaleString()})` : '(registration time ended: add the ID again)'} <button class="ghost small" data-unup="${esc(p.key)}">Remove</button></p>`).join('')}` : '<p>No uploaders yet.</p>';
  bindReset($('#uploaders', root));
  $$('[data-unup]', root).forEach(b => b.onclick = () => run('#uMsg', async () => {
    const p = people.find(x => x.key === b.dataset.unup);
    if (p.manual) await remove(p); // added by hand, so remove their sign-in too
    else await deleteDoc(doc(db, 'uploaders', p.key));
    await loadPeople();
    return `${b.dataset.unup} can no longer upload.`;
  }));
}

function drawPeople() {
  const f = norm($('#filter', root).value);
  const list = people.filter(p => norm(p.key + ' ' + p.name).includes(f));
  $('#people', root).innerHTML = list.length ? `<table><tr><th>ID</th><th>Name</th><th>Code</th><th>Registered</th><th>Uploader</th></tr>${list.slice(0, 300).map(p =>
    `<tr><td>${esc(p.key)}</td><td>${esc(p.name)}</td><td><code>${esc(p.code)}</code></td>
     <td>${p.uid ? `Yes <button class="ghost small" data-reset="${esc(p.key)}">Reset</button>` : 'No'}</td>
     <td><input type="checkbox" data-up="${esc(p.key)}" ${p.uploader ? 'checked' : ''}></td></tr>`).join('')}</table>` : 'No employees yet.';
  $$('[data-up]', root).forEach(c => c.onchange = () => run('#mMsg', async () => {
    const ref = doc(db, 'uploaders', c.dataset.up);
    await (c.checked ? openUploader(c.dataset.up) : deleteDoc(ref));
    await loadPeople();
    return `${c.dataset.up} ${c.checked ? 'can now' : 'can no longer'} upload.`;
  }));
  bindReset($('#people', root));
}

function bindReset(box) {
  $$('[data-reset]', box).forEach(b => b.onclick = async () => {
    const p = people.find(x => x.key === b.dataset.reset);
    if (!await ask(`<p>Reset registration of <b>${esc(p.key)}</b>? Their password stops working and they register again.</p>`, 'Reset')) return;
    run('#mMsg', async () => {
      await setDoc(doc(db, 'masterlist', p.key), { empId: p.key, name: p.name, code: newCode(), ...(p.manual && { manual: true }) });
      await deleteDoc(doc(db, 'registrations', p.uid));
      await deleteDoc(doc(db, 'claims', p.key));
      if (p.uploader) await openUploader(p.key);
      await loadPeople();
      return p.uploader ? 'Reset done. Ask them to register again within 24 hours.' : 'Reset done. Give them the new code.';
    });
  });
}

function csv() {
  const q = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const text = '\ufeffID,Name,Registration code,Registered\n' + people.map(p => [p.key, p.name, p.code, p.uid ? 'Yes' : 'No'].map(q).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = 'registration-codes.csv';
  a.click();
}
