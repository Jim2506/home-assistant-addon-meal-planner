// Escaping, the html template tag, and German formatting helpers.
import { icon } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Markup that is already safe. html`` returns it, and html`` does not escape it again.
class Safe {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const raw = (s) => new Safe(s);
const encode = (v) => (v == null || v === false ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(encode).join('') : esc(v));

// Template tag: every interpolated value is escaped unless it is itself html`` (or raw()).
// Arrays are joined, null/undefined/false render as nothing.
export const html = (strings, ...values) => raw(strings.reduce((out, s, i) => out + encode(values[i - 1]) + s));

// Dates
export const iso = (d) => d.toLocaleDateString('sv-SE'); // YYYY-MM-DD in local time
export const monday = (d) => {
  d = new Date(d);
  d.setHours(12); // noon: immune to DST shifts
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const dayShort = (isoDay) => new Date(isoDay + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });

// Amounts: 1500 g -> "1,5 kg", null -> "n.B." (nach Belieben)
export const fmt = (a, u) => {
  if (a == null) return 'n.B.';
  if ((u === 'g' || u === 'ml') && a >= 1000) {
    a /= 1000;
    u = u === 'g' ? 'kg' : 'l';
  }
  return (Math.round(a * 10) / 10).toString().replace('.', ',') + (u ? ' ' + u : '');
};
export const num = (a) => (a == null ? '' : String(a).replace('.', ','));
// "1,5" / "1.5" / "1/2" -> number; '' -> null; anything else -> NaN
export const parseAmount = (v) => {
  v = v.trim().replace(',', '.');
  if (!v) return null;
  const f = v.match(/^(\d+)\s*\/\s*(\d+)$/);
  return f ? f[1] / f[2] : Number(v);
};

export const recipeCount = (n) => `${n} ${n === 1 ? 'Rezept' : 'Rezepte'}`;
export const thumb = (t) => (t ? html`<img src="${t}" loading="lazy">` : html`<div class="ph">${icon('food')}</div>`);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
