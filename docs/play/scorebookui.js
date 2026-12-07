// قوسر — واجهة دفتر التسجيل للرماية الحقيقية
import { ROUNDS, newSession, addArrow, undoArrow, stats, advice, toCSV, shareCard, finished, endTotal, label } from './scorebook.js';
import { tr, isAr } from './i18n/i18n.js';

const RING_COLORS = ['#fff', '#fff', '#222', '#222', '#2b7bd6', '#2b7bd6', '#e0413a', '#e0413a', '#f2c230', '#f2c230'];

export function initScorebook({ $, store, showToast, copyText, shareText }) {
  let sessions = store.get('scorebook', []);
  let cur = null; // session being scored
  const save = () => store.set('scorebook', sessions.slice(-200));
  const date = (s) => new Date(s.date).toLocaleDateString(isAr ? 'ar' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const roundName = (s) => tr((ROUNDS[s.round] || ROUNDS.free).name);

  for (const [k, r] of Object.entries(ROUNDS)) $('sbRound').add(new Option(tr(r.name), k));
  $('sbRound').value = store.get('sbLastRound', 'wa18');
  const syncRound = () => { const r = ROUNDS[$('sbRound').value]; $('sbDist').value = r.distance; $('sbFace').value = r.face; };
  $('sbRound').addEventListener('change', syncRound);
  $('sbBow').value = store.get('sbLastBow', '');

  // ── views: list → scoring → summary
  const view = (v) => { for (const id of ['sbList', 'sbScore', 'sbSummary']) $(id).hidden = id !== v; };

  function renderList() {
    view('sbList'); syncRound();
    const done = sessions.filter((s) => s.ends.flat().length);
    $('sbHistory').innerHTML = done.length ? done.slice().reverse().slice(0, 40).map((s) => {
      const st = stats(s);
      return `<button class="sb-item" data-id="${s.id}"><b>${st.total}/${st.max}</b><span>${roundName(s)} · ${s.distance} ${tr('م')}</span><small>${date(s)}${s.bow ? ' · ' + escapeHtml(s.bow) : ''} · ${tr('متوسط')} ${st.avg.toFixed(2)}</small></button>`;
    }).join('') : `<p class="bow-note">${tr('لا جلسات بعد. سجّل رميتك الحقيقية القادمة هنا: انقر مكان كل سهم على الوجه، وقوسر يحسب النقاط ويحلّل تجمّعك.')}</p>`;
    drawTrend($('sbTrend'), done.slice(-30));
    $('sbExport').disabled = !done.length;
  }
  $('sbHistory').addEventListener('click', (e) => {
    const b = e.target.closest('.sb-item'); if (!b) return;
    const s = sessions.find((x) => x.id === b.dataset.id); if (s) summary(s);
  });

  $('sbStart').addEventListener('click', () => {
    store.set('sbLastRound', $('sbRound').value); store.set('sbLastBow', $('sbBow').value);
    cur = newSession($('sbRound').value, { distance: Number($('sbDist').value) || 18, face: Number($('sbFace').value) || 80, bow: $('sbBow').value.trim() });
    sessions.push(cur); save(); scoring();
  });

  // ── scoring: tap on the face (zoomed around the tap so arrows can be placed precisely)
  const cv = $('sbFaceCv');
  function scoring() { view('sbScore'); drawFace(); renderEnds(); }
  function geom() {
    const W = cv.clientWidth || 320;
    return { W, R: W / 2 - 6, c: W / 2 };
  }
  function drawFace() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const { W, R, c } = geom();
    cv.width = W * dpr; cv.height = W * dpr;
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, W);
    for (let i = 0; i < 10; i++) {
      x.beginPath(); x.arc(c, c, R * (10 - i) / 10, 0, 7);
      x.fillStyle = RING_COLORS[i]; x.fill();
      x.strokeStyle = i === 2 || i === 3 ? '#888' : '#000'; x.lineWidth = 0.6; x.stroke();
    }
    x.beginPath(); x.arc(c, c, R / 20, 0, 7); x.strokeStyle = '#000'; x.stroke(); // X ring
    x.beginPath(); x.moveTo(c - 4, c); x.lineTo(c + 4, c); x.moveTo(c, c - 4); x.lineTo(c, c + 4); x.stroke();
    if (!cur) return;
    const k = R / (cur.face / 2);
    const last = cur.ends[cur.ends.length - 1];
    for (const e of cur.ends) for (const a of e) {
      if (a.x == null) continue;
      x.beginPath(); x.arc(c + a.x * k, c - a.y * k, 4, 0, 7);
      x.fillStyle = e === last ? '#14f06a' : 'rgba(20,20,20,.55)'; x.fill();
      x.strokeStyle = '#000'; x.lineWidth = 1; x.stroke();
    }
    const st = stats(cur);
    if (st.plotted >= 3) { // group centre
      x.strokeStyle = '#ff3df0'; x.lineWidth = 2;
      const gx = c + st.cx * k, gy = c - st.cy * k;
      x.beginPath(); x.moveTo(gx - 7, gy); x.lineTo(gx + 7, gy); x.moveTo(gx, gy - 7); x.lineTo(gx, gy + 7); x.stroke();
    }
  }
  const toCm = (ev) => {
    const r = cv.getBoundingClientRect(), { R, c } = geom();
    const k = R / (cur.face / 2);
    return { x: (ev.clientX - r.left - c) / k, y: -(ev.clientY - r.top - c) / k };
  };
  // finger lift places the arrow; while pressing, a loupe shows where it goes
  let pressing = false;
  cv.addEventListener('pointerdown', (e) => { if (!cur) return; pressing = true; cv.setPointerCapture(e.pointerId); loupe(e); });
  cv.addEventListener('pointermove', (e) => { if (pressing) loupe(e); });
  cv.addEventListener('pointerup', (e) => {
    if (!pressing || !cur) return; pressing = false; $('sbLoupe').hidden = true;
    const p = toCm(e);
    // the finger hides the spot: place the arrow a little above it
    const lift = (28 / (geom().R / (cur.face / 2)));
    place(p.x, p.y + (e.pointerType === 'touch' ? lift : 0));
  });
  cv.addEventListener('pointercancel', () => { pressing = false; $('sbLoupe').hidden = true; });
  function loupe(e) {
    const p = toCm(e), lift = e.pointerType === 'touch' ? 28 / (geom().R / (cur.face / 2)) : 0;
    const L = $('sbLoupe'); L.hidden = false;
    const a = { x: p.x, y: p.y + lift };
    const sc = addPreview(a);
    L.textContent = sc;
  }
  const addPreview = (a) => { const s = tr('النقاط'); const { s: v, X } = scoreAtCur(a); return `${s}: ${X ? 'X' : v || 'M'}`; };
  const scoreAtCur = (a) => { const t = newSession('free', { face: cur.face }); return addArrow(t, a.x, a.y); };

  function place(x, y, score) {
    if (finished(cur)) return;
    const a = addArrow(cur, x, y, score);
    if (navigator.vibrate) navigator.vibrate(12);
    save(); drawFace(); renderEnds();
    if (finished(cur)) setTimeout(() => summary(cur), 400);
    return a;
  }
  // quick buttons for people who only want to write scores
  $('sbQuick').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-s]'); if (!b || !cur) return;
    place(null, null, b.dataset.s === 'X' ? 'X' : Number(b.dataset.s));
  });
  $('sbUndo').addEventListener('click', () => { if (cur && undoArrow(cur)) { save(); drawFace(); renderEnds(); } });
  $('sbFinish').addEventListener('click', () => { if (cur) summary(cur); });

  function renderEnds() {
    const st = stats(cur);
    const planned = cur.endsPlanned ? ` / ${cur.endsPlanned}` : '';
    $('sbHead').textContent = tr(`${roundName(cur)} · ${cur.distance} م · الدور ${cur.ends.length}${planned}`);
    $('sbRun').textContent = tr(`المجموع ${st.total} · المتوسط ${st.avg.toFixed(2)}`);
    $('sbEnds').innerHTML = cur.ends.map((e, i) => (e.length ? `<tr><td>${i + 1}</td><td class="sb-arrows">${e.slice().sort((a, b) => b.s - a.s || b.X - a.X).map((a) => `<span class="s${a.s}">${label(a)}</span>`).join('')}</td><td><b>${endTotal(e)}</b></td></tr>` : '')).reverse().join('');
  }

  // ── summary
  function summary(s) {
    cur = s; view('sbSummary');
    const st = stats(s);
    $('sbSumHead').textContent = `${roundName(s)} · ${s.distance} ${tr('م')} · ${date(s)}`;
    $('sbSumBig').innerHTML = `<b>${st.total}</b> / ${st.max}`;
    $('sbSumStats').innerHTML = [
      [tr('متوسط السهم'), st.avg.toFixed(2)], ['X', st.X], [tr('عشرات'), st.tens], [tr('خارج الهدف'), st.misses],
      [tr('أفضل دور'), st.bestEnd], [tr('قطر التجمّع (سم)'), st.plotted ? (st.spread * 2).toFixed(1) : '—'],
    ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    $('sbAdvice').innerHTML = advice(s, st).map((a) => `<li>${tr(a)}</li>`).join('');
    drawEnds($('sbEndChart'), st.endTotals, s.arrowsPerEnd * 10);
  }
  $('sbResume').addEventListener('click', () => { if (cur) scoring(); });
  $('sbShare').addEventListener('click', () => cur && shareText(shareCard(cur)));
  $('sbCopy').addEventListener('click', (e) => cur && copyText(shareCard(cur), e.currentTarget));
  $('sbDelete').addEventListener('click', () => {
    if (!cur || !confirm(tr('حذف هذه الجلسة نهائياً؟'))) return;
    sessions = sessions.filter((x) => x !== cur); cur = null; save(); renderList();
  });
  $('sbBack').addEventListener('click', renderList);
  $('sbBack2').addEventListener('click', renderList);
  $('sbExport').addEventListener('click', () => {
    const blob = new Blob(['﻿' + toCSV(sessions)], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'qawsar-scorebook.csv';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    showToast(tr('صُدّرت جلساتك إلى ملف CSV يفتح في إكسل وجداول جوجل.'));
  });

  // small charts
  function prep(cvs, H) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = cvs.clientWidth || 320;
    cvs.width = W * dpr; cvs.height = H * dpr;
    const x = cvs.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    x.direction = 'ltr'; x.font = '11px system-ui';
    return { x, W, H };
  }
  function drawTrend(cvs, list) {
    cvs.hidden = list.length < 2; if (cvs.hidden) return;
    const { x, W, H } = prep(cvs, 110);
    const v = list.map((s) => stats(s).avg), lo = Math.max(0, Math.min(...v) - 0.5), hi = Math.min(10, Math.max(...v) + 0.5);
    const X = (i) => 10 + (i / (v.length - 1)) * (W - 20), Y = (a) => H - 16 - ((a - lo) / Math.max(0.1, hi - lo)) * (H - 30);
    x.fillStyle = '#b9ab92'; x.fillText(tr('متوسط السهم في آخر الجلسات'), 10, 12);
    x.strokeStyle = '#f0c46a'; x.lineWidth = 2; x.beginPath(); v.forEach((a, i) => (i ? x.lineTo(X(i), Y(a)) : x.moveTo(X(i), Y(a)))); x.stroke();
    x.fillStyle = '#f0c46a'; v.forEach((a, i) => { x.beginPath(); x.arc(X(i), Y(a), 2.5, 0, 7); x.fill(); });
    x.fillStyle = '#b9ab92'; x.fillText(hi.toFixed(1), W - 26, 24); x.fillText(lo.toFixed(1), W - 26, H - 4);
  }
  function drawEnds(cvs, totals, max) {
    cvs.hidden = !totals.length; if (cvs.hidden) return;
    const { x, W, H } = prep(cvs, 90);
    const bw = (W - 20) / totals.length;
    totals.forEach((t, i) => {
      const h = (t / max) * (H - 20);
      x.fillStyle = t >= max * 0.9 ? '#7cc27a' : '#e3b45c';
      x.fillRect(10 + i * bw + 1, H - 12 - h, Math.max(2, bw - 2), h);
    });
    x.fillStyle = '#b9ab92'; x.fillText('1', 10, H - 1); x.fillText(String(totals.length), W - 18, H - 1);
  }

  $('scorebookBtn').addEventListener('click', () => { $('scorebook').hidden = false; renderList(); });
  $('closeScorebook').addEventListener('click', () => { $('scorebook').hidden = true; });
  addEventListener('resize', () => { if (!$('scorebook').hidden && !$('sbScore').hidden) drawFace(); });
  return { open: () => { $('scorebook').hidden = false; renderList(); } };
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
