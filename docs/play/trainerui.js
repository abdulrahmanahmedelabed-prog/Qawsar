// قوسر — واجهة مدرّب القوس الحقيقي
import { BowTrainer } from './trainer.js';
import { explainARError } from './ar.js';

const get = (k, d) => { try { const v = localStorage.getItem('qawsar.trainer.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem('qawsar.trainer.' + k, JSON.stringify(v)); } catch { /* private mode */ } };

/** Speak Arabic text aloud if the device can (the phone is on the bow, the archer cannot read it). */
function say(text) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ar-SA'; u.rate = 1.05;
    const v = synth.getVoices().find((x) => x.lang?.startsWith('ar'));
    if (v) u.voice = v;
    synth.speak(u);
  } catch { /* no speech on this device */ }
}

export function initTrainerUI({ $, sfx, showToast }) {
  const trainer = new BowTrainer();
  trainer.cantOffset = get('cantOffset', 0);
  const opts = { buzz: get('buzz', true), voice: get('voice', true) };
  $('trainerBuzz').checked = opts.buzz; $('trainerVoice').checked = opts.voice;
  $('trainerBuzz').addEventListener('change', (e) => { opts.buzz = e.target.checked; put('buzz', opts.buzz); });
  $('trainerVoice').addEventListener('change', (e) => { opts.voice = e.target.checked; put('voice', opts.voice); if (opts.voice) say('سأقرأ لك نتيجة كل رمية'); });
  $('trainerZero').addEventListener('click', () => {
    if (!trainer.running) { status('ابدأ القياس أولاً، ثم أمسك القوس عمودياً ثابتاً واضغط «تصفير».'); return; }
    if (trainer.calibrate()) { put('cantOffset', trainer.cantOffset); status('تمت المعايرة: هذا الوضع هو «القوس مستقيم».'); if (opts.voice) say('تمت المعايرة'); }
    else status('القوس يتحرك: أمسكه عمودياً ثابتاً ثانية واحدة ثم اضغط «تصفير» مرة أخرى.');
  });
  const cv = $('trainerCanvas'), ctx = cv.getContext('2d');
  let liveTrace = [], frozen = null;
  const MAX_DEG = 1.5; // canvas radius in degrees

  function draw() {
    const W = cv.width = cv.clientWidth * devicePixelRatio, H = cv.height = cv.clientHeight * devicePixelRatio;
    const c = W / 2, R = Math.min(W, H) / 2 - 6 * devicePixelRatio;
    const px = (deg) => (deg / MAX_DEG) * R;
    ctx.clearRect(0, 0, W, H);
    // target face rings (gold, red, blue, black, white) scaled to degrees of aim
    const rings = [[1.5, '#f5f3ee'], [1.2, '#1c1c1c'], [0.9, '#2f8fd6'], [0.6, '#d8382f'], [0.3, '#f3d23a']];
    for (const [deg, col] of rings) { ctx.beginPath(); ctx.arc(c, H / 2, px(deg), 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); }
    const pts = frozen || liveTrace;
    if (pts.length > 1) {
      const ox = frozen ? 0 : pts[pts.length - 1].x, oy = frozen ? 0 : pts[pts.length - 1].y; // live view centres on the current aim
      ctx.lineWidth = 2.2 * devicePixelRatio; ctx.lineJoin = 'round';
      for (let i = 1; i < pts.length; i++) {
        const a = i / pts.length;
        ctx.strokeStyle = `rgba(20,120,60,${0.15 + a * 0.85})`;
        ctx.beginPath();
        ctx.moveTo(c + px(pts[i - 1].x - (frozen ? 0 : ox)), H / 2 - px(pts[i - 1].y - (frozen ? 0 : oy)));
        ctx.lineTo(c + px(pts[i].x - (frozen ? 0 : ox)), H / 2 - px(pts[i].y - (frozen ? 0 : oy)));
        ctx.stroke();
      }
      const last = pts[pts.length - 1];
      ctx.beginPath(); ctx.arc(c + px(frozen ? last.x : 0), H / 2 - px(frozen ? last.y : 0), 5 * devicePixelRatio, 0, Math.PI * 2);
      ctx.fillStyle = '#0b6b34'; ctx.fill();
    }
  }

  const status = (t) => { $('trainerStatus').textContent = t; };
  trainer.on((type, d) => {
    if (type === 'mode') {
      $('trainerMode').hidden = d.mode === 'gyro';
      $('trainerMode').textContent = d.mode === 'gyro' ? '' : `⚠️ جوالك بلا جيروسكوب: نقيس الميلان للأعلى والأسفل وميلان القوس من حساس التسارع${d.compass ? '، والاتجاه الأفقي من البوصلة (تقريبي)' : ''}. اكتشاف الإطلاق يعمل، لكن الأرقام تقديرية، وقفزة القوس الجانبية لا يمكن قياسها.`;
    }
    if (type === 'hold') { frozen = null; status('ثابت… صوّب ثم أطلق'); }
    if (type === 'aim') { liveTrace = d.trace; status(`إمساك ${d.hold.toFixed(1)} ث`); draw(); }
    if (type === 'letdown') status(`أنزلت القوس بعد ${d.hold.toFixed(1)} ث دون إطلاق: لا بأس، هذا تصرّف صحيح إن لم يستقرّ التصويب.`);
    if (type === 'release') { status('أُطلق السهم!'); sfx.chime(1); }
    if (type === 'steady' && opts.buzz) { // feedback you can feel: the aim has settled in the gold
      try { navigator.vibrate?.(45); } catch { /* not supported */ }
      sfx.unlock(); sfx.chime(1);
      status('ثابت في الذهب. أطلق الآن');
    }
    if (type === 'fatigue') {
      const msg = `عضلاتك متعبة: ثباتك نزل من ${d.first} إلى ${d.recent}. الاستمرار الآن يرسّخ أخطاء في ذاكرتك العضلية. خذ راحة ثلاث دقائق.`;
      $('trainerTips').textContent = msg; showToast('خذ راحة: علامات تعب', 6000);
      if (opts.voice) setTimeout(() => say(msg), 2500);
    }
    if (type === 'shot') showShot(d);
  });

  function showShot(s) {
    frozen = s.trace; draw();
    status(`الرمية ${s.n}: ثبات ${s.steadiness} من 100`);
    const side = s.jumpSide == null ? 'غير متاحة دون جيروسكوب' : s.jumpSide < -120 ? 'يسار' : s.jumpSide > 120 ? 'يمين' : 'مستقيمة';
    const rows = [
      ['الثبات', `${s.steadiness} / 100`], ['مدة الإمساك', `${s.holdTime.toFixed(1)} ث`],
      ['تذبذب التصويب', `${s.wander.toFixed(2)}° (≈ ${s.spreadCm.toFixed(0)} سم على 18 م)`],
      ['حركة قبل الإطلاق', s.flinch > 1.8 ? `نعم (×${s.flinch.toFixed(1)})` : 'لا'], ['قفزة القوس', side],
      ['ميلان القوس', Math.abs(s.cant) < 1 ? 'مستقيم' : `${Math.abs(s.cant).toFixed(1)}° ${s.cant > 0 ? 'يميناً' : 'يساراً'}`],
      ['دقة القياس', s.mode === 'gyro' ? 'عالية (جيروسكوب)' : 'تقديرية (بدون جيروسكوب)'],
    ];
    $('trainerShot').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    $('trainerTips').textContent = s.tips.join(' ');
    if (opts.voice) say(`الثبات ${s.steadiness}. ${s.tips[0] ? s.tips[0].split(/[.:]/)[0] : ''}`);
    const sum = trainer.summary();
    $('trainerSummary').textContent = `الجلسة: ${sum.count} رمية · متوسط الثبات ${sum.steadiness} · متوسط الإمساك ${sum.hold.toFixed(1)} ث · تذبذب ≈ ${sum.spreadCm.toFixed(0)} سم` +
      (sum.flinches ? ` · توقّع الإطلاق في ${sum.flinches}` : '') + (sum.torqueLeft + sum.torqueRight ? ` · قفزات جانبية ${sum.torqueLeft + sum.torqueRight}` : '');
  }

  $('trainerBtn').addEventListener('click', () => { $('trainer').hidden = false; requestAnimationFrame(draw); });
  $('closeTrainer').addEventListener('click', () => { trainer.stop(); $('trainerStart').textContent = 'ابدأ القياس'; $('trainer').hidden = true; });
  $('trainerStart').addEventListener('click', async () => {
    sfx.unlock();
    if (trainer.running) { trainer.stop(); $('trainerStart').textContent = 'ابدأ القياس'; status('متوقف.'); return; }
    status('جارٍ تشغيل الحساسات…');
    try {
      await trainer.start();
      $('trainerStart').textContent = 'أوقف القياس';
      status('ارفع القوس واسحب، ثم اثبت على الهدف.');
    } catch (e) {
      status(e.code === 'no-sensors' ? 'المدرّب يحتاج جوالاً فيه حساسات حركة (جيروسكوب)، ولا يعمل على الكمبيوتر.' : explainARError(e));
      showToast('الحساسات غير متاحة');
    }
  });
  addEventListener('resize', () => { if (!$('trainer').hidden) draw(); });
  return trainer;
}
