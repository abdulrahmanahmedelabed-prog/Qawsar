// قوسر — واجهة مختبر الأقواس: قارن، ابنِ قوسك، جدول المهداف
import * as P from './physics.js';
import { analyze, trajectory, buildCustom, sightTape, verdict, BOW_TYPES, SHAFTS, DEFAULT_CUSTOM } from './lab.js';
import { tr, isAr } from './i18n/i18n.js';
import { checkUpdate } from './update.js';

const f0 = (v) => v.toFixed(0), f1 = (v) => v.toFixed(1);
const COLORS = ['#f0c46a', '#7cc27a', '#6fb0e8'];

export function initLab({ $, store, showToast, useCustom, currentBowId }) {
  $('updateBtn')?.addEventListener('click', () => { $('menu').hidden = true; checkUpdate(showToast, isAr); });
  let custom = { ...DEFAULT_CUSTOM, ...store.get('customBow', {}) };
  let tape = { sightRadius: 85, eyeAbove: 9, from: 10, to: 70, step: 5, c1d: '', c1mm: '', c2d: '', c2mm: '', source: 'custom', ...store.get('sightTape', {}) };
  const bowName = (id) => (id === 'custom' ? tr('قوسي') : isAr ? P.BOWS[id].name : P.BOWS[id].en);

  // ── tabs
  const tabs = ['labCompare', 'labBuild', 'labTape'];
  const show = (id) => {
    for (const t of tabs) { $(t).hidden = t !== id; $(t + 'Tab').classList.toggle('on', t === id); }
    if (id === 'labCompare') renderCompare(); else if (id === 'labBuild') renderBuild(); else renderTape();
  };
  for (const t of tabs) $(t + 'Tab').addEventListener('click', () => show(t));

  // ── compare
  const sels = ['cmpA', 'cmpB', 'cmpC'].map((id) => $(id));
  const fillSelects = () => {
    sels.forEach((s, i) => {
      const keep = s.value;
      s.innerHTML = '';
      if (i) s.add(new Option('—', ''));
      s.add(new Option(tr('قوسي (من المختبر)'), 'custom'));
      for (const id of Object.keys(P.BOWS)) if (id !== 'custom') s.add(new Option(bowName(id), id));
      s.value = keep || ['arabic', 'longbow', 'recurve'][i];
    });
  };
  const pairOf = (id) => (id === 'custom' ? buildCustom(custom) : { bow: P.BOWS[id], arrow: P.ARROWS[P.BOWS[id].arrow] });

  function renderCompare() {
    const ids = sels.map((s) => s.value).filter(Boolean);
    const zero = Number($('cmpZero').value);
    const data = ids.map((id) => { const { bow, arrow } = pairOf(id); return { id, bow, arrow, a: analyze(bow, arrow, {}, [20, 30, 50, 70]), path: trajectory(bow, arrow, {}, zero, 80) }; });
    drawChart($('cmpChart'), data, zero);
    const row = (label, fn) => `<tr><th>${label}</th>${data.map((d) => `<td>${fn(d)}</td>`).join('')}</tr>`;
    const at = (d, dist, key, k = 100) => { const r = d.a.rows.find((x) => x.d === dist); return r?.reach ? f0(r[key] * k) : '—'; };
    $('cmpTable').innerHTML = `<thead><tr><th></th>${data.map((d, i) => `<th style="color:${COLORS[i]}">${bowName(d.id)}</th>`).join('')}</tr></thead><tbody>${[
      row(tr('قوة السحب (رطل)'), (d) => d.bow.drawWeight),
      row(tr('وزن السهم (غ)'), (d) => f0(d.arrow.mass * 1000)),
      row(tr('السرعة (قدم/ث)'), (d) => f0(d.a.fps)),
      row(tr('السرعة (م/ث)'), (d) => f1(d.a.speed)),
      row(tr('الطاقة (جول)'), (d) => f1(d.a.energy)),
      row(tr('الزخم (كغ·م/ث)'), (d) => d.a.momentum.toFixed(2)),
      row(tr('أبعد مدى (م)'), (d) => f0(d.a.maxRange)),
      row(tr('السقوط على 30 م (سم)'), (d) => at(d, 30, 'drop')),
      row(tr('السقوط على 50 م (سم)'), (d) => at(d, 50, 'drop')),
      row(tr('انجراف ريح 5 م/ث على 30 م (سم)'), (d) => at(d, 30, 'drift')),
      row(tr('انجراف ريح 5 م/ث على 50 م (سم)'), (d) => at(d, 50, 'drift')),
      row(tr('زمن الطيران إلى 50 م (ث)'), (d) => at(d, 50, 't', 1) === '—' ? '—' : d.a.rows.find((x) => x.d === 50).t.toFixed(2)),
      row(tr('صيد الغزال'), (d) => (d.a.huntOk.deer ? '✓' : '✗')),
    ].join('')}</tbody>`;
  }
  [...sels, $('cmpZero')].forEach((s) => s.addEventListener('change', renderCompare));

  // chart: height of the arrow above/below the line of sight, zeroed at `zero` m
  function drawChart(cv, data, zero) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = cv.clientWidth || 340, H = 200;
    cv.width = W * dpr; cv.height = H * dpr;
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    const maxD = 80, pad = 28;
    let maxH = 0.3;
    for (const d of data) for (const p of d.path) maxH = Math.max(maxH, Math.abs(p.h));
    maxH = Math.min(maxH, 6);
    const X = (d) => pad + (d / maxD) * (W - pad - 8), Y = (h) => H / 2 - (h / maxH) * (H / 2 - 14);
    x.strokeStyle = 'rgba(232,200,140,.18)'; x.fillStyle = '#b9ab92'; x.font = '11px system-ui'; x.lineWidth = 1;
    x.direction = 'ltr'; x.textAlign = 'center';
    for (let d = 0; d <= maxD; d += 10) { x.beginPath(); x.moveTo(X(d), 10); x.lineTo(X(d), H - 16); x.stroke(); x.fillText(d, X(d), H - 3); }
    x.strokeStyle = 'rgba(243,234,217,.5)'; x.setLineDash([4, 4]);
    x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(maxD), Y(0)); x.stroke(); x.setLineDash([]);
    x.textAlign = 'left'; x.fillText(`+${maxH.toFixed(1)} m`, 2, 12); x.fillText(`−${maxH.toFixed(1)} m`, 2, H - 20);
    x.fillStyle = '#f3ead9'; x.beginPath(); x.arc(X(zero), Y(0), 3.5, 0, 7); x.fill();
    data.forEach((d, i) => {
      x.strokeStyle = COLORS[i]; x.lineWidth = 2; x.beginPath();
      d.path.forEach((p, j) => (j ? x.lineTo(X(p.d), Y(Math.max(-maxH, Math.min(maxH, p.h)))) : x.moveTo(X(p.d), Y(p.h))));
      x.stroke();
    });
  }

  // ── build your own bow
  const B = { type: $('cbType'), drawWeight: $('cbDw'), drawLength: $('cbDl'), braceHeight: $('cbBh'), arrowGrains: $('cbGr'), shaft: $('cbShaft'), measuredFps: $('cbFps') };
  for (const [k, t] of Object.entries(BOW_TYPES)) B.type.add(new Option(tr(t.name), k));
  for (const [k, t] of Object.entries(SHAFTS)) B.shaft.add(new Option(tr(t.name), k));
  const syncBuild = () => {
    for (const [k, el] of Object.entries(B)) el.value = custom[k] || (k === 'measuredFps' ? '' : custom[k]);
    $('cbDwOut').textContent = custom.drawWeight; $('cbDlOut').textContent = custom.drawLength;
    $('cbBhOut').textContent = custom.braceHeight; $('cbGrOut').textContent = `${custom.arrowGrains} (${f1(custom.arrowGrains * 0.0647989)} g)`;
  };
  let pending = 0;
  for (const [k, el] of Object.entries(B)) {
    el.addEventListener('input', () => {
      custom[k] = el.tagName === 'SELECT' ? el.value : Number(el.value) || 0;
      store.set('customBow', custom); syncBuild();
      cancelAnimationFrame(pending); pending = requestAnimationFrame(renderBuild);
    });
  }
  function renderBuild() {
    syncBuild();
    const { bow, arrow } = buildCustom(custom);
    const a = analyze(bow, arrow, {}, [10, 20, 30, 40, 50, 60, 70]);
    $('cbResult').innerHTML = `<div class="lab-big"><b>${f0(a.fps)}</b> ${tr('قدم/ث')} <span>${f1(a.speed)} ${tr('م/ث')}</span></div>
      <div class="lab-big"><b>${f1(a.energy)}</b> ${tr('جول')} <span>${tr('أبعد مدى')} ${f0(a.maxRange)} ${tr('م')}</span></div>
      <p class="bow-note">${tr(`${a.gpp.toFixed(1)} حبّة لكل رطل · كفاءة ${f0(a.efficiency * 100)}٪`)}${bow.measured ? ` · ${tr('مُعايَر على سرعتك المقيسة')}` : ''}</p>
      <ul class="lab-verdict">${verdict(a).map((v) => `<li>${tr(v)}</li>`).join('')}</ul>
      <table class="lab-table"><thead><tr><th>${tr('المسافة')}</th><th>${tr('زاوية الرمي')}</th><th>${tr('السقوط (سم)')}</th><th>${tr('انجراف 5 م/ث (سم)')}</th><th>${tr('الطاقة (جول)')}</th></tr></thead><tbody>
      ${a.rows.map((r) => (r.reach ? `<tr><td>${r.d} ${tr('م')}</td><td>${r.pitch.toFixed(2)}°</td><td>${f0(r.drop * 100)}</td><td>${f0(r.drift * 100)}</td><td>${f1(r.energy)}</td></tr>` : `<tr><td>${r.d} ${tr('م')}</td><td colspan="4">${tr('خارج المدى')}</td></tr>`)).join('')}</tbody></table>`;
  }
  $('cbUse').addEventListener('click', () => { const { bow, arrow } = buildCustom(custom); useCustom(bow, arrow); showToast(tr('صار قوسك في الميدان. جرّبه!')); });
  $('cbTape').addEventListener('click', () => { tape.source = 'custom'; store.set('sightTape', tape); show('labTape'); });

  // ── sight tape
  const T = { sightRadius: $('stR'), eyeAbove: $('stEye'), from: $('stFrom'), to: $('stTo'), step: $('stStep'), c1d: $('stC1d'), c1mm: $('stC1mm'), c2d: $('stC2d'), c2mm: $('stC2mm'), source: $('stSource') };
  for (const [k, el] of Object.entries(T)) {
    el.addEventListener('change', () => { tape[k] = el.tagName === 'SELECT' ? el.value : el.value === '' ? '' : Number(el.value); store.set('sightTape', tape); renderTape(); });
  }
  let lastTape = null;
  function renderTape() {
    for (const [k, el] of Object.entries(T)) el.value = tape[k];
    const src = tape.source === 'range' ? { bow: { ...P.BOWS[currentBowId()] }, arrow: P.ARROWS[P.BOWS[currentBowId()].arrow] } : buildCustom(custom);
    if (tape.source === 'range' && currentBowId() === 'custom') Object.assign(src, buildCustom(custom));
    const calib = [[tape.c1d, tape.c1mm], [tape.c2d, tape.c2mm]].filter(([d, mm]) => d !== '' && mm !== '' && d > 0).map(([d, mm]) => ({ d, mm }));
    const t = sightTape(src.bow, src.arrow, {}, { sightRadius: tape.sightRadius / 100, eyeAbove: tape.eyeAbove / 100, from: tape.from, to: Math.max(tape.from + tape.step, tape.to), step: Math.max(1, tape.step), calib });
    lastTape = { t, name: src.bow.custom ? tr('قوسي') : bowName(currentBowId()) };
    $('stStatus').textContent = t.calibrated ? tr('معايَر على علاماتك الحقيقية ✓') : tr('تقديري من الفيزياء: عايِره بعلامتين حقيقيتين لدقة أعلى.');
    $('stList').innerHTML = t.marks.map((m) => `<tr><td>${m.d} ${tr('م')}</td><td>${f1(m.mm)} ${tr('ملم')}</td></tr>`).join('');
    $('stPreview').innerHTML = tapeSVG(t.marks, lastTape.name, '100%');
  }
  $('stPrint').addEventListener('click', () => {
    if (!lastTape) return;
    const area = $('printArea');
    area.innerHTML = `<p>${tr('اطبع بمقياس 100٪ (بلا تكبير أو تصغير)، ثم تأكد بالمسطرة أن خط 50 ملم طوله 5 سم.')}</p>${tapeSVG(lastTape.t.marks, lastTape.name, null)}`;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); removeEventListener('afterprint', done); };
    addEventListener('afterprint', done);
    try { print(); } catch { done(); showToast(tr('الطباعة غير متاحة هنا. افتح قوسر في المتصفح للطباعة.')); }
    setTimeout(done, 60000);
  });

  // real-size SVG tape (width given in mm so a printer draws it to scale)
  function tapeSVG(marks, name, cssWidth) {
    if (!marks.length) return '';
    const lo = Math.min(...marks.map((m) => m.mm)), hi = Math.max(...marks.map((m) => m.mm));
    const top = lo - 6, len = Math.max(20, hi - lo + 12), w = 16;
    const lines = marks.map((m) => {
      const y = m.mm - top, major = m.d % 10 === 0;
      return `<line x1="0" x2="${major ? 9 : 6}" y1="${y}" y2="${y}" stroke="#000" stroke-width="0.25"/>` + (major ? `<text x="10" y="${y + 1.2}" font-size="3.2" font-family="sans-serif">${m.d}</text>` : '');
    }).join('');
    const ruler = `<line x1="${w - 1}" x2="${w - 1}" y1="2" y2="52" stroke="#c00" stroke-width="0.3"/><text x="${w - 2}" y="56" font-size="2.2" text-anchor="end" fill="#c00">50mm</text>`;
    const size = cssWidth ? `width="${cssWidth}" style="max-height:340px;background:#fff;border-radius:6px"` : `width="${w + 30}mm" height="${len + 10}mm"`;
    return `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="-2 -6 ${w + 30} ${len + 10}">
      <rect x="0" y="0" width="${w}" height="${len}" fill="#fff" stroke="#000" stroke-width="0.3"/>${lines}${cssWidth ? '' : ruler}
      <text x="${w + 2}" y="4" font-size="2.6" font-family="sans-serif" transform="rotate(90 ${w + 2} 4)">Qawsar · ${name.replace(/[<>&]/g, '')} · m</text></svg>`;
  }

  // ── open
  $('buildBtn').addEventListener('click', () => { location.href = document.documentElement.lang === 'en' ? '../en/build/' : '../build/'; });
  const bl = $('buildLink'); if (bl && document.documentElement.lang === 'en') bl.href = '../en/build/';
  $('guideBtn').addEventListener('click', () => { location.href = document.documentElement.lang === 'en' ? '../en/guide/' : '../guide/'; });
  $('labBtn').addEventListener('click', () => { fillSelects(); $('lab').hidden = false; show('labCompare'); });
  $('closeLab').addEventListener('click', () => { $('lab').hidden = true; });
  return { open: (tab = 'labCompare') => { fillSelects(); $('lab').hidden = false; show(tab); } };
}
