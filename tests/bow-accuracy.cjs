// Browser test: every bow, from 18 m out to 97% of its maximum range (3 m/s crosswind from 50 m), perfect aim (smartAim, no noise). The arrow must land on the
// centre (< 0.5 cm), proving the flight physics agrees with the aiming calculation.
// Run: (cd docs && python3 -m http.server 8765) then node tests/bow-accuracy.cjs
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/play/?lang=ar');await p.waitForTimeout(3500);
const bows=await p.evaluate(()=>window.__qawsar.bows());let worst=0;
for(const bw of bows){const row=[];await p.evaluate((bw)=>window.__qawsar.setup({bow:bw.k,arrow:bw.arrow,drawWeight:bw.dw,strength:Math.max(bw.dw,60)}),bw);
 const mr=await p.evaluate(()=>window.__qawsar.maxRange());const ds=[18,30,50,70,90];for(let d=150;d<mr*0.97;d+=d<300?50:100)ds.push(d);ds.push(Math.floor(mr*0.97));
 row.push(`أقصى ${mr.toFixed(0)}م |`);
 for(const d of ds){const w=d>=50?3:0;
 await p.evaluate(([bw,d,w])=>window.__qawsar.setup({bow:bw.k,arrow:bw.arrow,drawWeight:bw.dw,strength:Math.max(bw.dw,60),target:'face',distance:d,motion:'static',windSpeed:w,windFrom:90,gust:false,assist:'expert'}),[bw,d,w]);
 await p.waitForTimeout(300);
 await p.evaluate(()=>window.__qawsar.startDraw());await p.waitForTimeout(bw.k==='crossbow'?500:1600);
 await p.evaluate(()=>{window.__qawsar.smartAim({x:0,y:0,z:0},0);window.__qawsar.releaseShot();});
 let h=null;for(let i=0;i<60;i++){await p.waitForTimeout(150);const d2=await p.evaluate(()=>({h:window.__qawsar.dbg().lastHit,ph:window.__qawsar.dbg().phase}));if(d2.ph!=='flying'){h=d2.h;break;}}

 const cm=h&&h.kind==='target'?Math.hypot(h.dx,h.dy)*100:NaN;worst=Math.max(worst,isNaN(cm)?999:cm);row.push(`${d}:${isNaN(cm)?(h?h.kind:'—'):cm.toFixed(1)}`);
 await p.evaluate(()=>{const q=window.__qawsar.dbg();});}
 console.log(bw.k.padEnd(14),row.join('  '));}
console.log('WORST cm',worst.toFixed(2));process.exitCode=worst<0.5?0:1;await b.close()})();
