import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { OnboardingPalette } from '../constants/onboardingTheme';
import { LoadingStatus } from '../components/a11y/LoadingStatus';

WebBrowser.maybeCompleteAuthSession();

export default function OAuthRedirectScreen() {
  const { t } = useTranslation();
  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
    const t = setTimeout(() => {
      try {
        if (router.canDismiss()) {
          router.dismissAll();
        }
      } catch {
      }
      router.replace('/login');
    }, 1500);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={styles.container}>
      <LoadingStatus label={t('common.loading')} color={OnboardingPalette.navy} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: OnboardingPalette.background,
  },
});
