import { db, doc, getDoc } from './firebase.js';
import { $ } from './ui.js';

export const FONTS = ['System', 'Inter', 'Poppins', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Nunito', 'Merriweather', 'Playfair Display'];
export const DEFAULTS = {
  siteTitle: 'Employee Payslip Portal', subtitle: 'View, save and print your payslip', companyName: 'Your Company Name',
  searchTitle: 'Find your payslip', idLabel: 'ID number', dateLabel: 'Payroll date', buttonText: 'View payslip',
  footer: 'Confidential. For the named employee only.', payslipNote: '',
  primary: '#1d4ed8', text: '#0f172a', bg: '#eef2f7', card: '#ffffff', cardOpacity: 96, overlay: 0, radius: 14,
  font: 'System', headFont: 'System', size: 16,
  sWidth: 460, sBg: '#ffffff', sBorder: '#cbd5e1', sRadius: 14, customCss: ''
};
export const design = { ...DEFAULTS };
export const images = { logo: '', header: '', bg: '' };

export async function loadDesign() {
  apply();
  const [d, ...imgs] = await Promise.all(['design', 'logo', 'header', 'bg'].map(k => getDoc(doc(db, 'public', k))));
  Object.assign(design, d.data() || {});
  Object.keys(images).forEach((k, i) => images[k] = imgs[i].data()?.data || '');
  apply();
}

export function apply() {
  const s = document.documentElement.style, d = design;
  const stack = f => f === 'System' ? 'system-ui, sans-serif' : `"${f}", system-ui, sans-serif`;
  const wanted = [...new Set([d.font, d.headFont])].filter(f => f !== 'System' && FONTS.includes(f));
  let link = document.getElementById('gfont');
  if (!link) { link = document.createElement('link'); link.id = 'gfont'; link.rel = 'stylesheet'; document.head.append(link); }
  if (wanted.length) link.href = 'https://fonts.googleapis.com/css2?' + wanted.map(f => `family=${f.replace(/ /g, '+')}:wght@400;600;700`).join('&') + '&display=swap';
  const rgb = d.card.match(/\w\w/g).map(h => parseInt(h, 16)).join(',');
  const vars = { primary: d.primary, text: d.text, bg: d.bg, card: rgb, cardA: d.cardOpacity / 100, overlay: d.overlay / 100,
    radius: d.radius + 'px', font: stack(d.font), headFont: stack(d.headFont), size: d.size + 'px',
    sWidth: d.sWidth + 'px', sBg: d.sBg, sBorder: d.sBorder, sRadius: d.sRadius + 'px' };
  for (const [k, v] of Object.entries(vars)) s.setProperty('--' + k, v);
  for (const k of ['siteTitle', 'subtitle', 'searchTitle', 'idLabel', 'dateLabel', 'footer']) $('#' + k).textContent = d[k];
  $('#searchBtn').textContent = d.buttonText;
  document.title = d.siteTitle;
  $('#customCss').textContent = d.customCss;
  $('#logo').hidden = !images.logo; if (images.logo) $('#logo').src = images.logo;
  $('#headerImg').hidden = !images.header; if (images.header) $('#headerImg').src = images.header;
  $('#bg').style.backgroundImage = images.bg ? `url("${images.bg}")` : '';
}
