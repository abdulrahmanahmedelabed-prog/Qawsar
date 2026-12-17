// Browser test: every bow, 18–70 m, perfect aim (smartAim, no noise). The arrow must land on the
// centre (< 0.5 cm), proving the flight physics agrees with the aiming calculation.
// Run: (cd docs && python3 -m http.server 8765) then node tests/bow-accuracy.cjs
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/play/?lang=ar');await p.waitForTimeout(3500);
const bows=await p.evaluate(()=>window.__qawsar.bows());let worst=0;
for(const bw of bows){const row=[];for(const [d,w] of [[18,0],[30,0],[50,3],[70,5]]){
 await p.evaluate(([bw,d,w])=>window.__qawsar.setup({bow:bw.k,arrow:bw.arrow,drawWeight:bw.dw,strength:Math.max(bw.dw,60),target:'face',distance:d,motion:'static',windSpeed:w,windFrom:90,gust:false,assist:'expert'}),[bw,d,w]);
 await p.waitForTimeout(300);
 await p.evaluate(()=>window.__qawsar.startDraw());await p.waitForTimeout(bw.k==='crossbow'?500:1600);
 await p.evaluate(()=>{window.__qawsar.smartAim({x:0,y:0,z:0},0);window.__qawsar.releaseShot();});
 let h=null;for(let i=0;i<60;i++){await p.waitForTimeout(150);const d2=await p.evaluate(()=>({h:window.__qawsar.dbg().lastHit,ph:window.__qawsar.dbg().phase}));if(d2.ph!=='flying'){h=d2.h;break;}}

 const cm=h&&h.kind==='target'?Math.hypot(h.dx,h.dy)*100:NaN;worst=Math.max(worst,isNaN(cm)?999:cm);row.push(`${d}م:${isNaN(cm)?(h?h.kind:'—'):cm.toFixed(1)}`);
 await p.evaluate(()=>{const q=window.__qawsar.dbg();});}
 console.log(bw.k.padEnd(14),row.join('  '));}
console.log('WORST cm',worst.toFixed(2));process.exitCode=worst<0.5?0:1;await b.close()})();
