import { OWNER_EMAILS } from './config.js';
import { auth, db, onAuthStateChanged, signOut, signInWithEmailAndPassword, createUserWithEmailAndPassword, deleteUser,
  GoogleAuthProvider, signInWithPopup, updatePassword, doc, getDoc, getDocs, collection, query, where, orderBy, limit, writeBatch } from './firebase.js';
import { empKey } from './parser.js';
import { payslipHTML, makePDF, payslipCanvas, niceDate } from './payslip.js';
import { saveFile, dataToBlob, showImage, browserNotice, leaveInAppBrowser, openOutsideApp, inApp } from './save.js';
import { $, $$, esc, ask, friendly } from './ui.js';
import { renderUpload } from './upload.js';
import { renderAdmin } from './admin.js';
import { loadDesign, design, images } from './design.js';

const SHOWN = 5; // latest payslip + 4 previous
let mode = 'login', busy = false, me = { id: '', owner: false, uploader: false }, slips = [], current = null;

leaveInAppBrowser();
await loadDesign().catch(e => console.warn(e));

$$('[data-mode]').forEach(b => b.onclick = () => {
  mode = b.dataset.mode;
  $$('[data-mode]').forEach(x => x.classList.toggle('on', x === b));
  $$('.reg').forEach(x => x.hidden = mode !== 'register');
  $('#authBtn').textContent = mode === 'login' ? 'Sign in' : 'Register';
  $('#uploadBtn').hidden = mode !== 'login';
  $('#authMsg').textContent = '';
});

$('#authForm').onsubmit = async ev => {
  ev.preventDefault();
  const wantUpload = mode === 'login' && ev.submitter?.value === 'upload';
  const id = empKey($('#authId').value), pw = $('#authPw').value, msg = $('#authMsg');
  msg.textContent = '';
  $('#authBtn').disabled = $('#uploadBtn').disabled = busy = true;
  try {
    if (mode === 'register') await register(id, pw);
    else {
      const claim = await getDoc(doc(db, 'claims', id));
      if (!claim.exists()) throw new Error('This ID is not registered yet. Tap "Register" first.');
      await signInWithEmailAndPassword(auth, claim.data().email, pw);
    }
    busy = false;
    await enter(auth.currentUser, wantUpload);
  } catch (e) { msg.textContent = friendly(e); }
  $('#authBtn').disabled = $('#uploadBtn').disabled = busy = false;
};

async function register(id, pw) {
  if (pw !== $('#authPw2').value) throw new Error('Passwords do not match.');
  if (pw.length < 8) throw new Error('Password must be at least 8 characters.');
  if ((await getDoc(doc(db, 'claims', id))).exists()) throw new Error('This ID is already registered. Use "Sign in", or ask the office to reset it.');
  const rand = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  const { user } = await createUserWithEmailAndPassword(auth, `e.${rand}@payslip.example.com`, pw);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'registrations', user.uid), { empId: id });
    batch.set(doc(db, 'claims', id), { uid: user.uid, email: user.email });
    await batch.commit();
  } catch (e) {
    await deleteUser(user).catch(() => {});
    if (e.code === 'permission-denied') throw new Error('This ID number is not in the masterlist. Check it, or ask the payroll office. Uploaders: ask the admin to add your ID again.');
    throw e;
  }
}

$('#adminSignIn').onclick = async () => {
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { $('#authMsg').textContent = friendly(e); }
};
$('#signOut').onclick = async () => { await signOut(auth); location.reload(); };

onAuthStateChanged(auth, user => { if (!busy) enter(user); });

async function enter(user, wantUpload) {
  $('#loading').hidden = true;
  $('#auth').hidden = !!user;
  $('#signOut').hidden = !user;
  $('#pwBtn').hidden = true;
  $('#tabs').hidden = !user;
  $$('.view').forEach(v => v.hidden = true);
  if (!user) return;
  try {
    const email = (user.email || '').toLowerCase();
    me = { id: '', owner: user.emailVerified && OWNER_EMAILS.includes(email), uploader: false, by: email };
    if (!me.owner) {
      const reg = await getDoc(doc(db, 'registrations', user.uid));
      if (!reg.exists()) throw new Error('This account has no payslip access. Register with your ID, or ask the office.');
      me.id = me.by = reg.data().empId;
      me.uploader = (await getDoc(doc(db, 'uploaders', me.id))).exists();
      $('#pwBtn').hidden = false;
    }
    if (wantUpload && !me.uploader && !me.owner) throw new Error('This ID is not authorized to upload payroll.');
    const tabs = [];
    if (me.id) tabs.push(['payslip', 'My Payslip']);
    if (me.owner || me.uploader) tabs.push(['upload', 'Upload Payroll']);
    if (me.owner) tabs.push(['admin', 'Backend']);
    $('#tabs').innerHTML = tabs.map(([k, l]) => `<button data-tab="${k}">${l}</button>`).join('');
    $$('#tabs button').forEach(b => b.onclick = () => show(b.dataset.tab));
    await show(wantUpload ? 'upload' : tabs[0][0]);
  } catch (e) {
    await signOut(auth);
    $('#auth').hidden = false;
    $('#authMsg').textContent = friendly(e);
  }
}

async function show(tab) {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.view').forEach(v => v.hidden = v.id !== 'view-' + tab);
  try {
    if (tab === 'payslip') await loadSlips();
    if (tab === 'upload') await renderUpload($('#view-upload'), me);
    if (tab === 'admin') await renderAdmin($('#view-admin'));
  } catch (e) { $('#view-' + tab).insertAdjacentHTML('afterbegin', `<p class="card msg">${esc(friendly(e))}</p>`); }
}

async function loadSlips() {
  $('#sId').value = me.id;
  const snap = await getDocs(query(collection(db, 'payslips'), where('empId', '==', me.id), orderBy('payDate', 'desc'), limit(SHOWN)));
  slips = snap.docs.map(d => d.data()).sort((a, b) => b.payDate.localeCompare(a.payDate));
  $('#sDate').innerHTML = slips.map(s => `<option value="${esc(s.payDate)}">${niceDate(s.payDate)}</option>`).join('');
  $('#searchMsg').textContent = slips.length ? '' : 'No payslip has been uploaded for you yet.';
  $('#searchBtn').disabled = !slips.length;
}

$('#search').onsubmit = ev => {
  ev.preventDefault();
  current = empKey($('#sId').value) === me.id ? slips.find(s => s.payDate === $('#sDate').value) : null;
  $('#searchMsg').textContent = current ? '' : 'You can only view the payslip for your own ID number.';
  $('#actions').hidden = !current;
  $('#slip').innerHTML = current ? payslipHTML(current, design, images.logo) : '';
};
const logoImg = () => { const i = $('#slip .payslip header img'); return i?.complete && i.naturalWidth ? i : null; };
const fileName = ext => `Payslip_${current.empId}_${current.payDate}.${ext}`;
const picture = () => payslipCanvas(current, design, logoImg()).toDataURL('image/png');
const failed = e => ask(`<p>Could not save the payslip: ${esc(e.message)}</p>`, 'OK', false);

$('#imgBtn').onclick = () => {
  try {
    const url = picture();
    if (inApp) showImage(url); else saveFile(dataToBlob(url), fileName('png'));
  } catch (e) { failed(e); }
};
$('#pdfBtn').onclick = () => {
  try {
    if (inApp) { browserNotice(); return openOutsideApp(); }
    saveFile(makePDF(current, design, images.logo), fileName('pdf'));
  } catch (e) { failed(e); }
};
$('#printBtn').onclick = () => { if (inApp) { browserNotice(); openOutsideApp(); } else window.print(); };

$('#pwBtn').onclick = async () => {
  if (!await ask('<h2>Change password</h2><label>New password (8 or more characters)<input id="newPw" type="password" autocomplete="new-password"></label><label>Type it again<input id="newPw2" type="password" autocomplete="new-password"></label>', 'Change')) return;
  const a = $('#newPw').value, b = $('#newPw2').value;
  try {
    if (a.length < 8) throw new Error('Password must be at least 8 characters.');
    if (a !== b) throw new Error('Passwords do not match.');
    await updatePassword(auth.currentUser, a);
    await ask('<p>Password changed.</p>', 'OK', false);
  } catch (e) {
    await ask(`<p>${esc(e.code === 'auth/requires-recent-login' ? 'Please sign out, sign in again, then change your password.' : friendly(e))}</p>`, 'OK', false);
  }
};
