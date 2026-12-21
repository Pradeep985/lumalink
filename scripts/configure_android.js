// Idempotently configures the generated Capacitor Android project for LumaLink CI/CD builds
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');

if (!fs.existsSync(androidDir)) {
  console.error('android/ folder not found. Run "npx cap add android" first.');
  process.exit(1);
}

// 1. Ensure www/index.html loads ./admob.bundle.js when bundled for Android
const bundlePath = path.join(root, 'www', 'admob.bundle.js');
const indexPath = path.join(root, 'www', 'index.html');
if (fs.existsSync(bundlePath) && fs.existsSync(indexPath)) {
  let html = fs.readFileSync(indexPath, 'utf8');
  if (!html.includes('admob.bundle.js')) {
    html = html.replace('</body>', '  <script defer src="./admob.bundle.js"></script>\n</body>');
    fs.writeFileSync(indexPath, html, 'utf8');
    console.log('Injected admob.bundle.js script tag into www/index.html');
  }
}

// 2. Add AdMob App ID to android/app/src/main/res/values/strings.xml
const admobAppId = process.env.ADMOB_APP_ID || 'ca-app-pub-3940256099942544~3347511713';
const stringsPath = path.join(androidDir, 'app', 'src', 'main', 'res', 'values', 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let xml = fs.readFileSync(stringsPath, 'utf8');
  if (xml.includes('name="admob_app_id"')) {
    xml = xml.replace(/<string name="admob_app_id">.*?<\/string>/, `<string name="admob_app_id">${admobAppId}</string>`);
  } else {
    xml = xml.replace('</resources>', `    <string name="admob_app_id">${admobAppId}</string>\n</resources>`);
  }
  fs.writeFileSync(stringsPath, xml, 'utf8');
  console.log('Configured admob_app_id in strings.xml');
}

// 3. Add AdMob meta-data inside <application> in AndroidManifest.xml
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('com.google.android.gms.ads.APPLICATION_ID')) {
    const metaTag = `\n        <meta-data\n            android:name="com.google.android.gms.ads.APPLICATION_ID"\n            android:value="@string/admob_app_id" />\n`;
    manifest = manifest.replace('</application>', `${metaTag}    </application>`);
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('Added AdMob APPLICATION_ID meta-data to AndroidManifest.xml');
  }
}

// 4. Copy seamless adaptive icon layers into Capacitor Android res folders
const fgSrc = path.join(root, 'assets', 'adaptive_icon', 'ic_launcher_foreground.png');
const bgSrc = path.join(root, 'assets', 'adaptive_icon', 'ic_launcher_background.png');
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
if (fs.existsSync(fgSrc) && fs.existsSync(bgSrc) && fs.existsSync(resDir)) {
  // Update background color fallback XML if present
  const bgColorPath = path.join(resDir, 'values', 'ic_launcher_background.xml');
  if (fs.existsSync(bgColorPath)) {
    fs.writeFileSync(
      bgColorPath,
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#F3EFE4</color>\n</resources>\n',
      'utf8'
    );
  }
  // Copy into every existing mipmap-* density folder that holds ic_launcher_foreground.png
  const entries = fs.readdirSync(resDir);
  for (const name of entries) {
    if (!name.startsWith('mipmap-') || name === 'mipmap-anydpi-v26') continue;
    const dir = path.join(resDir, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    const fgDst = path.join(dir, 'ic_launcher_foreground.png');
    if (fs.existsSync(fgDst)) fs.copyFileSync(fgSrc, fgDst);
    const bgDst = path.join(dir, 'ic_launcher_background.png');
    if (fs.existsSync(bgDst)) fs.copyFileSync(bgSrc, bgDst);
  }
  // Also ensure mipmap-xxxhdpi has our high-res foreground
  const xxxDir = path.join(resDir, 'mipmap-xxxhdpi');
  if (fs.existsSync(xxxDir)) {
    fs.copyFileSync(fgSrc, path.join(xxxDir, 'ic_launcher_foreground.png'));
  }
  console.log('Copied adaptive launcher icon layers');
}

// 5. Optionally configure release signing in android/app/build.gradle if env vars are set
const buildGradlePath = path.join(androidDir, 'app', 'build.gradle');
const keystoreFile = process.env.ANDROID_KEYSTORE_PATH;
if (fs.existsSync(buildGradlePath) && keystoreFile && fs.existsSync(keystoreFile)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');
  if (!gradle.includes('signingConfigs {')) {
    const signingBlock = `
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
`;
    gradle = gradle.replace('buildTypes {', `${signingBlock}\n    buildTypes {`);
    gradle = gradle.replace(
      /release\s*\{/,
      'release {\n            signingConfig signingConfigs.release'
    );
    fs.writeFileSync(buildGradlePath, gradle, 'utf8');
    console.log('Configured release signing in android/app/build.gradle');
  }
}

console.log('Android configuration complete.');
