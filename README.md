# قوسر — Qawsar

محاكي رماية بالقوس والسهم بالواقع المعزز، بفيزياء حقيقية، ويعمل دون إنترنت.
*A realistic, offline AR archery trainer: historical and modern bows, true ballistics, wind and weather, moving targets and hunting, with a coaching engine.*

## المحتوى

| المسار | الوصف |
|---|---|
| `docs/index.html` | صفحة الهبوط (عربي، تدعم الوضع الداكن) |
| `docs/play/` | ميدان الرماية التجريبي: three.js + WebXR، ويعمل دون إنترنت |
| `docs/play/physics.js` | محرك الفيزياء: بيانات الأقواس والسهام، وكثافة الهواء، و RK4، والريح |
| `docs/sw.js` | Service Worker للعمل دون إنترنت |
| `tests/` | اختبارات محرك الفيزياء |
| `design/SPEC.md` | مواصفات المنتج وخطة التطبيق الأصلي |

## التشغيل محلياً

```bash
npm test
```

```bash
npm run serve
```

ثم افتح `http://localhost:8080`. الواقع المعزز يحتاج HTTPS ومتصفح Chrome على جهاز Android يدعم ARCore.

## النشر (GitHub Pages)

من Settings ← Pages اختر: Deploy from a branch ← `main` ← المجلد `/docs`.
يصبح الموقع على `https://<user>.github.io/Qawsar/` والميدان على `/play/`.

## التحكم

- **باللمس أو الفأرة:** اضغط مطوّلاً للسحب، وحرّك للتصويب، وارفع للإطلاق. إذا رفعت قبل 15% من السحب تُلغى الرمية.
- **بلوحة المفاتيح:** الأسهم للتصويب، و Space مطوّلاً للسحب.
- **في الواقع المعزز:** المس الشاشة مطوّلاً، وصوّب بتحريك الجوال نفسه.
