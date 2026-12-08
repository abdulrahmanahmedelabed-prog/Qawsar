// قوسر — شهادة إتمام تُرسم على الجهاز
// Draws a certificate on a canvas and returns a PNG data URL. No network.
import { tr, isAr } from './i18n/i18n.js';

export function drawCertificate({ name, rank, tierName, stars, xp, date, line }) {
  const W = 1600, H = 1130;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const font = '"Noto Kufi Arabic","Noto Naskh Arabic","Segoe UI",Tahoma,sans-serif';

  // paper
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#fbf3e1'); g.addColorStop(1, '#f1e2c2');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // double border
  x.strokeStyle = '#8f5f1a'; x.lineWidth = 14; x.strokeRect(40, 40, W - 80, H - 80);
  x.strokeStyle = '#c99a4a'; x.lineWidth = 3; x.strokeRect(68, 68, W - 136, H - 136);
  // corner ornaments: small eight-pointed stars
  const star8 = (cx, cy, r) => {
    x.save(); x.translate(cx, cy); x.fillStyle = '#b07a1e';
    for (let k = 0; k < 2; k++) { x.rotate(Math.PI / 4); x.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4); }
    x.fillStyle = '#fbf3e1'; x.beginPath(); x.arc(0, 0, r * 0.35, 0, Math.PI * 2); x.fill();
    x.restore();
  };
  for (const [cx, cy] of [[110, 110], [W - 110, 110], [110, H - 110], [W - 110, H - 110]]) star8(cx, cy, 26);

  // bow and arrow emblem
  x.save(); x.translate(W / 2, 205);
  x.strokeStyle = '#7a3d12'; x.lineWidth = 9; x.lineCap = 'round';
  x.beginPath(); x.moveTo(-150, -40); x.quadraticCurveTo(0, 70, 150, -40); x.stroke();
  x.strokeStyle = '#3b2a12'; x.lineWidth = 2; x.beginPath(); x.moveTo(-150, -40); x.lineTo(150, -40); x.stroke();
  x.strokeStyle = '#3b2a12'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, -95); x.lineTo(0, 50); x.stroke();
  x.fillStyle = '#3b2a12'; x.beginPath(); x.moveTo(0, -112); x.lineTo(-11, -88); x.lineTo(11, -88); x.closePath(); x.fill();
  x.restore();

  x.direction = isAr ? 'rtl' : 'ltr'; x.textAlign = 'center'; x.fillStyle = '#3b2a12';
  x.font = `700 64px ${font}`; x.fillText(tr('شهادة إتمام'), W / 2, 345);
  x.font = `400 30px ${font}`; x.fillStyle = '#6d5d47';
  x.fillText(tr('يشهد ميدان قوسر للرماية بأن الرامي'), W / 2, 425);
  x.fillStyle = '#7a2418'; x.font = `800 84px ${font}`;
  x.fillText(name || tr('رامٍ من رماة قوسر'), W / 2, 540);
  x.fillStyle = '#6d5d47'; x.font = `400 30px ${font}`;
  x.fillText(tr(line || `قد أتمّ مرحلة «${tierName}» في خطة التدريب، فنال رتبة`), W / 2, 620);
  x.fillStyle = '#8f5f1a'; x.font = `800 60px ${font}`;
  x.fillText(tr(rank), W / 2, 705);
  x.fillStyle = '#3b2a12'; x.font = `600 30px ${font}`;
  x.fillText(tr(`النجوم: ${stars}   ·   نقاط الخبرة: ${xp}`), W / 2, 780);

  // seal
  x.save(); x.translate(W - 300, H - 250);
  x.fillStyle = '#9c2a1c'; x.beginPath();
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, r = k % 2 ? 92 : 104; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  x.closePath(); x.fill();
  x.strokeStyle = '#f1d9b0'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 74, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#f8ead0'; x.font = `800 ${isAr ? 40 : 30}px ${font}`; x.fillText(isAr ? 'قوسر' : 'Qawsar', 0, 14);
  x.restore();

  x.fillStyle = '#6d5d47'; x.font = `400 26px ${font}`; x.textAlign = 'right';
  x.fillText(tr(`التاريخ: ${date}`), W - 140, H - 140);
  x.textAlign = 'left'; x.direction = 'ltr';
  x.fillText('qawsar · abdulrahmanahmedelabed-prog.github.io/Qawsar', 140, H - 140);
  return c.toDataURL('image/png');
}

/** Save or share the PNG: native share sheet in the Android app, a download elsewhere. */
export async function saveImage(dataUrl, filename) {
  const cap = window.Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.Filesystem && cap.Plugins?.Share) {
    const { uri } = await cap.Plugins.Filesystem.writeFile({ path: filename, data: dataUrl.split(',')[1], directory: 'CACHE' });
    await cap.Plugins.Share.share({ title: tr('شهادة قوسر'), files: [uri], url: uri });
    return 'shared';
  }
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: tr('شهادة قوسر') }); return 'shared'; }
  } catch { /* fall through to download */ }
  const a = document.createElement('a');
  a.href = dataUrl; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  return 'downloaded';
}
