// قوسر — دفتر التسجيل للرماية الحقيقية
// Pure logic for scoring real practice: standard rounds, scoring an arrow
// from where it landed on the face, statistics and sight advice. The UI lives
// in scorebookui.js; this file has no DOM so the tests can run it.

/** Standard rounds. face = face diameter (cm); ends × arrows per end. */
export const ROUNDS = {
  wa18:   { name: 'داخلي 18 م (الاتحاد الدولي)', distance: 18, face: 40, ends: 20, arrows: 3 },
  wa25:   { name: 'داخلي 25 م', distance: 25, face: 60, ends: 20, arrows: 3 },
  wa30:   { name: 'خارجي 30 م (مبتدئين)', distance: 30, face: 80, ends: 6, arrows: 6 },
  wa50:   { name: 'خارجي 50 م (بكرات)', distance: 50, face: 80, ends: 12, arrows: 6 },
  wa70:   { name: 'خارجي 70 م (أولمبي)', distance: 70, face: 122, ends: 12, arrows: 6 },
  trad20: { name: 'تقليدي 20 م', distance: 20, face: 80, ends: 10, arrows: 3 },
  free:   { name: 'تدريب حرّ', distance: 18, face: 80, ends: 0, arrows: 6 },
};

const ARROW_R = 0.25; // cm: an arrow touching a line scores the higher ring

/** Score for an arrow at (x, y) cm from the centre of a `face` cm face. */
export function scoreAt(x, y, face) {
  const ring = face / 20; // ten rings each ring-width wide on the radius
  const r = Math.max(0, Math.hypot(x, y) - ARROW_R);
  if (r <= ring / 2) return { s: 10, X: true };
  const s = 10 - Math.floor(r / ring);
  return { s: s >= 1 ? s : 0, X: false };
}

export const label = (a) => (a.X ? 'X' : a.s === 0 ? 'M' : String(a.s));

export function newSession(roundKey, opts = {}) {
  const R = ROUNDS[roundKey] || ROUNDS.free;
  return {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    date: new Date().toISOString(), round: roundKey,
    distance: opts.distance ?? R.distance, face: opts.face ?? R.face, arrowsPerEnd: R.arrows,
    endsPlanned: R.ends, bow: opts.bow || '', note: opts.note || '', ends: [[]],
  };
}

/** Add an arrow by position (cm) or by plain score (x/y null). Returns the arrow. */
export function addArrow(sess, x, y, score) {
  let end = sess.ends[sess.ends.length - 1];
  if (end.length >= sess.arrowsPerEnd) { end = []; sess.ends.push(end); }
  const a = x == null ? { s: score === 'X' ? 10 : score, X: score === 'X' } : { ...scoreAt(x, y, sess.face), x, y };
  end.push(a);
  return a;
}

export function undoArrow(sess) {
  let end = sess.ends[sess.ends.length - 1];
  if (!end.length && sess.ends.length > 1) { sess.ends.pop(); end = sess.ends[sess.ends.length - 1]; }
  return end.pop();
}

export const allArrows = (sess) => sess.ends.flat();
export const finished = (sess) => sess.endsPlanned > 0 && allArrows(sess).length >= sess.endsPlanned * sess.arrowsPerEnd;
export const endTotal = (end) => end.reduce((t, a) => t + a.s, 0);

/**
 * Statistics. Group centre and spread use plotted arrows only.
 * sightMm: how far to move the sight pin (mm, + = up / right) to bring the
 * group to the centre, for a pin `sightRadius` m in front of the eye.
 * The pin follows the arrows: group high → pin up.
 */
export function stats(sess, sightRadius = 0.85) {
  const arrows = allArrows(sess);
  const n = arrows.length;
  const total = arrows.reduce((t, a) => t + a.s, 0);
  const plotted = arrows.filter((a) => a.x != null);
  let cx = 0, cy = 0, spread = 0;
  if (plotted.length) {
    cx = plotted.reduce((t, a) => t + a.x, 0) / plotted.length;
    cy = plotted.reduce((t, a) => t + a.y, 0) / plotted.length;
    spread = plotted.reduce((t, a) => t + Math.hypot(a.x - cx, a.y - cy), 0) / plotted.length;
  }
  const k = (sightRadius * 1000) / (sess.distance * 100); // mm of pin per cm on the face
  const ends = sess.ends.filter((e) => e.length);
  const endTotals = ends.map(endTotal);
  const half = Math.floor(endTotals.length / 2);
  const avgOf = (list) => (list.length ? list.reduce((t, v) => t + v, 0) / list.length : 0);
  return {
    n, total, max: n * 10, avg: n ? total / n : 0,
    X: arrows.filter((a) => a.X).length, tens: arrows.filter((a) => a.s === 10).length,
    misses: arrows.filter((a) => a.s === 0).length,
    plotted: plotted.length, cx, cy, spread,
    sightMm: { up: cy * k, right: cx * k },
    endTotals, bestEnd: endTotals.length ? Math.max(...endTotals) : 0,
    // fatigue: compare the first half of the ends with the second
    firstHalf: avgOf(endTotals.slice(0, half)), secondHalf: avgOf(endTotals.slice(half)),
  };
}

/** Coaching advice in Arabic, based on the statistics. */
export function advice(sess, st = stats(sess)) {
  const out = [];
  const ring = sess.face / 20;
  if (st.plotted >= 6) {
    const off = Math.hypot(st.cx, st.cy);
    if (off > ring * 0.8) {
      const v = Math.abs(st.sightMm.up) >= 1 ? `${st.sightMm.up > 0 ? 'للأعلى' : 'للأسفل'} ${Math.abs(st.sightMm.up).toFixed(1)} ملم` : '';
      const h = Math.abs(st.sightMm.right) >= 1 ? `${st.sightMm.right > 0 ? 'لليمين' : 'لليسار'} ${Math.abs(st.sightMm.right).toFixed(1)} ملم` : '';
      const parts = [v, h].filter(Boolean).join('، ');
      if (parts) out.push(`تجمّعك منزاح عن المركز. حرّك المِهداف ${parts} (المهداف يتبع السهام).`);
    }
    if (st.spread < ring * 1.2) out.push('تجمّعك ضيّق جداً: ثباتك ممتاز، والنقاط تأتي من ضبط المهداف.');
    else if (st.spread > ring * 3) out.push('تجمّعك واسع: ركّز على ثبات المرساة والإطلاق قبل ضبط المهداف.');
    const plotted = allArrows(sess).filter((a) => a.x != null);
    const sx = Math.sqrt(plotted.reduce((t, a) => t + (a.x - st.cx) ** 2, 0) / plotted.length);
    const sy = Math.sqrt(plotted.reduce((t, a) => t + (a.y - st.cy) ** 2, 0) / plotted.length);
    if (sy > sx * 1.6) out.push('انتشارك رأسي أكثر منه أفقي: غالباً من تغيّر طول السحب أو التنفّس. اسحب إلى المرساة نفسها كل مرة.');
    else if (sx > sy * 1.6) out.push('انتشارك أفقي أكثر منه رأسي: غالباً من شدّ القبضة أو إمالة القوس أو الإطلاق. أرخِ القبضة وراقب استواء القوس.');
  }
  if (st.endTotals.length >= 6 && st.firstHalf - st.secondHalf > sess.arrowsPerEnd * 0.6) out.push('نتائجك تهبط في النصف الثاني: علامة تعب. خذ راحة أطول بين الأدوار أو خفّف القوة.');
  if (st.misses > st.n * 0.15 && st.n >= 6) out.push('أخطاء كثيرة خارج الهدف: اقترب من الهدف حتى تثبت إصاباتك ثم ابتعد تدريجياً.');
  if (!out.length && st.n) out.push('أداء متوازن. حافظ على روتينك نفسه في كل رمية.');
  return out;
}

/** CSV for spreadsheets (one row per arrow). */
export function toCSV(sessions) {
  const rows = [['date', 'round', 'distance_m', 'face_cm', 'bow', 'end', 'arrow', 'score', 'x_cm', 'y_cm']];
  for (const s of sessions) {
    s.ends.forEach((e, i) => e.forEach((a, j) => rows.push([s.date, s.round, s.distance, s.face, s.bow, i + 1, j + 1, a.X ? 'X' : a.s, a.x?.toFixed(1) ?? '', a.y?.toFixed(1) ?? ''])));
  }
  return rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n');
}

/** Short text to share a session. */
export function shareCard(sess, st = stats(sess)) {
  const R = ROUNDS[sess.round] || ROUNDS.free;
  return `قوسر · دفتر التسجيل\n${R.name} · ${sess.distance} م\n${st.total} من ${st.max} · ${st.X} X · ${st.tens} عشرة\nمتوسط السهم ${st.avg.toFixed(2)}`;
}
