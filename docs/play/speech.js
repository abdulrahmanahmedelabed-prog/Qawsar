// قوسر — الكلام المنطوق (بلا إنترنت، عبر محرّك الجهاز)
import { tr, isAr } from './i18n/i18n.js';

/** Speak a short Arabic phrase (translated when the app is in another language). */
export function say(text, { lang, rate = 1.05, keepArabic = false } = {}) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const ar = keepArabic || isAr;
    const u = new SpeechSynthesisUtterance(keepArabic ? text : tr(text));
    u.lang = lang || (ar ? 'ar-SA' : 'en-US'); u.rate = rate;
    const v = synth.getVoices().find((x) => x.lang?.startsWith(ar ? 'ar' : 'en'));
    if (v) u.voice = v;
    synth.speak(u);
  } catch { /* no speech on this device */ }
}

/** True when the device has an Arabic voice installed. */
export const hasArabicVoice = () => {
  try { return speechSynthesis.getVoices().some((x) => x.lang?.startsWith('ar')); } catch { return false; }
};
