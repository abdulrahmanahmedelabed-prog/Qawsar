// Adds the camera permission to the generated Android project so the
// camera-based AR mode can use getUserMedia inside the app's WebView.
// Capacitor's WebChromeClient then asks the user for the runtime permission.
const fs = require('fs');
const path = 'android/app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(path, 'utf8');
const lines = [
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-feature android:name="android.hardware.camera" android:required="false" />',
  '<uses-feature android:name="android.hardware.sensor.gyroscope" android:required="false" />',
];
for (const l of lines) if (!xml.includes(l)) xml = xml.replace('</manifest>', `    ${l}\n</manifest>`);
fs.writeFileSync(path, xml);
console.log('AndroidManifest permissions:', lines.filter((l) => xml.includes(l)).length, 'of', lines.length);
