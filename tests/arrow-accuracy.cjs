// Browser test: every bow with every arrow, perfect aim (smartAim, no noise), from 18 m out to
// 97% of that pair's maximum range (3 m/s crosswind from 50 m). Each arrow must land within
// 0.5 cm of the centre: the flight physics (drag, spine/paradox, weathervaning) must agree with
// the aiming calculation for every combination.
// Run: (cd docs && python3 -m http.server 8765) then node tests/arrow-accuracy.cjs [bow,bow,…] [draw-weight factors, e.g. 0.6,1.4]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:8765/play/?lang=ar'); await p.waitForTimeout(3500);
  const only = process.argv[2] ? process.argv[2].split(',') : null;
  const bows = (await p.evaluate(() => window.__qawsar.bows())).filter((x) => !only || only.includes(x.k));
  const arrows = await p.evaluate(() => window.__qawsar.arrows());
  const facs = process.argv[3] ? process.argv[3].split(',').map(Number) : [1];
  let worst = 0, bad = [];
  for (const f of facs) for (const bw0 of bows) for (const ar of arrows) {
    const bw = { ...bw0, dw: Math.round(bw0.dw * f) };
    await p.evaluate(([bw, ar]) => window.__qawsar.setup({ bow: bw.k, arrow: ar, drawWeight: bw.dw, strength: Math.max(bw.dw, 60) }), [bw, ar]);
    const mr = await p.evaluate(() => window.__qawsar.maxRange());
    const ds = (facs.length > 1 || facs[0] !== 1 ? [18, 90] : [18, 50, 90, 150]).filter((d) => d < mr * 0.97); ds.push(Math.floor(mr * 0.97));
    const row = [];
    for (const d of ds) {
      await p.evaluate(([d, w]) => window.__qawsar.setup({ target: 'face', distance: d, motion: 'static', windSpeed: w, windFrom: 90, gust: false, assist: 'expert' }), [d, d >= 50 ? 3 : 0]);
      await p.waitForTimeout(250);
      await p.evaluate(() => window.__qawsar.startDraw()); await p.waitForTimeout(bw.k === 'crossbow' ? 500 : 1600);
      await p.evaluate(() => { window.__qawsar.smartAim({ x: 0, y: 0, z: 0 }, 0); window.__qawsar.releaseShot(); });
      let h = null;
      for (let i = 0; i < 80; i++) { await p.waitForTimeout(150); const s = await p.evaluate(() => { const q = window.__qawsar.dbg(); return { h: q.lastHit, ph: q.phase }; }); if (s.ph !== 'flying') { h = s.h; break; } }
      const cm = h && h.kind === 'target' ? Math.hypot(h.dx, h.dy) * 100 : NaN;
      if (!(cm < 0.5)) bad.push(`${bw.k}/${bw.dw}lb/${ar}@${d}: ${isNaN(cm) ? (h ? h.kind : 'none') : cm.toFixed(2) + ' cm'}`);
      worst = Math.max(worst, isNaN(cm) ? 999 : cm);
      row.push(`${d}:${isNaN(cm) ? (h ? h.kind : '—') : cm.toFixed(1)}`);
    }
    console.log(`${bw.k.padEnd(10)} ${String(bw.dw).padStart(3)}lb ${ar.padEnd(13)} max ${mr.toFixed(0).padStart(3)} | ${row.join('  ')}`);
  }
  console.log('BAD', bad.length, bad.join(' ; '));
  console.log('WORST cm', worst.toFixed(2)); process.exitCode = worst < 0.5 ? 0 : 1;
  await b.close();
})();
