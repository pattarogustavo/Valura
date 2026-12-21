import { Platform } from 'react-native';
import mobileAds, {
  InterstitialAd,
  AdEventType,
  MaxAdContentRating,
  TestIds,
} from 'react-native-google-mobile-ads';
import { requestTrackingPermissionsAsync } from 'expo-tracking-transparency';
import * as SubscriptionService from './subscription.service';
import type { Subscription } from '../types';

/**
 * AdService — the ONLY place in the app that talks to the AdMob SDK.
 * Interstitial-only, by design: free users occasionally see a full-screen
 * ad when they bring the app back to the foreground; premium users never
 * see one. Nothing else in the app should import
 * `react-native-google-mobile-ads` directly.
 *
 * NOTE ON AD UNIT IDS: these env vars are unset until a real AdMob app +
 * interstitial ad unit are created in the AdMob console, so this falls
 * back to Google's official TEST ad unit IDs — safe to ship (they always
 * serve a clearly-labelled test ad, never real ones, so there's no risk
 * of policy violation or earning disallowed test-traffic revenue), but
 * it means ads won't actually be monetized until those env vars are set
 * to real ad unit IDs and the iOS/Android AdMob App IDs in app.json are
 * swapped from the shared Google test app IDs to your own.
 */

const COOLDOWN_MS = 5 * 60 * 1000; // show at most one interstitial every 5 minutes
const RETRY_AFTER_ERROR_MS = 60 * 1000;

const INTERSTITIAL_UNIT_ID: string = Platform.select({
  ios: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS_ID,
  android: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID_ID,
  default: undefined,
}) || TestIds.INTERSTITIAL;

let initialized = false;
let interstitial: InterstitialAd | null = null;
let interstitialReady = false;
let lastShownAt = 0;

export function shouldShowAds(subscription: Subscription | null): boolean {
  return !SubscriptionService.hasPremiumAccess(subscription);
}

function loadInterstitial(): void {
  interstitialReady = false;
  const ad = InterstitialAd.createForAdRequest(INTERSTITIAL_UNIT_ID);
  interstitial = ad;

  const unsubLoaded = ad.addAdEventListener(AdEventType.LOADED, () => {
    interstitialReady = true;
  });
  const unsubClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
    unsubLoaded();
    unsubClosed();
    unsubError();
    loadInterstitial(); // preload the next one right away
  });
  const unsubError = ad.addAdEventListener(AdEventType.ERROR, (err) => {
    unsubLoaded();
    unsubClosed();
    unsubError();
    if (__DEV__) console.warn('[AdService] interstitial failed to load:', err);
    setTimeout(loadInterstitial, RETRY_AFTER_ERROR_MS);
  });

  ad.load();
}

/**
 * Call once, as early as possible (root layout mount) — mirrors
 * SubscriptionService.configureSDK()'s pattern: never let an SDK issue
 * (native module missing in this build, bad config, no network) crash
 * the app; ads just silently don't show.
 */
export async function initAds(): Promise<void> {
  if (initialized) return;
  try {
    // Ask for App Tracking Transparency before initializing — AdMob reads
    // this to decide personalized vs. non-personalized ads. Declining is
    // fine; ads still work (just less targeted), so no need to branch on
    // the result here.
    if (Platform.OS === 'ios') {
      await requestTrackingPermissionsAsync().catch(() => {});
    }

    await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.G });
    await mobileAds().initialize();
    initialized = true;
    loadInterstitial();
  } catch (e) {
    if (__DEV__) console.warn('[AdService] initAds failed:', e);
  }
}

/**
 * Shows the preloaded interstitial if — and only if — one is ready, the
 * user isn't premium, and the cooldown has elapsed since the last one.
 * Meant to be called on app-foreground (see app/_layout.tsx), never on a
 * cold start (so the very first thing a user sees is never an ad) and
 * never in the middle of an in-progress action like adding a transaction.
 *
 * Every check here fails silently rather than waiting — an interstitial
 * must never delay or block the app itself.
 */
export function maybeShowInterstitial(subscription: Subscription | null): void {
  if (!initialized || !interstitial || !interstitialReady) return;
  if (!shouldShowAds(subscription)) return;
  if (Date.now() - lastShownAt < COOLDOWN_MS) return;

  lastShownAt = Date.now();
  interstitial.show().catch(() => {});
}
