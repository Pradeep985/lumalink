import {
  AdMob,
  BannerAdSize,
  BannerAdPosition,
  BannerAdPluginEvents,
  AdmobConsentStatus,
  RewardAdPluginEvents
} from '@capacitor-community/admob';

/**
 * TODO(PRODUCTION): Replace these official Google Android TEST ad unit IDs
 * with your real AdMob unit IDs right before building your Production AAB.
 */
const AD_UNITS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
  interstitial: 'ca-app-pub-3940256099942544/1033173712'
};

let bannerVisible = false;
let initialized = false;
let consentInfo = null;

function getBridge() {
  return window.LumaLinkGameBridge || null;
}

/**
 * Initialize UMP privacy consent, AdMob SDK, and wire window.LumaLinkAds
 * so www/index.html calls real native ads when bundled inside Capacitor.
 */
export async function initLumaLinkAds() {
  try {
    consentInfo = await AdMob.requestConsentInfo();
    if (consentInfo.isConsentFormAvailable && consentInfo.status === AdmobConsentStatus.REQUIRED) {
      consentInfo = await AdMob.showConsentForm();
    }
    if (!consentInfo.canRequestAds) {
      return;
    }

    await AdMob.initialize({ initializeForTesting: true });
    initialized = true;

    const bridge = getBridge();

    // Dynamically reserve exact space for the native banner so .bottom-nav is NEVER covered
    await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
      const h = size && typeof size.height === 'number' ? size.height : 0;
      if (bridge && typeof bridge.setNativeBannerHeight === 'function') {
        bridge.setNativeBannerHeight(h > 0 ? h : 0);
      }
    });
    await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => {
      if (bridge && typeof bridge.setNativeBannerHeight === 'function') {
        bridge.setNativeBannerHeight(0);
      }
    });

    // Expose native hooks to www/index.html
    window.LumaLinkAds = {
      setBannerVisible: (visible) => (visible ? showBanner() : hideBanner()),
      showRewarded: (hintAmount) => showRewardedHintAd(hintAmount),
      showInterstitial: () => showInterstitialAd(),
      showPrivacyOptions: () => showPrivacyOptionsForm()
    };

    if (bridge && typeof bridge.setNativeAdsActive === 'function') {
      bridge.setNativeAdsActive(true);
    }

    await showBanner();
  } catch (err) {
    console.warn('[LumaLinkAds] Init failed (offline or non-native env):', err);
  }
}

export async function showBanner() {
  if (!initialized) return;
  const bridge = getBridge();
  try {
    // Anchor banner flush at the very bottom; CSS --native-banner-h pushes .bottom-nav cleanly above it
    await AdMob.showBanner({
      adId: AD_UNITS.banner,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0
    });
    bannerVisible = true;
    // Immediate safe reserve (standard 60dp adaptive banner) until SizeChanged reports exact height
    if (bridge && typeof bridge.setNativeBannerHeight === 'function') {
      bridge.setNativeBannerHeight(60);
    }
  } catch (err) {
    console.warn('[LumaLinkAds] showBanner failed:', err);
    if (bridge && typeof bridge.setNativeBannerHeight === 'function') {
      bridge.setNativeBannerHeight(0);
    }
  }
}

export async function hideBanner() {
  if (!initialized || !bannerVisible) return;
  const bridge = getBridge();
  try {
    await AdMob.hideBanner();
    bannerVisible = false;
    if (bridge && typeof bridge.setNativeBannerHeight === 'function') {
      bridge.setNativeBannerHeight(0);
    }
  } catch (err) {
    console.warn('[LumaLinkAds] hideBanner failed:', err);
  }
}

export async function removeBanner() {
  if (!initialized) return;
  const bridge = getBridge();
  try {
    await AdMob.removeBanner();
    bannerVisible = false;
    if (bridge && typeof bridge.setNativeBannerHeight === 'function') {
      bridge.setNativeBannerHeight(0);
    }
  } catch (err) {
    console.warn('[LumaLinkAds] removeBanner failed:', err);
  }
}

export async function showRewardedHintAd(hintAmount = 1) {
  const bridge = getBridge();
  if (!initialized) {
    if (bridge) bridge.showToast('Ads unavailable right now. Please try again later.');
    return false;
  }

  let rewarded = false;
  let listenerHandle = null;
  try {
    listenerHandle = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
      rewarded = true;
    });
    await AdMob.prepareRewardVideoAd({ adId: AD_UNITS.rewarded });
    const item = await AdMob.showRewardVideoAd();
    if (rewarded || (item && typeof item.amount === 'number' && item.amount > 0)) {
      if (bridge) bridge.grantHints(hintAmount);
      return true;
    }
    if (bridge) bridge.showToast('Ad closed before reward completed.');
    return false;
  } catch (err) {
    console.warn('[LumaLinkAds] Rewarded ad failed or dismissed:', err);
    if (bridge) bridge.showToast('Could not load rewarded ad.');
    return false;
  } finally {
    if (listenerHandle && typeof listenerHandle.remove === 'function') {
      await listenerHandle.remove();
    }
  }
}

export async function showInterstitialAd() {
  if (!initialized) return false;
  try {
    await AdMob.prepareInterstitial({ adId: AD_UNITS.interstitial });
    await AdMob.showInterstitial();
    return true;
  } catch (err) {
    console.warn('[LumaLinkAds] Interstitial failed:', err);
    return false;
  }
}

export async function showPrivacyOptionsForm() {
  const bridge = getBridge();
  try {
    const info = await AdMob.requestConsentInfo();
    if (info.privacyOptionsRequirementStatus === 'REQUIRED') {
      await AdMob.showPrivacyOptionsForm();
    } else if (bridge) {
      bridge.showToast('No privacy changes required for your region.');
    }
  } catch (err) {
    console.warn('[LumaLinkAds] Privacy options error:', err);
    if (bridge) bridge.showToast('Privacy options unavailable offline.');
  }
}
