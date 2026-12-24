// قوسر — تحليل وضعية الرامي بالكاميرا
// The camera watches the archer from the front (the archer's chest towards the phone, the arrow
// pointing left or right). MediaPipe Pose (Apache-2.0, bundled in ./pose so it works offline)
// finds 33 body points; at full draw we check the form a coach checks:
//   bow arm straight, draw elbow in line with the arrow, shoulders level and down, anchor at the
//   face, head upright, body upright, feet about shoulder-width apart.
// Nothing leaves the device: no video is recorded or sent.
import { tr } from './i18n/i18n.js';

const $ = (id) => document.getElementById(id);
const POSE_CACHE = 'qawsar-pose-v1';
// Where the two big model files are. The light Android build leaves them out and points this at the
// website (mobile/light-web.cjs); they are then fetched once, on first use, and kept on the phone.
const MODEL_BASE = new URL('./pose/', import.meta.url).href;
const MODEL_REMOTE = !MODEL_BASE.startsWith(new URL('./', import.meta.url).href);

// landmark indices
const NOSE = 0, LEAR = 7, REAR = 8, LSH = 11, RSH = 12, LEL = 13, REL = 14, LWR = 15, RWR = 16, LHIP = 23, RHIP = 24, LANK = 27, RANK = 28;
const BONES = [[LSH, RSH], [LSH, LEL], [LEL, LWR], [RSH, REL], [REL, RWR], [LSH, LHIP], [RSH, RHIP], [LHIP, RHIP], [LHIP, 25], [25, LANK], [RHIP, 26], [26, RANK]];

const deg = (r) => r * 180 / Math.PI;
function angleAt(a, b, c) { // angle ABC in degrees
  const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
  const d = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) || 1;
  return deg(Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / d))));
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const tiltOf = (a, b) => { let t = Math.abs(deg(Math.atan2(b.y - a.y, b.x - a.x))); if (t > 90) t = 180 - t; return t; };

/** Analyse one pose (points in pixels, y down). Returns null if this is not a full draw. */
export function analyse(p) {
  const sw = dist(p[LSH], p[RSH]);
  if (!(sw > 10)) return null;
  // the bow hand is the wrist farther from the face; the draw hand is near the face
  const dl = dist(p[LWR], p[NOSE]), dr = dist(p[RWR], p[NOSE]);
  const bowLeft = dl > dr;
  const [bS, bE, bW] = bowLeft ? [p[LSH], p[LEL], p[LWR]] : [p[RSH], p[REL], p[RWR]];
  const [dS, dE, dW] = bowLeft ? [p[RSH], p[REL], p[RWR]] : [p[LSH], p[LEL], p[LWR]];
  // full draw: bow arm reaches out sideways and the draw hand is back near the face
  const reach = Math.abs(bW.x - bS.x) / sw;
  const anchor = dist(dW, p[NOSE]) / sw;
  if (reach < 1.1 || anchor > 1.2) return null;

  const checks = [];
  const add = (key, ok, warn, value, good, fix) => checks.push({ key, ok, warn, value, good, fix });
  const elbow = angleAt(bS, bE, bW);
  add('bowArm', elbow >= 160, elbow >= 150, `${elbow.toFixed(0)}°`,
    'ذراع القوس ممدودة', elbow < 160 ? 'مدّ ذراع القوس أكثر، مع ليونة خفيفة في المرفق دون قفله' : '');
  // the draw elbow should sit on the line of the arrow (bow hand → draw hand), not drop below it
  const ax = bW.x - dW.x, ay = bW.y - dW.y, al = Math.hypot(ax, ay) || 1;
  const off = ((dE.x - dW.x) * ay - (dE.y - dW.y) * ax) / al; // signed distance from the arrow line
  const below = (dE.y > dW.y ? 1 : -1) * Math.abs(off) / sw;
  add('drawElbow', below < 0.18, below < 0.3, `${(below * 100).toFixed(0)}%`,
    'مرفق السحب على امتداد السهم', 'ارفع مرفق يد السحب حتى يكون على امتداد السهم، واسحب بعضلات الظهر');
  const sh = tiltOf(p[LSH], p[RSH]);
  add('shoulders', sh <= 6, sh <= 10, `${sh.toFixed(0)}°`,
    'الكتفان مستويان', 'سوِّ الكتفين وأنزل كتف القوس، فلا ترفعه نحو أذنك');
  // the shoulder on the bow side must not ride up towards the ear
  const shrug = (dS.y - bS.y) / sw; // positive when the bow shoulder is higher
  add('bowShoulder', shrug < 0.12, shrug < 0.2, `${(shrug * 100).toFixed(0)}%`,
    'كتف القوس منخفض', 'أنزل كتف القوس؛ ارتفاعه يقصّر السحب ويُضعف الثبات');
  add('anchor', anchor <= 0.65, anchor <= 0.85, `${(anchor * 100).toFixed(0)}%`,
    'نقطة الارتكاز عند الوجه', 'اسحب حتى تلمس يدك الذقن أو زاوية الفم في الموضع نفسه كل مرة');
  const ears = (p[LEAR].v > 0.5 && p[REAR].v > 0.5) ? tiltOf(p[LEAR], p[REAR]) : 0;
  add('head', ears <= 10, ears <= 16, `${ears.toFixed(0)}°`,
    'الرأس مستقيم', 'أبقِ رأسك مستقيماً وأدره نحو الهدف، ولا تُمِله نحو الوتر');
  const ms = { x: (p[LSH].x + p[RSH].x) / 2, y: (p[LSH].y + p[RSH].y) / 2 }, mh = { x: (p[LHIP].x + p[RHIP].x) / 2, y: (p[LHIP].y + p[RHIP].y) / 2 };
  const lean = Math.abs(deg(Math.atan2(ms.x - mh.x, mh.y - ms.y)));
  add('torso', lean <= 7, lean <= 12, `${lean.toFixed(0)}°`,
    'الجذع قائم', 'قف منتصباً ولا تمِل بجسمك إلى الخلف أو نحو الهدف');
  if (p[LANK].v > 0.5 && p[RANK].v > 0.5) {
    const st = Math.abs(p[LANK].x - p[RANK].x) / sw;
    add('stance', st >= 0.8 && st <= 1.6, st >= 0.6 && st <= 1.9, `${(st * 100).toFixed(0)}%`,
      'القدمان بعرض الكتفين', st < 0.8 ? 'باعد قدميك إلى عرض كتفيك لثبات أكبر' : 'قرّب قدميك قليلاً إلى عرض الكتفين');
  }
  const score = Math.round(100 * checks.reduce((s, c) => s + (c.ok ? 1 : c.warn ? 0.5 : 0), 0) / checks.length);
  return { checks, score, bowLeft, pts: { bS, bE, bW, dS, dE, dW } };
}

// ───────────────────────────── loading the model (cached for offline use) ─────────────────────────────
let landmarker = null;
async function cachedURL(url) { // keep the 20 MB model across app updates, outside the service-worker cache
  try {
    const c = await caches.open(POSE_CACHE);
    let r = await c.match(url);
    if (!r) { r = await fetch(url); if (!r.ok) throw new Error(r.status); await c.put(url, r.clone()); }
    return URL.createObjectURL(await r.blob());
  } catch { return url; }
}
async function loadModel(status) {
  if (landmarker) return landmarker;
  status(tr('نحمّل نموذج تحليل الجسم (مرة واحدة، نحو 20 م.ب)…'));
  const { FilesetResolver, PoseLandmarker } = await import('./pose/vision_bundle.mjs');
  const base = new URL('./pose/', import.meta.url).href;
  const fs = { wasmLoaderPath: await cachedURL(base + 'wasm/vision_wasm_internal.js'), wasmBinaryPath: await cachedURL(MODEL_BASE + 'wasm/vision_wasm_internal.wasm') };
  const model = await cachedURL(MODEL_BASE + 'pose_landmarker_lite.task');
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', numPoses: 1 });
  try { landmarker = await PoseLandmarker.createFromOptions(fs, opts('GPU')); }
  catch { landmarker = await PoseLandmarker.createFromOptions(fs, opts('CPU')); }
  return landmarker;
}

// ───────────────────────────── the panel ─────────────────────────────
export function initPostureUI({ say, showToast } = {}) {
  const panel = $('posture'), video = $('poseVideo'), cv = $('poseCanvas'), ctx = cv.getContext('2d');
  const status = (t) => { $('poseStatus').textContent = t; };
  if (MODEL_REMOTE) status(tr('النسخة الخفيفة: أول تحليل يحتاج الإنترنت لتنزيل النموذج (نحو 20 م.ب)، ثم يعمل دونه. لا يُسجَّل الفيديو ولا يُرسل.'));
  let stream = null, running = false, facing = 'environment', lastTs = 0, best = null, holdSince = 0, spoken = false;

  const stop = () => {
    running = false;
    stream?.getTracks().forEach((t) => t.stop()); stream = null;
    video.srcObject = null; $('poseStart').textContent = tr('ابدأ التحليل');
  };
  async function start() {
    if (running) { stop(); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
    } catch { status(tr('لا يمكن فتح الكاميرا. اسمح للتطبيق باستخدامها ثم حاول مجدداً.')); return; }
    video.srcObject = stream; await video.play().catch(() => {});
    try { await loadModel(status); } catch (e) { status(tr(MODEL_REMOTE ? 'تعذّر تنزيل نموذج تحليل الجسم. اتصل بالإنترنت لهذه المرة الأولى فقط، ثم حاول مجدداً.' : 'تعذّر تحميل نموذج تحليل الجسم.')); stop(); return; }
    running = true; best = null; spoken = false; $('poseStart').textContent = tr('أوقف');
    status(tr('قف بحيث يرى الجوال جسمك كله من الأمام، ثم اسحب القوس وثبت.'));
    requestAnimationFrame(tick);
  }
  function tick(now) {
    if (!running) return;
    if (video.readyState >= 2 && now - lastTs > 60) {
      lastTs = now;
      const W = video.videoWidth, H = video.videoHeight;
      if (cv.width !== W) { cv.width = W; cv.height = H; }
      ctx.drawImage(video, 0, 0, W, H);
      let res = null;
      try { res = landmarker.detectForVideo(video, now); } catch { /* a dropped frame */ }
      const lm = res?.landmarks?.[0];
      if (lm) {
        const p = lm.map((q) => ({ x: q.x * W, y: q.y * H, v: q.visibility ?? 1 }));
        drawSkeleton(p);
        const a = analyse(p);
        if (a) {
          drawArms(a.pts);
          show(a);
          if (!holdSince) holdSince = now;
          if (now - holdSince > 1000 && (!best || a.score >= best.score)) best = a; // a steady full draw
          if (now - holdSince > 1500 && !spoken) { spoken = true; summary(a); }
        } else {
          if (holdSince && best) status(tr('أرخيت أو أطلقت. اسحب مجدداً للقطة جديدة.'));
          holdSince = 0; spoken = false;
          if (!best) status(tr('لم أرَ سحباً كاملاً بعد: ذراع القوس ممدودة جانباً، ويد السحب عند الوجه.'));
        }
      } else { status(tr('لا أرى جسمك كاملاً. ابتعد عن الجوال نحو 3 أمتار.')); holdSince = 0; }
    }
    requestAnimationFrame(tick);
  }
  function drawSkeleton(p) {
    ctx.lineWidth = Math.max(2, cv.width / 300); ctx.strokeStyle = 'rgba(255,255,255,.75)';
    for (const [a, b] of BONES) { if (p[a].v < 0.4 || p[b].v < 0.4) continue; ctx.beginPath(); ctx.moveTo(p[a].x, p[a].y); ctx.lineTo(p[b].x, p[b].y); ctx.stroke(); }
  }
  function drawArms({ bS, bE, bW, dS, dE, dW }) {
    ctx.lineWidth = Math.max(3, cv.width / 180);
    ctx.strokeStyle = '#f2b544'; ctx.beginPath(); ctx.moveTo(bS.x, bS.y); ctx.lineTo(bE.x, bE.y); ctx.lineTo(bW.x, bW.y); ctx.stroke();
    ctx.strokeStyle = '#4fc3f7'; ctx.beginPath(); ctx.moveTo(dS.x, dS.y); ctx.lineTo(dE.x, dE.y); ctx.lineTo(dW.x, dW.y); ctx.stroke();
    ctx.setLineDash([8, 6]); ctx.strokeStyle = 'rgba(255,255,255,.9)'; // the arrow line
    ctx.beginPath(); ctx.moveTo(dW.x, dW.y); ctx.lineTo(bW.x, bW.y); ctx.stroke(); ctx.setLineDash([]);
  }
  function show(a) {
    $('poseScore').textContent = `${a.score}%`;
    $('poseChecks').innerHTML = a.checks.map((c) => `<li class="${c.ok ? 'ok' : c.warn ? 'warn' : 'bad'}"><b>${c.ok ? '✓' : c.warn ? '~' : '✗'}</b> ${tr(c.good)} <span>${c.value}</span>${c.ok ? '' : `<small>${tr(c.fix)}</small>`}</li>`).join('');
    status(tr('سحب كامل: ثبت ثانية للتقييم.'));
  }
  function summary(a) {
    const bad = a.checks.filter((c) => !c.ok);
    const text = bad.length ? `${tr('نتيجة الوضعية')} ${a.score}%. ${tr(bad[0].fix)}` : `${tr('نتيجة الوضعية')} ${a.score}%. ${tr('وضعية ممتازة، حافظ عليها.')}`;
    status(text);
    if ($('poseVoice').checked) say?.(text);
  }

  $('poseBtn').addEventListener('click', () => { document.querySelectorAll('.drawer').forEach((d) => { d.hidden = true; }); panel.hidden = false; });
  $('closePosture').addEventListener('click', () => { stop(); panel.hidden = true; });
  $('poseStart').addEventListener('click', start);
  $('poseFlip').addEventListener('click', () => { facing = facing === 'user' ? 'environment' : 'user'; if (running) { stop(); start(); } showToast?.(tr(facing === 'user' ? 'الكاميرا الأمامية' : 'الكاميرا الخلفية')); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) stop(); });
}
