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

const openOutside = 'Open this page in <b>Safari</b> (iPhone) or <b>Chrome</b> (Android) using the ⋮ or share menu.';
export const showImage = url => ask(`<p><b>Press and hold the picture to save it.</b></p><img src="${url}" alt="Payslip" style="width:100%;max-height:60vh;object-fit:contain"><p>If that does not work: ${openOutside}</p>`, 'Close', false);
export const explain = what => ask(`<p>${what} does not work inside this app’s browser.</p><p>${openOutside}</p>`, 'OK', false);
