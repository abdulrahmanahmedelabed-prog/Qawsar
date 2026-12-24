// Adds a stable version number and release signing to the generated Android
// project. With the same key on every build, a new APK installs as an update
// over the old one instead of needing an uninstall.
//   QAWSAR_KEYSTORE           path to the .jks file (decoded from a GitHub secret)
//   QAWSAR_KEYSTORE_PASSWORD  its password (GitHub secret)
//   GITHUB_RUN_NUMBER         becomes versionCode, so every build is newer
const fs = require('fs');
const path = 'android/app/build.gradle';
const version = require('../package.json').version;
let gradle = fs.readFileSync(path, 'utf8');
if (!gradle.includes('// qawsar-signing')) {
  gradle += `
// qawsar-signing
android {
    defaultConfig {
        versionCode((System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInteger())
        versionName "${version}"
    }
    signingConfigs {
        qawsar {
            def ks = System.getenv("QAWSAR_KEYSTORE")
            if (ks) {
                storeFile file(ks)
                storePassword System.getenv("QAWSAR_KEYSTORE_PASSWORD")
                keyAlias "qawsar"
                keyPassword System.getenv("QAWSAR_KEYSTORE_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("QAWSAR_KEYSTORE")) signingConfig signingConfigs.qawsar
        }
    }
}
`;
  fs.writeFileSync(path, gradle);
}
console.log('versionName', version, '· signing', process.env.QAWSAR_KEYSTORE ? 'release key' : 'debug key (no secret set)');
