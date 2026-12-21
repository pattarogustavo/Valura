import { Platform } from 'react-native';
import Purchases, { LOG_LEVEL, type PurchasesPackage } from 'react-native-purchases';
import * as SubscriptionRepo from '../repositories/subscription.repository';
import i18n from '../i18n';
import type { Subscription, SubscriptionStatus } from '../types';

/**
 * SubscriptionService — the ONLY place in the app that should know about
 * RevenueCat or subscription/entitlement logic. UI code should call these
 * functions instead of touching `Purchases` or `subscription.status`
 * directly.
 *
 * Two data paths, on purpose:
 *  - STATUS (hasPremiumAccess, isTrialing, ...) is read from Supabase's
 *    `subscriptions` table, kept current by the RevenueCat webhook. This
 *    is the single source of truth shown across every device.
 *  - ACTIONS (startPurchase, restorePurchases, identifyUser) talk to the
 *    RevenueCat SDK directly, since those are inherently on-device/App
 *    Store operations. A successful purchase still flows back through
 *    the webhook to update Supabase, same as any other event.
 */

const ACTIVE_STATUSES: SubscriptionStatus[] = ['trialing', 'active', 'cancelled', 'billing_issue', 'grace_period'];
// Note: 'cancelled' still grants access — the user turned off auto-renew
// but already paid through `expires_at`. The expiry check below is what
// actually cuts off access once the paid period truly ends.

const REVENUECAT_ENTITLEMENT_ID = 'premium';

let configured = false;

// ─── SDK LIFECYCLE ──────────────────────────────────────────────────────────

/** Call once, as early as possible (root layout mount). No-ops safely if
 *  no API key is set yet (e.g. RevenueCat not configured in this build). */
export function configureSDK(): void {
  if (configured) return;

  const apiKey = Platform.select({
    ios:     process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
    default: undefined,
  });

  if (!apiKey) {
    if (__DEV__) {
      console.warn('[SubscriptionService] No RevenueCat API key set — purchases are disabled in this build.');
    }
    return;
  }

  // Never let a RevenueCat SDK issue (bad key, missing In-App Purchase
  // capability, etc.) crash the whole app — subscriptions degrade
  // gracefully instead. This also protects against calling native code
  // before it's fully ready if configureSDK() is ever invoked earlier
  // than expected in the app lifecycle.
  try {
    Purchases.configure({ apiKey });
    if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.DEBUG);
    configured = true;
  } catch (e) {
    if (__DEV__) console.warn('[SubscriptionService] configureSDK failed:', e);
  }
}

/**
 * Associates the Supabase user with a RevenueCat customer. Using the
 * Supabase user id as RevenueCat's App User ID keeps the two systems in
 * lockstep (the webhook receives this same id as `event.app_user_id`).
 */
export async function identifyUser(userId: string): Promise<void> {
  if (!configured) return;
  try {
    await Purchases.logIn(userId);
  } catch (e) {
    if (__DEV__) console.warn('[SubscriptionService] identifyUser failed:', e);
  }
}

/** Clears the RevenueCat identity on sign-out. */
export async function resetIdentity(): Promise<void> {
  if (!configured) return;
  try {
    await Purchases.logOut();
  } catch (e) {
    if (__DEV__) console.warn('[SubscriptionService] resetIdentity failed:', e);
  }
}

// ─── STATUS (read from Supabase) ───────────────────────────────────────────

export async function getSubscription(userId: string): Promise<Subscription | null> {
  const result = await SubscriptionRepo.getSubscription(userId);
  return result.ok ? result.data : null;
}

export function hasPremiumAccess(subscription: Subscription | null): boolean {
  if (!subscription) return false;
  if (!ACTIVE_STATUSES.includes(subscription.status)) return false;
  if (subscription.expires_at && new Date(subscription.expires_at).getTime() < Date.now()) {
    return false; // status hasn't caught up with expiry yet — fail closed
  }
  return true;
}

export function hasEntitlement(subscription: Subscription | null, entitlement: string): boolean {
  return hasPremiumAccess(subscription) && subscription?.entitlement === entitlement;
}

export function isTrialing(subscription: Subscription | null): boolean {
  return subscription?.status === 'trialing';
}

export function isExpired(subscription: Subscription | null): boolean {
  if (!subscription) return false;
  return subscription.status === 'expired'
    || (!!subscription.expires_at && new Date(subscription.expires_at).getTime() < Date.now());
}

export function willRenew(subscription: Subscription | null): boolean {
  return subscription?.will_renew ?? false;
}

// ─── PURCHASE ACTIONS (talk to RevenueCat directly) ────────────────────────

/**
 * The first available package in the current offering — e.g. to show its
 * real price on a "Subscribe" button before the user taps it. Returns
 * null before configureSDK() has a key, or if RevenueCat has no offering
 * configured yet (nothing to sell), rather than throwing.
 */
export async function getOfferingPackage(): Promise<PurchasesPackage | null> {
  if (!configured) return null;
  try {
    const offerings = await Purchases.getOfferings();
    return offerings.current?.availablePackages[0] ?? null;
  } catch (e) {
    if (__DEV__) console.warn('[SubscriptionService] getOfferingPackage failed:', e);
    return null;
  }
}

export async function startPurchase(productId?: string): Promise<{ ok: boolean; error?: string }> {
  if (!configured) {
    return { ok: false, error: i18n.t('subscriptionErrors.notConfigured') };
  }
  try {
    const offerings = await Purchases.getOfferings();
    const available = offerings.current?.availablePackages ?? [];
    const pkg = productId
      ? available.find(p => p.product.identifier === productId)
      : available[0];

    if (!pkg) {
      return { ok: false, error: i18n.t('subscriptionErrors.noPlans') };
    }

    await Purchases.purchasePackage(pkg);
    return { ok: true };
  } catch (e: any) {
    if (e?.userCancelled) return { ok: false, error: i18n.t('subscriptionErrors.purchaseCancelled') };
    return { ok: false, error: e?.message ?? i18n.t('subscriptionErrors.purchaseFailed') };
  }
}

export async function restorePurchases(): Promise<{ ok: boolean; error?: string }> {
  if (!configured) {
    return { ok: false, error: i18n.t('subscriptionErrors.notConfigured') };
  }
  try {
    const customerInfo = await Purchases.restorePurchases();
    const hasEntitlement = !!customerInfo.entitlements.active[REVENUECAT_ENTITLEMENT_ID];
    if (!hasEntitlement) {
      return { ok: false, error: i18n.t('subscriptionErrors.noPreviousPurchase') };
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? i18n.t('subscriptionErrors.restoreFailed') };
  }
}
