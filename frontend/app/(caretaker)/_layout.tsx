import { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LoadingStatus } from '../../components/a11y/LoadingStatus';
import { CaretakerLanguageSync } from '../../components/CaretakerLanguageSync';
import { useAuth } from '../../context/AuthContext';
import { getStoredRole, getStoredToken } from '../../services/sessionStorage';
import { resolvePostAuthRoute } from '../../services/postAuthRouting';
import { usersAPI } from '../../services/api';
import { Theme } from '../../constants/theme';

export default function CaretakerLayout() {
  const { userRole, isReady } = useAuth();
  const router = useRouter();
  const { t } = useTranslation();

  useEffect(() => {
    if (!isReady) return;

    let cancelled = false;

    const guard = async () => {
      const role = userRole ?? ((await getStoredRole()) as typeof userRole);
      if (role === 'CARETAKER' || role === 'HYBRID') return;

      const token = await getStoredToken();
      if (!token) {
        if (!cancelled) router.replace('/login');
        return;
      }

      let me = null;
      try {
        me = await usersAPI.getMe();
      } catch {
      }

      if (cancelled) return;

      const destination = await resolvePostAuthRoute(me, {
        storedRole: role,
        skipNotificationCheck: true,
      });
      router.replace(destination as Parameters<typeof router.replace>[0]);
    };

    void guard();
    return () => {
      cancelled = true;
    };
  }, [isReady, userRole, router]);

  if (!isReady || (userRole && userRole !== 'CARETAKER' && userRole !== 'HYBRID')) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Theme.colors.background }}>
        <LoadingStatus label={t('common.loading')} color={Theme.colors.primaryLimeDark} />
      </View>
    );
  }

  return (
    <>
      <CaretakerLanguageSync />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
