import { OWNER_EMAILS } from './config.js';
import { auth, db, onAuthStateChanged, signOut, signInWithEmailAndPassword, createUserWithEmailAndPassword, deleteUser,
  GoogleAuthProvider, signInWithPopup, doc, getDoc, getDocs, collection, query, where, orderBy, limit, writeBatch } from './firebase.js';
import { empKey } from './parser.js';
import { payslipHTML, downloadPDF, niceDate } from './payslip.js';
import { $, $$, esc, friendly } from './ui.js';
import { renderUpload } from './upload.js';
import { renderAdmin } from './admin.js';
import { loadDesign, design, images } from './design.js';

const SHOWN = 5; // latest payslip + 4 previous
let mode = 'login', busy = false, me = { id: '', owner: false, uploader: false }, slips = [], current = null;

await loadDesign().catch(e => console.warn(e));

$$('[data-mode]').forEach(b => b.onclick = () => {
  mode = b.dataset.mode;
  $$('[data-mode]').forEach(x => x.classList.toggle('on', x === b));
  $$('.reg').forEach(x => x.hidden = mode !== 'register');
  $('#authBtn').textContent = mode === 'login' ? 'Sign in' : 'Register';
  $('#authMsg').textContent = '';
});

$('#authForm').onsubmit = async ev => {
  ev.preventDefault();
  const id = empKey($('#authId').value), pw = $('#authPw').value, msg = $('#authMsg');
  msg.textContent = '';
  $('#authBtn').disabled = busy = true;
  try {
    if (mode === 'register') await register(id, pw);
    else {
      const claim = await getDoc(doc(db, 'claims', id));
      if (!claim.exists()) throw new Error('This ID is not registered yet. Tap "Register" first.');
      await signInWithEmailAndPassword(auth, claim.data().email, pw);
    }
    busy = false;
    await enter(auth.currentUser);
  } catch (e) { msg.textContent = friendly(e); }
  $('#authBtn').disabled = busy = false;
};

async function register(id, pw) {
  const code = $('#authCode').value.trim().toUpperCase();
  if (pw !== $('#authPw2').value) throw new Error('Passwords do not match.');
  if (pw.length < 8) throw new Error('Password must be at least 8 characters.');
  if (!code) throw new Error('Enter your registration code.');
  if ((await getDoc(doc(db, 'claims', id))).exists()) throw new Error('This ID is already registered. Use "Sign in", or ask the office to reset it.');
  const rand = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  const { user } = await createUserWithEmailAndPassword(auth, `e.${rand}@payslip.example.com`, pw);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'registrations', user.uid), { empId: id, code });
    batch.set(doc(db, 'claims', id), { uid: user.uid, email: user.email });
    await batch.commit();
  } catch (e) {
    await deleteUser(user).catch(() => {});
    if (e.code === 'permission-denied') throw new Error('ID or registration code is not in the masterlist.');
    throw e;
  }
}

$('#adminSignIn').onclick = async () => {
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { $('#authMsg').textContent = friendly(e); }
};
$('#signOut').onclick = async () => { await signOut(auth); location.reload(); };

onAuthStateChanged(auth, user => { if (!busy) enter(user); });

async function enter(user) {
  $('#loading').hidden = true;
  $('#auth').hidden = !!user;
  $('#signOut').hidden = !user;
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
    }
    const tabs = [];
    if (me.id) tabs.push(['payslip', 'My Payslip']);
    if (me.owner || me.uploader) tabs.push(['upload', 'Upload Payroll']);
    if (me.owner) tabs.push(['admin', 'Backend']);
    $('#tabs').innerHTML = tabs.map(([k, l]) => `<button data-tab="${k}">${l}</button>`).join('');
    $$('#tabs button').forEach(b => b.onclick = () => show(b.dataset.tab));
    await show(tabs[0][0]);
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
$('#printBtn').onclick = () => window.print();
$('#pdfBtn').onclick = () => {
  try { downloadPDF(current, design, images.logo); }
  catch { window.print(); }
};
