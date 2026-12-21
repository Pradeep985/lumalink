# LumaLink — Complete Play Store Starter Kit

Everything included in this ZIP is ready to playtest, package with Capacitor, wire to Google AdMob, and upload to the Google Play Store.

## Folder Contents

- `www/index.html` — The complete playable **LumaLink** 2D mobile puzzle game:
  - 3D-beveled tiles, glossy jewel nodes, raised liquid-glass conduits
  - 4 unlockable visual themes (*Botanical Cream*, *Midnight Synth*, *Chai & Clay*, *Jade Atrium*)
  - Unlimited auto-saved **Main Stages** (5x5 -> 6x6 -> 7x7) with persistent checkpoint resume + mid-board save
  - December 2026 **Daily Calendar** with true consecutive-day streak logic
  - **7 Archive Levels** + **8 mathematically verified Twist Boards** (3D Walls & Bridge crossovers)
  - **Math Logic Clues** (exact path lengths & 7x7 step-order number gates)
  - Home hub, Back navigation stack, Menu/Settings drawer, Pause modal, Colorblind symbols, Pipe-cutting toggle, Web Audio synth, Haptics, Achievements, Event Log preview, and ad-safe Banner Slot
- `assets/app_icon_512x512.png` — Resized **512x512 PNG** ready for Google Play Console
- `assets/app_icon_1024x1024.png` — High-res **1024x1024 PNG** (for Apple App Store or editing)
- `assets/feature_graphic_1024x500.png` — Exact **1024x500 PNG** ready for Google Play Feature Graphic
- `assets/feature_graphic_16x9.png` — Full 16:9 wide marketing banner
- `assets/promo_poster_9x16.png` — Vertical 9:16 Play Store promotional poster
- `data/twist_boards.json` — Standalone JSON of all 8 verified Wall & Bridge Twist Boards
- `config_snippets/` — Copy-paste XML & JS snippets for Google AdMob

## Quick Start: Test Locally

Open `www/index.html` directly in any desktop or mobile browser—no server required.

## Step-by-Step: Package with Capacitor & Upload to Google Play

### 1. Initialize Capacitor Project (requires Node.js & Android Studio)

```bash
mkdir lumalink-app && cd lumalink-app
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "LumaLink" "com.yourname.lumalink" --web-dir www
```

Copy `www/index.html` from this ZIP into your project's `www/index.html`, then add Android:

```bash
npx cap add android
npm install --save-exact @capacitor-community/admob@9.1.0
npx cap sync
```

*(Important: Do NOT add a separate `play-services-ads` Gradle dependency—the plugin already bundles Google's Mobile Ads SDK.)*

### 2. Configure AdMob IDs

1. Open `android/app/src/main/res/values/strings.xml` and paste the contents of `config_snippets/strings_admob_snippet.xml`.
2. Open `android/app/src/main/AndroidManifest.xml` and paste `config_snippets/AndroidManifest_admob_snippet.xml` inside `<application>`.
3. Wire `config_snippets/admob_integration.js` into your app startup and Hint refill modal so UMP privacy consent runs before ads load.
4. Keep Google's official test ad unit IDs during all testing—replace them with your real AdMob IDs only right before uploading your Production build.

### 3. Build Signed Release AAB (Target API 36)

1. Run `npx cap open android` to open the project in Android Studio.
2. Confirm `targetSdk = 36` (Android 16, required for new Google Play apps) in `android/variables.gradle`.
3. Test on a device or emulator, checking edge-to-edge system bar insets and that the bottom banner never overlaps controls.
4. Go to **Build -> Generate Signed Bundle / APK -> Android App Bundle**.
5. Create and safely back up your `.jks` keystore file (never lose it—you need it for every future update).
6. Build the **release** `.aab`.

### 4. Publish on Google Play Console

1. Create your app in **Google Play Console**.
2. Complete **App Content**: Privacy Policy URL, Ads = *Yes*, Data Safety form, Content Rating.
3. Upload `assets/app_icon_512x512.png`, `assets/feature_graphic_1024x500.png`, and your vertical screenshots (`assets/promo_poster_9x16.png` plus live gameplay captures).
4. Upload the `.aab` to **Internal testing** first to confirm ads load properly and stage progress persists after closing/reopening the app.
5. Promote to **Closed testing** (if required for new developer accounts), then **Production**.
