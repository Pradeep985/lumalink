# LumaLink — Complete Play Store Starter Kit

Everything included in this project is ready to playtest directly, verify mathematically, package with Capacitor, wire to Google AdMob, and prepare for Google Play Store submission.

## Folder Contents

- `www/index.html` + modular zero-build assets (`www/css/app.css`, `www/js/data.js`, `www/js/audio.js`, `www/js/engine.js`, `www/js/render.js`, `www/js/app.js`) — **LumaLink 2.0**:
  - **5-Chapter Campaign** (100+ escalating stages up to `8×8` & `9×9` Hybrid Bosses every 10th level; `UNLOCK_ALL_FOR_TESTING: true` in `www/js/data.js` lets you jump to any stage freely during testing — flip to `false` for launch)
  - **40 mathematically verified Twist Boards** (10 Walls, 12 Bridges, 14 Hybrid, 4 Expert `8×8`/`9×9`) with filter pills
  - **7 Archive Levels** + real-time **Daily Calendar** with **Streak Freeze** shields
  - **60s Time Attack Blitz** (+10s per solve, combo counter & saved high score)
  - **Retention Hub**: Star Chests (every 15★), 3 Daily Quests, Crown (`👑`) par medals, Achievements, and unlockable **Themes (4)**, **Pipe Materials (4)**, & **Sound Packs (3)**
  - **Tactile Juice**: 10-color palettes + 10 colorblind symbols, rising pentatonic combo audio, wall-bump shake & red flash, tile ripples, magnetic snap, live isolated dead-end amber pulse, 2-step staged hints, Undo/Redo, double-tap single-pipe clear, and energy-pulse win celebrations
- `scripts/generate_twist_boards.js` & `scripts/sync_data.js` — Generator & sync tool for `data/twist_boards.json` → `www/js/data.js`
- `scripts/verify_boards.js` — Full validator covering 40 Twist Boards, 120 Campaign Stages, 7 Archive boards, 365 Dailies, save migration, Streak Freeze, Daily Quests, dead-end BFS, and HTML/CSS/JS audit
- `www/manifest.json` & `www/favicon.svg` — Web app manifest and vector icon
- `assets/app_icon_512x512.png` — Opaque **512×512 PNG** ready for Google Play Console (watermark-free)
- `assets/app_icon_1024x1024.png` — High-res **1024×1024 PNG** master icon
- `assets/adaptive_icon/` — Android 8+ launcher **background** & **foreground** layers (`432×432`, safe-zone padded)
- `assets/feature_graphic_1024x500.png` — Exact **1024×500 PNG** Play Store Feature Graphic with title & matching-color board
- `assets/feature_graphic_16x9.png` — Full 16:9 wide marketing banner
- `assets/promo_poster_9x16.png` — Vertical **1080×1920 PNG** Play Store promotional poster
- `data/twist_boards.json` — Standalone JSON of all 40 verified Wall, Bridge, Hybrid & Expert Twist Boards (synced with `www/js/data.js` via `node scripts/sync_data.js`)
- `scripts/bundle_ads.mjs` — One-command `esbuild` bundler that compiles `config_snippets/admob_integration.js` into `www/admob.bundle.js`
- `config_snippets/` — Copy-paste XML & JS snippets for Google AdMob (matched to Capacitor 7 + `@capacitor-community/admob@^7.0.0`)
- `docs/privacy-policy.html` — Ready-to-host Privacy Policy template (fill in bracketed placeholders)
- `docs/app-ads.txt` — Template `app-ads.txt` (replace publisher ID)
- `package.json` & `capacitor.config.json` — Starter Capacitor configuration

## Quick Start: Test & Verify Locally

Open `www/index.html` directly in any desktop or mobile browser—no server or build step required.

Run the automated board & logic check anytime:

```bash
node scripts/verify_boards.js
```

## Step-by-Step: Package with Capacitor & Upload to Google Play

### 1. Install Dependencies & Add Android

```bash
npm install
npx cap add android
npx cap sync
```

*(Important: Do NOT add a separate `play-services-ads` Gradle dependency—`@capacitor-community/admob` already bundles Google's Mobile Ads SDK.)*

### 2. Bundle & Wire `config_snippets/admob_integration.js`

Run the included bundler script to compile `config_snippets/admob_integration.js` (Capacitor 7 + `@capacitor-community/admob@^7.0.0`) into `www/admob.bundle.js`:

```bash
npm run bundle:ads
```

Then add `<script defer src="./admob.bundle.js"></script>` just before `</body>` in `www/index.html` and run `npx cap sync`. It is safe for browser testing too—it only calls `initLumaLinkAds()` when `Capacitor.isNativePlatform()` is true. When active on Android, it automatically:

- Measures `.bottom-nav` via `window.LumaLinkGameBridge.getBottomNavHeight()` so the native adaptive banner sits **above** the navigation bar with zero overlap
- Hides the HTML preview banner slot (`body.native-ads-active`)
- Gates rewarded hint grants on `RewardAdPluginEvents.Rewarded`
- Wires `showInterstitial()` (capped 1 per 3 wins) and `showPrivacyOptionsForm()` for GDPR/UMP settings

### 3. Configure AdMob IDs

1. Open `android/app/src/main/res/values/strings.xml` and paste `config_snippets/strings_admob_snippet.xml`.
2. Open `android/app/src/main/AndroidManifest.xml` and paste `config_snippets/AndroidManifest_admob_snippet.xml` inside `<application>`.
3. Update `config_snippets/admob_integration.js` and `strings.xml` with your **real** AdMob App ID and Ad Unit IDs (and set `initializeForTesting: false`) **only right before** building your Production AAB.
4. For paid **Remove Forced Ads**, integrate Google Play Billing (e.g., `@revenuecat/purchases-capacitor` or a Billing plugin) and call `removeBanner()` after purchase verification.

### 4. Build Signed Release AAB (Target API 36)

1. Run `npx cap open android` to open the project in Android Studio.
2. Confirm `targetSdk = 36` (Android 16) in `android/variables.gradle`.
3. Optionally replace Android launcher icons with `assets/adaptive_icon/`.
4. Test on a device or emulator:
   - Verify edge-to-edge system bar insets (status bar and gesture nav bar never overlap UI)
   - Verify the AdMob banner sits cleanly above `.bottom-nav`
   - Verify the Android hardware Back button pops modals/views properly
5. Go to **Build → Generate Signed Bundle / APK → Android App Bundle**, back up your `.jks` keystore safely, and build the **release** `.aab`.

### 5. Publish on Google Play Console

1. Host `docs/privacy-policy.html` (filled in) and `docs/app-ads.txt` (real publisher ID) on your domain.
2. Complete **App Content**: Privacy Policy URL, Ads = *Yes*, Data Safety form, Content Rating.
3. Upload `assets/app_icon_512x512.png`, `assets/feature_graphic_1024x500.png`, and your vertical screenshots (`assets/promo_poster_9x16.png` plus live gameplay captures).
4. Promote via **Internal testing** → **Closed testing** → **Production**.
