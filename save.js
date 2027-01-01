// Saving and printing on computers, iPhone/iPad and Android.
import { $, ask } from './ui.js';

const ua = navigator.userAgent;
// Browsers inside chat and social apps block downloads and printing.
export const inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Viber|MicroMessenger|; wv\)/.test(ua);
const mobile = /Android|iPhone|iPad|iPod/.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));

export function dataToBlob(url) {
  const [head, data] = url.split(',');
  return new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: head.match(/:(.*?);/)[1] });
}

// Must be called directly from a button tap (no waiting first), or phones block it.
export async function saveFile(blob, name) {
  if (mobile) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e) { if (e.name === 'AbortError') return; } // closed the share menu
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

const isAndroid = /Android/.test(ua);
const address = () => location.host + location.pathname;
// Android: hands the page to the default browser. iPhone: asks for Safari (not every app allows it).
export function openOutsideApp() {
  if (isAndroid) location.href = `intent://${address()}#Intent;scheme=https;action=android.intent.action.VIEW;end`;
  else window.open('x-safari-https://' + address(), '_blank');
}

// Full-screen notice shown inside Messenger and similar apps.
export function browserNotice() {
  if (document.getElementById('openGate')) return;
  const d = document.createElement('dialog');
  d.id = 'openGate';
  d.innerHTML = `<h2>Open in your browser</h2>
    <p>Saving and printing your payslip does not work inside Messenger.</p>
    <p><button id="gateOpen" style="width:100%">Open in ${isAndroid ? 'browser' : 'Safari'}</button></p>
    <p><b>Nothing happened?</b> Tap <b>⋯</b> or <b>⋮</b> at the top, then <b>Open in ${isAndroid ? 'browser' : 'external browser'}</b>.</p>
    <p>Or copy this link and paste it in ${isAndroid ? 'Chrome' : 'Safari'}:<br><b style="word-break:break-all">https://${address()}</b></p>
    <div class="actions"><button id="gateCopy" class="ghost">Copy link</button><button id="gateStay" class="ghost">Continue here</button></div>`;
  document.body.append(d);
  d.querySelector('#gateOpen').onclick = openOutsideApp;
  d.querySelector('#gateCopy').onclick = async e => {
    try { await navigator.clipboard.writeText('https://' + address()); e.target.textContent = 'Copied'; }
    catch { e.target.textContent = 'Press and hold the link to copy'; }
  };
  d.querySelector('#gateStay').onclick = () => d.close();
  d.onclose = () => d.remove();
  d.showModal();
}

// As soon as the page opens in such an app: show the notice; on Android also try once by itself.
export function leaveInAppBrowser() {
  if (!inApp) return;
  browserNotice();
  if (!isAndroid) return;
  try { if (sessionStorage.getItem('triedOutside')) return; sessionStorage.setItem('triedOutside', '1'); } catch { return; }
  openOutsideApp();
}

export const showImage = url => ask(`<p><b>Press and hold the picture to save it.</b></p><img src="${url}" alt="Payslip" style="width:100%;max-height:60vh;object-fit:contain"><p>If that does not work, open this page in ${isAndroid ? 'Chrome' : 'Safari'}.</p>`, 'Close', false);
