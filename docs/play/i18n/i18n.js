// قوسر — الترجمة
// Arabic is the source language. When another language is chosen, every piece
// of Arabic text that reaches the page is translated through a dictionary:
// exact entries, and patterns where {} marks a variable part (numbers, names).
// A MutationObserver translates the page as the app updates it, so the game
// code keeps writing Arabic and needs no per-string changes.
//
// To add a language, copy en.js, translate the right-hand side, and register
// it in LANGS below.
import EN from './en.js';

const LANGS = { en: EN };
const AR = /[؀-ۿ]/;

function detect() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'ar' || LANGS[q]) { localStorage.setItem('qawsar.lang', q); return q; }
    const saved = localStorage.getItem('qawsar.lang');
    if (saved === 'ar' || LANGS[saved]) return saved;
  } catch { /* storage blocked */ }
  return ((typeof navigator !== 'undefined' && navigator.language) || 'ar').toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

export const LANG = detect();
export const isAr = LANG === 'ar';

export function setLang(l) {
  try { localStorage.setItem('qawsar.lang', l); } catch { /* storage blocked */ }
  const u = new URL(location.href); u.searchParams.set('lang', l); location.href = u.toString();
}

// ── compile the dictionary
const exact = new Map();
const patterns = [];
const esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
const norm = (s) => s.replace(/\s+/g, ' ').trim();
for (const [ar, tr] of (LANGS[LANG] || [])) {
  const key = norm(ar);
  if (!key.includes('{}')) { exact.set(key, tr); continue; }
  const parts = key.split('{}');
  patterns.push({ re: new RegExp('^' + parts.map(esc).join('(.+?)') + '$'), tr, weight: key.replace(/\{\}/g, '').length });
}
patterns.sort((a, b) => b.weight - a.weight); // more literal text = more specific

const cache = new Map();
export const missing = new Set();

function fill(tpl, vals) {
  let i = 0;
  return tpl.replace(/\{(\d*)\}/g, (_, n) => (n ? vals[Number(n) - 1] : vals[i++]) ?? '');
}

const PUNCT = /^([\s·:،.!؟?—()«»"'\-–⚠️]*)([\s\S]*?)([\s·:،.!؟?—()«»"'\-–]*)$/u;
const fixPunct = (s) => s.replace(/،/g, ',').replace(/؟/g, '?').replace(/«/g, '"').replace(/»/g, '"').replace(/؛/g, ';');

function core(c) {
  if (exact.has(c)) return exact.get(c);
  for (const p of patterns) {
    const m = c.match(p.re);
    if (m) return fill(p.tr, m.slice(1).map((x) => tr(x)));
  }
  // composite text: translate the pieces
  for (const sep of ['\n', ' · ', '، ', '. ', ': ']) {
    if (c.includes(sep)) {
      const parts = c.split(sep);
      const out = parts.map((x) => tr(x));
      if (out.some((x, i) => x !== parts[i])) return out.join(fixPunct(sep));
    }
  }
  return null;
}

/** Translate one string (Arabic in, current language out). */
export function tr(s) {
  if (isAr || s == null) return s;
  s = String(s);
  if (!AR.test(s)) return s;
  if (cache.has(s)) return cache.get(s);
  let out = core(norm(s));
  if (out == null) {
    // peel punctuation around the words and try again
    const m = norm(s).match(PUNCT);
    const inner = m && m[2] !== norm(s) ? core(m[2]) : null;
    out = inner != null ? fixPunct(m[1]) + inner + fixPunct(m[3]) : null;
  }
  if (out == null) { missing.add(norm(s)); out = s; }
  const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
  out = (lead ? ' ' : '') + out.trim() + (trail ? ' ' : '');
  cache.set(s, out);
  return out;
}

// ── translate the page as it changes
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
function translateNode(n) {
  // only write when the text really changes, or the observer would wake itself forever
  if (n.nodeType === 3) { if (AR.test(n.nodeValue)) { const t = tr(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; } return; }
  if (n.nodeType !== 1 || n.tagName === 'SCRIPT' || n.tagName === 'STYLE') return;
  for (const a of ATTRS) { const v = n.getAttribute(a); if (v && AR.test(v)) { const t = tr(v); if (t !== v) n.setAttribute(a, t); } }
  for (const c of n.childNodes) translateNode(c);
}

export function startDomTranslation(root = document.documentElement) {
  if (isAr) return;
  document.documentElement.lang = LANG;
  document.documentElement.dir = 'ltr';
  document.title = tr(document.title);
  translateNode(root);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') translateNode(m.target);
      else if (m.type === 'attributes') translateNode(m.target);
      else m.addedNodes.forEach(translateNode);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

// handy while translating: open the console and run qawsarMissing()
if (typeof window !== 'undefined') window.qawsarMissing = () => [...missing];
