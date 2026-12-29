import '../i18n';
import '../services/sosBootstrap';
import { Stack, usePathname } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../context/AuthContext';
import { MedsProvider } from '../context/MedsContext';
import { DependentDisplayProvider } from '../context/DependentDisplayContext';
import { GoogleWebRedirectHandler } from '../components/auth/GoogleWebRedirectHandler';
import {
  ensureSosAlarmChannel,
  openSosAlarmFromColdStart,
  registerSosAlarmHandlers,
} from '../services/sosAlarmHandlers';
import { useAuth } from '../context/AuthContext';
import { getStoredRole } from '../services/sessionStorage';
import { enforcePushPermissionsOnResume } from '../services/pushPermissionGuard';
import { useTranslation } from 'react-i18next';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { parseSosPayload, presentSosAlarm } from '../services/presentSosAlarm';
import { routeIncomingPush } from '../services/incomingPushRouter';
import * as SystemUI from 'expo-system-ui';
import { Theme } from '../constants/theme';
import { ANDROID_NAV_BAR_COLOR } from '../utils/safeAreaInsets';
import { captureGoogleRedirectSync } from '../utils/googleWebRedirect';

WebBrowser.maybeCompleteAuthSession();
captureGoogleRedirectSync();

if (Platform.OS !== 'web') {
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data as Record<string, unknown> | undefined;
    const isSos = data?.type === 'sos';

    if (isSos) {
      const content = notification.request.content;
      const params = parseSosPayload(data);
      if (params) {
        presentSosAlarm({
          ...params,
          title:
            content.title ??
            (typeof data?.title === 'string' ? data.title : null) ??
            'SOS!',
          body:
            params.body ||
            content.body ||
            (typeof data?.body === 'string' ? data.body : '') ||
            '',
        });
      }
    } else {
      void routeIncomingPush(data);
    }

    return {
      shouldShowAlert: !isSos,
      shouldPlaySound: !isSos,
      shouldSetBadge: false,
      shouldShowBanner: !isSos,
      shouldShowList: !isSos,
    };
  },
});
}

function SosAlarmBootstrap() {
  useEffect(() => {
    const unsubscribe = registerSosAlarmHandlers();
    const timer = setTimeout(() => {
      void openSosAlarmFromColdStart();
    }, 400);

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void openSosAlarmFromColdStart();
      }
    });

    return () => {
      clearTimeout(timer);
      appStateSub.remove();
      unsubscribe();
    };
  }, []);
  return null;
}

function PushPermissionGuard() {
  const { isReady, userRole } = useAuth();
  const pathname = usePathname();
  const { t } = useTranslation();

  useEffect(() => {
    if (!isReady || Platform.OS === 'web') return;

    const check = async () => {
      const role = userRole ?? ((await getStoredRole()) as typeof userRole);
      await enforcePushPermissionsOnResume(pathname, role, {
        fsiTitle: t('notification.fsiTitle'),
        fsiMessage: t('notification.fsiMessage'),
        fsiOpenSettings: t('notification.fsiOpenSettings'),
        fsiLater: t('notification.fsiLater'),
      });
    };

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => sub.remove();
  }, [isReady, userRole, pathname, t]);

  return null;
}

function RootStack() {
  const reduceMotion = useReduceMotion();
  const motion = reduceMotion ? 'none' : 'slide_from_right';
  const fade = reduceMotion ? 'none' : 'fade';

  return (
      <Stack screenOptions={{ headerShown: false, animation: reduceMotion ? 'none' : 'default' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" options={{ animation: fade }} />
        <Stack.Screen name="consents" options={{ animation: motion }} />
        <Stack.Screen name="legal-terms" options={{ animation: motion }} />
        <Stack.Screen name="legal-privacy" options={{ animation: motion }} />
        <Stack.Screen
          name="legal-account-deletion"
          options={{ animation: motion }}
        />
        <Stack.Screen name="login" options={{ animation: motion }} />
        <Stack.Screen
          name="oauthredirect"
          options={{ animation: fade, headerShown: false }}
        />
        <Stack.Screen
          name="onboarding-name"
          options={{ animation: motion }}
        />
        <Stack.Screen name="role-selection" />
        <Stack.Screen
          name="profile-ready"
          options={{ animation: motion }}
        />
        <Stack.Screen
          name="notification"
          options={{ animation: motion }}
        />
        <Stack.Screen name="senior-type" />
        <Stack.Screen name="enter-pin" />
        <Stack.Screen name="notification-sound-settings" options={{ headerShown: false }} />
        <Stack.Screen
          name="sos-alarm"
          options={{ animation: fade, presentation: 'fullScreenModal', gestureEnabled: false }}
        />
        <Stack.Screen name="(caretaker)" />
        <Stack.Screen name="(dependent)" />
        <Stack.Screen name="(hybrid)" />
      </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = 'bApka';
    }
    if (Platform.OS === 'android') {
      void SystemUI.setBackgroundColorAsync(ANDROID_NAV_BAR_COLOR);
    } else {
      void SystemUI.setBackgroundColorAsync(Theme.colors.background);
    }
  }, []);

  return (
    <SafeAreaProvider>
    <GestureHandlerRootView
      style={{
        flex: 1,
        backgroundColor: Platform.OS === 'android' ? ANDROID_NAV_BAR_COLOR : Theme.colors.background,
      }}
    >
      <AuthProvider>
      <DependentDisplayProvider>
      <MedsProvider>
      <GoogleWebRedirectHandler />
      <PushPermissionGuard />
      <SosAlarmBootstrap />
      <RootStack />
      </MedsProvider>
      </DependentDisplayProvider>
    </AuthProvider>
    </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
