import {
  AdMob,
  BannerAdSize,
  BannerAdPosition,
  AdmobConsentStatus,
  PrivacyOptionsRequirementStatus,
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
    const bottomMargin = bridge && typeof bridge.getBottomNavHeight === 'function'
      ? bridge.getBottomNavHeight()
      : 76;

    // Expose native hooks to www/index.html
    window.LumaLinkAds = {
      setBannerVisible: (visible) => (visible ? showBanner(bottomMargin) : hideBanner()),
      showRewarded: (hintAmount) => showRewardedHintAd(hintAmount),
      showInterstitial: () => showInterstitialAd(),
      showPrivacyOptions: () => showPrivacyOptionsForm()
    };

    if (bridge && typeof bridge.setNativeAdsActive === 'function') {
      bridge.setNativeAdsActive(true);
    }

    await showBanner(bottomMargin);
  } catch (err) {
    console.warn('[LumaLinkAds] Init failed (offline or non-native env):', err);
  }
}

export async function showBanner(bottomMarginPx = 76) {
  if (!initialized) return;
  try {
    await AdMob.showBanner({
      adId: AD_UNITS.banner,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: bottomMarginPx
    });
    bannerVisible = true;
  } catch (err) {
    console.warn('[LumaLinkAds] showBanner failed:', err);
  }
}

export async function hideBanner() {
  if (!initialized || !bannerVisible) return;
  try {
    await AdMob.hideBanner();
    bannerVisible = false;
  } catch (err) {
    console.warn('[LumaLinkAds] hideBanner failed:', err);
  }
}

export async function removeBanner() {
  if (!initialized) return;
  try {
    await AdMob.removeBanner();
    bannerVisible = false;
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
    if (info.privacyOptionsRequirementStatus === PrivacyOptionsRequirementStatus.REQUIRED) {
      await AdMob.showPrivacyOptionsForm();
    } else if (bridge) {
      bridge.showToast('No privacy changes required for your region.');
    }
  } catch (err) {
    console.warn('[LumaLinkAds] Privacy options error:', err);
    if (bridge) bridge.showToast('Privacy options unavailable offline.');
  }
}
