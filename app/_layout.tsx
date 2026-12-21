import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { ActivityIndicator, AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { CurrencyProvider } from '../src/context/CurrencyContext';
import { PrivacyProvider } from '../src/context/PrivacyContext';
import { useSubscription } from '../src/hooks/useSubscription';
import { theme } from '../src/theme';
import { configureSDK } from '../src/services/subscription.service';
import * as AdService from '../src/services/ad.service';
import { loadPersistedLanguage } from '../src/i18n';

// ─── AUTH GATE ────────────────────────────────────────────────────────────────
function RootNavigator() {
  const { user, loading, initialized } = useAuth();
  const { subscription } = useSubscription(user?.id ?? '');
  const router   = useRouter();
  const segments = useSegments();

  // IMPORTANT: configureSDK()/initAds() used to run at module load time
  // (before this component ever mounted, before the native bridge/app
  // delegate had necessarily finished setting up). That matched a crash
  // pattern we've hit before with other native modules — calling into
  // native code too early crashes the whole app with no JS-catchable
  // error. Now they only run once the app has actually mounted, and both
  // are wrapped in try/catch internally so an SDK issue (bad key, missing
  // capability, native module not yet linked in this build, etc.)
  // degrades gracefully instead of crashing.
  useEffect(() => {
    configureSDK();
    AdService.initAds();
    loadPersistedLanguage();
  }, []);

  // Show an interstitial (free users only) when the app is brought back
  // to the foreground — never on cold start (so the first thing anyone
  // sees is never an ad) and never mid-action, since this only fires on
  // an explicit background→active transition, not on every render.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        AdService.maybeShowInterstitial(subscription);
      }
    });
    return () => sub.remove();
  }, [subscription]);

  useEffect(() => {
    if (!initialized) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (user && inAuthGroup) {
      router.replace('/(app)');
    }
  }, [user, initialized, segments]);

  if (!initialized || loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg }}>
        <ActivityIndicator color={theme.gold} size="large" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(app)" />
    </Stack>
  );
}

// ─── ROOT LAYOUT ──────────────────────────────────────────────────────────────
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <CurrencyProvider>
            <PrivacyProvider>
              <RootNavigator />
            </PrivacyProvider>
          </CurrencyProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
