# قوسر — Qawsar

التواصل: abdulrahman.ahmed.elabed@gmail.com · [GitHub Issues](https://github.com/abdulrahmanahmedelabed-prog/Qawsar/issues)

محاكي رماية بالقوس والسهم بالواقع المعزز، بفيزياء حقيقية، ويعمل دون إنترنت.
*A realistic, offline AR archery trainer: historical and modern bows, true ballistics, wind and weather, moving targets and hunting, with a coaching engine.*

## التحميل

| المنصة | الرابط |
|---|---|
| Android (APK) | [Qawsar-android.apk](https://github.com/abdulrahmanahmedelabed-prog/Qawsar/releases/latest/download/Qawsar-android.apk) |
| Android, light (APK) | [Qawsar-android-light.apk](https://github.com/abdulrahmanahmedelabed-prog/Qawsar/releases/latest/download/Qawsar-android-light.apk) |
| Windows (EXE، بلا تثبيت) | [Qawsar-windows.exe](https://github.com/abdulrahmanahmedelabed-prog/Qawsar/releases/latest/download/Qawsar-windows.exe) |
| المتصفح + الواقع المعزز | [abdulrahmanahmedelabed-prog.github.io/Qawsar/play](https://abdulrahmanahmedelabed-prog.github.io/Qawsar/play/) |
| الإعلان | [https://www.youtube.com/watch?v=-nvO_7G4pmk](https://www.youtube.com/watch?v=-nvO_7G4pmk) · [English](https://www.youtube.com/watch?v=tLWinWzDdtk) |
| قناة يوتيوب | [https://www.youtube.com/@QawsarArchery](https://www.youtube.com/@QawsarArchery) |
| دليل الإعدادات والإمكانات | [عربي](https://abdulrahmanahmedelabed-prog.github.io/Qawsar/guide/) · [English](https://abdulrahmanahmedelabed-prog.github.io/Qawsar/en/guide/) |

## المحتوى

| المسار | الوصف |
|---|---|
| `docs/index.html` | صفحة الهبوط (عربي، تدعم الوضع الداكن) |
| `docs/play/` | ميدان الرماية التجريبي: three.js + WebXR، ويعمل دون إنترنت |
| `docs/play/physics.js` | محرك الفيزياء: بيانات الأقواس والسهام، وكثافة الهواء، و RK4، والريح |
| `docs/play/animals.js` | نماذج الغزال والأرنب والحبارى والطائر، ومناطق الإصابة |
| `docs/play/audio.js` | أصوات مولَّدة بالكامل (Web Audio) |
| `docs/play/lessons.js` | خطة التدريب: التأسيس والاحتراف والأساطير (36 درساً) |
| `docs/play/profile.js` | اللاعبون والرتب ونقاط الخبرة وفتح الأقواس |
| `docs/play/arenas.js` | الميادين الخاصة (أوقميداني، رواق المعبد، الخيل، القلع) والعوائق |
| `docs/play/challenge.js` | رمز التحدّي والتحقق منه بإعادة المحاكاة |
| `docs/play/certificate.js` | شهادة الإتمام |
| `docs/play/ar.js` | الواقع المعزز: WebXR، ووضع الكاميرا والحساسات |
| `docs/play/arworld.js` | ربط المشهد بالعالم الحقيقي: وضع الهدف على الأرض، والعمق للاصطدام والحجب، والظلال |
| `docs/play/archer.js` | الرامي في المنظور الثالث: ملثّم، وضعية رماية حقيقية بذراعين تتحركان مع السحب |
| `docs/play/trainer.js` | مدرّب القوس الحقيقي: تحليل الجيروسكوب والتسارع (الثبات، الإطلاق، توقّع الإطلاق، قفزة القوس) |
| `docs/play/sensors.js` | فحص حساسات الجهاز وبدائل الجوالات التي بلا جيروسكوب |
| `docs/play/effects.js` | مؤثرات الإصابة: غبار وقش وشظايا وريش، واهتزاز السهم، وارتجاج الهدف |
| `docs/sw.js` | Service Worker للعمل دون إنترنت |
| `mobile/` | تطبيق Android عبر Capacitor |
| `desktop/` | تطبيق Windows عبر Electron |
| `.github/workflows/release.yml` | يبني APK و EXE وينشرهما تلقائياً |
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

## بناء التطبيقات

يبني GitHub Actions الملفين تلقائياً وينشرهما في صفحة Releases عند دفع وسم إصدار:

```bash
git tag v0.3.0
```

```bash
git push origin v0.3.0
```

البناء محلياً، إن أردت:

- **Windows/Linux:** في مجلد `desktop` نفّذ `npm install`، ثم `npm start` للتشغيل، أو `npm run dist:win` للبناء.
- **Android:** يحتاج JDK 17 و Android SDK. في مجلد `mobile` نفّذ `npm install` ثم `npm run android`، ثم داخل `mobile/android` نفّذ `./gradlew assembleDebug`.

## المساهمة

الكود مفتوح المصدر برخصة [AGPL-3.0](LICENSE)، والمحتوى (نصوص الدروس والرسوم) برخصة [CC BY-NC-SA 4.0](LICENSE-CONTENT) غير التجارية، والاسم والشعار علامة محفوظة ([TRADEMARK.md](TRADEMARK.md)). التفاصيل في [COPYRIGHT.md](COPYRIGHT.md). الإصدارات حتى 0.5.2 كانت برخصة MIT. كل مساهمة مرحّب بها: تقارير الأخطاء، ومعايرة أرقام الأقواس بقياسات حقيقية، والنماذج والأصوات، والترجمة. افتح Issue أو Pull Request.

مكتبة three.js مضمّنة في `docs/play/vendor` برخصتها (MIT).
ومكتبة MediaPipe Tasks Vision ونموذج Pose Landmarker (Google) مضمّنان في `docs/play/pose` برخصتهما (Apache-2.0)، لتحليل وضعية الرامي دون إنترنت.
