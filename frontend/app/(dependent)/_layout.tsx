import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { usersAPI } from '../../services/api';
import { dependentNeedsCaretakerPin, type MeProfile } from '../../services/postAuthRouting';
import { Theme } from '../../constants/theme';
import { LoadingStatus } from '../../components/a11y/LoadingStatus';

export default function DependentLayout() {
  const { t } = useTranslation();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void usersAPI
      .getMe()
      .then(me => {
        if (cancelled) return;
        const profile = me as MeProfile;
        if (dependentNeedsCaretakerPin(profile, profile.role ?? 'DEPENDENT')) {
          router.replace('/enter-pin');
          return;
        }
        setAllowed(true);
      })
      .catch(() => {
        if (cancelled) return;
        router.replace('/enter-pin');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!allowed) {
    return (
      <View style={styles.loading}>
        <LoadingStatus label={t('common.loading')} color={Theme.colors.primaryLimeDark} />
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Theme.colors.background,
  },
});
