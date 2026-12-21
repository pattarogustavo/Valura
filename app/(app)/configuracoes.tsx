import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, Linking, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../src/context/AuthContext';
import { useCurrency } from '../../src/context/CurrencyContext';
import type { PurchasesPackage } from 'react-native-purchases';
import { useSubscription } from '../../src/hooks/useSubscription';
import * as SubscriptionService from '../../src/services/subscription.service';
import { theme } from '../../src/theme';
import { ChevronRightIcon } from '../../src/components/Icons';
import { CurrencyPickerModal } from '../../src/components/CurrencyPickerModal';
import { CURRENCY_BY_CODE } from '../../src/constants/currencies';
import {
  SUPPORTED_LANGUAGES, LOCALE_TAG_BY_LANGUAGE,
  getCurrentLanguage, setLanguage, type SupportedLanguage,
} from '../../src/i18n';

function formatDate(iso: string | null, localeTag: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(localeTag, { day: '2-digit', month: 'long', year: 'numeric' });
}

export default function ConfiguracoesScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut, updatePassword, deleteAccount } = useAuth();
  const { displayCurrency, setDisplayCurrency } = useCurrency();
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const { subscription, loading: subLoading, hasPremiumAccess, refresh: refreshSub } = useSubscription(user?.id ?? '');
  const [offeringPkg, setOfferingPkg] = useState<PurchasesPackage | null>(null);
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    if (hasPremiumAccess) return;
    SubscriptionService.getOfferingPackage().then(setOfferingPkg);
  }, [hasPremiumAccess]);

  const STATUS_LABEL: Record<string, string> = {
    none: t('settings.statuses.none'),
    trialing: t('settings.statuses.trialing'),
    active: t('settings.statuses.active'),
    expired: t('settings.statuses.expired'),
    cancelled: t('settings.statuses.cancelled'),
    billing_issue: t('settings.statuses.billing_issue'),
    grace_period: t('settings.statuses.grace_period'),
  };

  const currentLanguage = getCurrentLanguage();
  const [changingLanguage, setChangingLanguage] = useState(false);

  const handleSelectLanguage = async (lang: SupportedLanguage) => {
    if (lang === currentLanguage) { setChangingLanguage(false); return; }
    setChangingLanguage(false);
    await setLanguage(lang);
  };

  const [changingPw, setChangingPw] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState(false);

  const [deleting, setDeleting] = useState(false);

  const initials = (user?.profile?.display_name ?? user?.email ?? '?')
    .trim()
    .split(' ')
    .map(p => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleChangePassword = async () => {
    setPwError('');
    if (newPassword.length < 6) { setPwError(t('settings.errorPasswordTooShort')); return; }
    if (newPassword !== confirmPassword) { setPwError(t('settings.errorPasswordMismatch')); return; }
    setPwSaving(true);
    const res = await updatePassword(newPassword);
    setPwSaving(false);
    if (res.error) { setPwError(res.error); return; }
    setPwSuccess(true);
    setNewPassword('');
    setConfirmPassword('');
    setTimeout(() => { setChangingPw(false); setPwSuccess(false); }, 1500);
  };

  const handleSubscribe = async () => {
    setSubscribing(true);
    const res = await SubscriptionService.startPurchase(offeringPkg?.product.identifier);
    setSubscribing(false);
    if (!res.ok) {
      if (res.error) Alert.alert(t('settings.subscribeTitle'), res.error);
      return;
    }
    refreshSub();
  };

  const handleRestorePurchases = async () => {
    const res = await SubscriptionService.restorePurchases();
    if (!res.ok) Alert.alert(t('settings.restoreTitle'), res.error ?? t('subscriptionErrors.restoreFailed'));
  };

  const handleManageSubscription = () => {
    if (Platform.OS === 'ios') {
      Linking.openURL('itms-apps://apps.apple.com/account/subscriptions');
    }
  };

  const handleSignOut = () => {
    Alert.alert(t('settings.signOutTitle'), t('settings.signOutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.signOut'), style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      t('settings.deleteAccountTitle'),
      t('settings.deleteAccountConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.deleteAccount'),
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            const res = await deleteAccount();
            setDeleting(false);
            if (res.error) Alert.alert(t('common.error'), res.error);
            // On success, AuthContext clears the user and the root layout
            // redirects to login automatically.
          },
        },
      ]
    );
  };

  return (
    <ScrollView style={s.scroll} contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 60 }}>
      <View style={s.headerRow}>
        <Text style={s.title}>{t('settings.title')}</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={s.close}>{t('common.close')}</Text>
        </TouchableOpacity>
      </View>

      {/* ── Profile ── */}
      <View style={s.profileCard}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.profileName}>{user?.profile?.display_name ?? t('settings.guestUser')}</Text>
          <Text style={s.profileEmail}>{user?.email}</Text>
        </View>
      </View>

      {/* ── Subscription ── */}
      <Text style={s.sectionTitle}>{t('settings.subscription')}</Text>
      <View style={s.card}>
        {subLoading ? (
          <ActivityIndicator color={theme.gold} />
        ) : (
          <>
            <View style={s.subRow}>
              <Text style={s.subLabel}>{t('settings.status')}</Text>
              <View style={[s.subBadge, hasPremiumAccess && s.subBadgeActive]}>
                <Text style={[s.subBadgeText, hasPremiumAccess && s.subBadgeTextActive]}>
                  {STATUS_LABEL[subscription?.status ?? 'none']}
                </Text>
              </View>
            </View>
            {subscription?.expires_at && (
              <View style={s.subRow}>
                <Text style={s.subLabel}>
                  {subscription.will_renew ? t('settings.renewsOn') : t('settings.expiresOn')}
                </Text>
                <Text style={s.subValue}>{formatDate(subscription.expires_at, LOCALE_TAG_BY_LANGUAGE[currentLanguage])}</Text>
              </View>
            )}

            {!hasPremiumAccess && (
              <>
                <TouchableOpacity
                  style={s.subscribeBtn}
                  onPress={handleSubscribe}
                  disabled={subscribing}
                >
                  {subscribing ? (
                    <ActivityIndicator color={theme.bg} />
                  ) : (
                    <Text style={s.subscribeBtnText}>
                      {offeringPkg
                        ? t('settings.subscribeWithPrice', { price: offeringPkg.product.priceString })
                        : t('settings.subscribe')}
                    </Text>
                  )}
                </TouchableOpacity>
                <Text style={s.subscribeHint}>{t('settings.subscribeHint')}</Text>
              </>
            )}
          </>
        )}

        <View style={s.divider} />

        <TouchableOpacity style={s.row} onPress={handleRestorePurchases}>
          <Text style={s.rowLabel}>{t('settings.restorePurchases')}</Text>
          <ChevronRightIcon size={14} color={theme.textTer} />
        </TouchableOpacity>

        {Platform.OS === 'ios' && (
          <TouchableOpacity style={s.row} onPress={handleManageSubscription}>
            <Text style={s.rowLabel}>{t('settings.manageSubscription')}</Text>
            <ChevronRightIcon size={14} color={theme.textTer} />
          </TouchableOpacity>
        )}
      </View>

      {/* ── Preferences ── */}
      <Text style={s.sectionTitle}>{t('settings.preferences')}</Text>
      <View style={s.card}>
        <TouchableOpacity style={s.row} onPress={() => setChangingLanguage(v => !v)}>
          <Text style={s.rowLabel}>{t('settings.language')}</Text>
          <Text style={{ color: theme.textSec, fontSize: 13, fontWeight: '600' }}>
            {t(`languages.${currentLanguage}`)}
          </Text>
        </TouchableOpacity>
        {changingLanguage && (
          <View style={{ marginTop: 4 }}>
            {SUPPORTED_LANGUAGES.map(lang => (
              <TouchableOpacity
                key={lang}
                style={s.langRow}
                onPress={() => handleSelectLanguage(lang)}
              >
                <Text style={[s.langLabel, lang === currentLanguage && s.langLabelActive]}>
                  {t(`languages.${lang}`)}
                </Text>
                {lang === currentLanguage && <Text style={s.langCheck}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={s.divider} />

        <TouchableOpacity style={s.row} onPress={() => setPickingCurrency(true)}>
          <View>
            <Text style={s.rowLabel}>{t('settings.displayCurrency')}</Text>
            <Text style={s.rowHint}>{t('settings.displayCurrencyHint')}</Text>
          </View>
          <Text style={{ color: theme.textSec, fontSize: 13, fontWeight: '600' }}>
            {CURRENCY_BY_CODE[displayCurrency]?.symbol ?? displayCurrency} {displayCurrency}
          </Text>
        </TouchableOpacity>
      </View>

      <CurrencyPickerModal
        visible={pickingCurrency}
        value={displayCurrency}
        onSelect={setDisplayCurrency}
        onClose={() => setPickingCurrency(false)}
        title={t('settings.displayCurrency')}
      />

      {/* ── Security ── */}
      <Text style={s.sectionTitle}>{t('settings.security')}</Text>
      <View style={s.card}>
        {!changingPw ? (
          <TouchableOpacity style={s.row} onPress={() => setChangingPw(true)}>
            <Text style={s.rowLabel}>{t('settings.changePassword')}</Text>
            <ChevronRightIcon size={14} color={theme.textTer} />
          </TouchableOpacity>
        ) : (
          <View style={{ gap: 10 }}>
            {!!pwError && <Text style={s.pwError}>{pwError}</Text>}
            {pwSuccess ? (
              <Text style={s.pwSuccess}>{t('settings.passwordChangedSuccess')}</Text>
            ) : (
              <>
                <TextInput
                  style={s.input}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder={t('settings.newPasswordPlaceholder')}
                  placeholderTextColor={theme.textTer}
                  secureTextEntry
                  autoCapitalize="none"
                />
                <TextInput
                  style={s.input}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder={t('settings.confirmNewPasswordPlaceholder')}
                  placeholderTextColor={theme.textTer}
                  secureTextEntry
                  autoCapitalize="none"
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[s.smallBtn, { flex: 1 }]}
                    onPress={() => { setChangingPw(false); setPwError(''); setNewPassword(''); setConfirmPassword(''); }}
                  >
                    <Text style={s.smallBtnTextSecondary}>{t('common.cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.smallBtn, s.smallBtnPrimary, { flex: 1 }]}
                    onPress={handleChangePassword}
                    disabled={pwSaving}
                  >
                    {pwSaving
                      ? <ActivityIndicator color={theme.bg} size="small" />
                      : <Text style={s.smallBtnText}>{t('common.save')}</Text>}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        )}
      </View>

      {/* ── Session ── */}
      <View style={s.card}>
        <TouchableOpacity style={s.row} onPress={handleSignOut}>
          <Text style={s.rowLabel}>{t('settings.signOut')}</Text>
        </TouchableOpacity>
      </View>

      {/* ── Danger zone ── */}
      <Text style={s.sectionTitle}>{t('settings.dangerZone')}</Text>
      <View style={s.card}>
        <TouchableOpacity style={s.row} onPress={handleDeleteAccount} disabled={deleting}>
          {deleting
            ? <ActivityIndicator color={theme.danger} size="small" />
            : <Text style={s.dangerLabel}>{t('settings.deleteAccount')}</Text>}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: theme.bg, paddingHorizontal: 20 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 22, fontWeight: '800', color: theme.white, letterSpacing: -0.4 },
  close: { fontSize: 14, color: theme.gold, fontWeight: '600' },
  profileCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border,
    padding: 16, marginBottom: 20,
  },
  avatar: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: theme.goldSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '800', color: theme.gold },
  profileName: { fontSize: 16, fontWeight: '700', color: theme.white },
  profileEmail: { fontSize: 12, color: theme.textSec, marginTop: 2 },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: theme.textSec, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8, marginTop: 4 },
  card: {
    backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1, borderColor: theme.border,
    padding: 14, marginBottom: 20, gap: 4,
  },
  subRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  subLabel: { fontSize: 13, color: theme.textSec },
  subValue: { fontSize: 13, color: theme.white, fontWeight: '600' },
  subBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)' },
  subBadgeActive: { backgroundColor: theme.goldSoft },
  subBadgeText: { fontSize: 12, fontWeight: '700', color: theme.textSec },
  subBadgeTextActive: { color: theme.gold },
  subscribeBtn: {
    marginTop: 10, backgroundColor: theme.gold, borderRadius: 10,
    paddingVertical: 12, alignItems: 'center', justifyContent: 'center',
  },
  subscribeBtnText: { fontSize: 14, fontWeight: '800', color: theme.bg },
  subscribeHint: { fontSize: 11, color: theme.textSec, marginTop: 8, textAlign: 'center' },
  divider: { height: 1, backgroundColor: theme.border, marginVertical: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  rowLabel: { fontSize: 14, fontWeight: '600', color: theme.white },
  rowHint: { fontSize: 11, color: theme.textTer, marginTop: 2, maxWidth: 200 },
  langRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, paddingLeft: 8 },
  langLabel: { fontSize: 14, fontWeight: '600', color: theme.textSec },
  langLabelActive: { color: theme.gold },
  langCheck: { fontSize: 14, fontWeight: '800', color: theme.gold },
  dangerLabel: { fontSize: 14, fontWeight: '600', color: theme.danger },
  input: {
    borderWidth: 1, borderColor: theme.border, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 11, fontSize: 14,
    color: theme.inputText, backgroundColor: theme.inputBg,
  },
  pwError: { fontSize: 12, color: theme.danger },
  pwSuccess: { fontSize: 13, color: theme.income, fontWeight: '600', textAlign: 'center', paddingVertical: 8 },
  smallBtn: { paddingVertical: 11, borderRadius: 10, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  smallBtnPrimary: { backgroundColor: theme.gold },
  smallBtnText: { fontSize: 13, fontWeight: '700', color: theme.bg },
  smallBtnTextSecondary: { fontSize: 13, fontWeight: '700', color: theme.textSec },
});
