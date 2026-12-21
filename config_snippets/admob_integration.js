import {
  AdMob,
  BannerAdSize,
  BannerAdPosition,
  AdmobConsentStatus
} from '@capacitor-community/admob';

// Official Google Android test ad unit IDs (SWAP before Production!)
const TEST_BANNER_ID = 'ca-app-pub-3940256099942544/6300978111';
const TEST_REWARDED_ID = 'ca-app-pub-3940256099942544/5224354917';

export async function initLumaLinkAds() {
  let consentInfo = await AdMob.requestConsentInfo();
  if (consentInfo.status === AdmobConsentStatus.REQUIRED) {
    consentInfo = await AdMob.showConsentForm();
  }
  if (!consentInfo.canRequestAds) return;

  await AdMob.initialize();
  await AdMob.showBanner({
    adId: TEST_BANNER_ID,
    adSize: BannerAdSize.ADAPTIVE_BANNER,
    position: BannerAdPosition.BOTTOM_CENTER,
    margin: 0
  });
}

export async function showRewardedHintAd() {
  await AdMob.prepareRewardVideoAd({ adId: TEST_REWARDED_ID });
  return await AdMob.showRewardVideoAd();
}
