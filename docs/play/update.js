// "Check for updates": the web page refreshes its offline cache; the Windows and phone apps
// compare their own version with the site's and offer the download page.
export const VERSION = '0.9.26';
const SITE = 'https://abdulrahmanahmedelabed-prog.github.io/Qawsar/';
const RELEASES = 'https://github.com/abdulrahmanahmedelabed-prog/Qawsar/releases/latest';
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
export function isApp() { return !!(window.Capacitor?.isNativePlatform?.() || /Electron/.test(navigator.userAgent) || location.protocol === 'file:'); }
export async function checkUpdate(toast, ar) {
  toast(ar ? 'أتحقق من وجود تحديث…' : 'Checking for updates…');
  let v;
  try { v = (await (await fetch(SITE + 'version.json?t=' + Date.now(), { cache: 'no-store' })).json()).version; }
  catch { toast(ar ? 'لا يوجد اتصال بالإنترنت. حاول لاحقاً.' : 'No internet connection. Try later.'); return; }
  if (!newer(v, VERSION)) { toast(ar ? `لديك أحدث إصدار (${VERSION}).` : `You have the latest version (${VERSION}).`); return; }
  if (isApp()) {
    if (confirm(ar ? `يوجد إصدار جديد ${v} (لديك ${VERSION}). أفتح صفحة التنزيل؟` : `Version ${v} is out (you have ${VERSION}). Open the download page?`)) window.open(RELEASES, '_blank');
    return;
  }
  const reg = await navigator.serviceWorker?.getRegistration?.();
  try { await reg?.update(); } catch {}
  toast(ar ? `يُحمَّل الإصدار ${v}…` : `Loading version ${v}…`);
  setTimeout(() => location.reload(), 1200);
}
