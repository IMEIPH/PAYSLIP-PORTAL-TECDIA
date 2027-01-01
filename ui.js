import { esc } from './payslip.js';
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export { esc };
export function ask(html, yes = 'OK', cancel = true) {
  const d = $('#dlg');
  $('#dlgBody').innerHTML = html;
  $('#dlgYes').textContent = yes;
  $('#dlgNo').hidden = !cancel;
  d.returnValue = '';
  d.showModal();
  return new Promise(res => {
    $('#dlgYes').onclick = () => d.close('yes');
    $('#dlgNo').onclick = () => d.close('no');
    d.onclose = () => res(d.returnValue === 'yes');
  });
}
export const friendly = e => ({
  'auth/invalid-credential': 'Wrong ID number or password.',
  'auth/wrong-password': 'Wrong ID number or password.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes.',
  'auth/weak-password': 'Password must be at least 8 characters.',
  'auth/network-request-failed': 'No internet connection.',
  'failed-precondition': 'The database is not fully set up yet (payslip index). Please tell the payroll office.',
  'permission-denied': 'Not allowed. Check your access with the payroll office.',
  'resource-exhausted': 'The free daily limit has been reached. Please try again tomorrow.'
}[e.code] || e.message);
