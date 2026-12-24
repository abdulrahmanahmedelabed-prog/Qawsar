// Turns a copy of the web app into the light version: the two big body-analysis files are left out,
// and the app downloads them from the website the first time the analysis is used.
//   node light-web.cjs <web folder>
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
const SITE = 'https://abdulrahmanahmedelabed-prog.github.io/Qawsar/play/pose/';
const file = path.join(dir, 'posture.js'), line = "const MODEL_BASE = new URL('./pose/', import.meta.url).href;";
const code = fs.readFileSync(file, 'utf8');
if (!code.includes(line)) throw new Error('MODEL_BASE line not found in posture.js');
fs.writeFileSync(file, code.replace(line, `const MODEL_BASE = '${SITE}';`));
for (const f of ['pose/pose_landmarker_lite.task', 'pose/wasm/vision_wasm_internal.wasm']) fs.rmSync(path.join(dir, f));
console.log('light web app ready in', dir);
