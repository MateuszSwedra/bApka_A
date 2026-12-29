import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Platform, Alert , ScrollView } from 'react-native';
import { LoadingStatus } from '../components/a11y/LoadingStatus';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { Theme } from '../constants/theme';
import { OnboardingPalette } from '../constants/onboardingTheme';
import { useAuth } from '../context/AuthContext';
import { usersAPI } from '../services/api';
import * as SecureStore from 'expo-secure-store';
import { setRequiresCaretakerPairing } from '../services/caretakerPairingState';
import { useTranslation } from 'react-i18next';
import { useScreenBottomPadding } from '../utils/safeAreaInsets';
import { useTextScale } from '../hooks/useTextScale';

export default function SeniorTypeScreen() {
  const { t } = useTranslation();
  const { largeText } = useTextScale();
  const { loginFake, setUserSession } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const bottomPadding = useScreenBottomPadding(Theme.spacing.l);

  const handleWithCaretaker = async () => {
    await setRequiresCaretakerPairing(true);
    router.replace('/profile-ready');
  };

  const handleIndependent = async () => {
    await setRequiresCaretakerPairing(false);
    setIsLoading(true);
    try {
      await usersAPI.updateRole('HYBRID');
      
      let token = null;
      if (Platform.OS === 'web') {
        token = localStorage.getItem('userToken');
      } else {
        token = await SecureStore.getItemAsync('userToken');
      }

      if (token) {
        await setUserSession(token, 'HYBRID');
      } else {
        loginFake('HYBRID');
      }

      router.replace('/profile-ready');
    } catch (e) {
      if (Platform.OS === 'web') {
        window.alert(`${t('common.error')}: ${t('seniorType.errorUpdate')}`);
      } else {
        Alert.alert(t('common.error'), t('seniorType.errorUpdate'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.container, { paddingBottom: bottomPadding }]}>
      <View style={styles.header}>
        <MaterialIcons name="settings-accessibility" size={64} color={OnboardingPalette.orange} />
        <Text accessibilityRole="header" style={styles.title}>{t('seniorType.title')}</Text>
        <Text style={styles.subtitle}>{t('seniorType.subtitle')}</Text>
      </View>
      
      {isLoading ? (
        <LoadingStatus label={t('common.loading')} color={OnboardingPalette.orange} style={{ marginTop: 40 }} />
      ) : (
        <View style={styles.cardsContainer}>
          <Pressable 
            style={({ pressed }) => [styles.card, largeText && styles.cardStacked, pressed && styles.cardPressed]}
            onPress={() => void handleWithCaretaker()}
            accessibilityRole="button"
            accessibilityLabel={`${t('seniorType.withCaretaker.title')}. ${t('seniorType.withCaretaker.desc')}`}
          >
            <View style={[styles.iconWrapper, { backgroundColor: OnboardingPalette.background }]}>
              <MaterialIcons name="group" size={40} color={OnboardingPalette.navy} />
            </View>
            <View style={largeText ? styles.cardContentStacked : styles.cardContent}>
              <Text style={styles.cardTitle}>{t('seniorType.withCaretaker.title')}</Text>
              <Text style={styles.cardDescription}>{t('seniorType.withCaretaker.desc')}</Text>
            </View>
            {largeText ? null : (
              <MaterialIcons name="chevron-right" size={28} color={OnboardingPalette.textSecondary} />
            )}
          </Pressable>

          <Pressable 
            style={({ pressed }) => [styles.card, largeText && styles.cardStacked, pressed && styles.cardPressed, styles.cardIndependent]}
            onPress={handleIndependent}
            accessibilityRole="button"
            accessibilityLabel={`${t('seniorType.independent.title')}. ${t('seniorType.independent.desc')}`}
          >
            <View style={[styles.iconWrapper, { backgroundColor: OnboardingPalette.background }]}>
              <MaterialIcons name="person" size={40} color={OnboardingPalette.orange} />
            </View>
            <View style={largeText ? styles.cardContentStacked : styles.cardContent}>
              <Text style={styles.cardTitle}>{t('seniorType.independent.title')}</Text>
              <Text style={styles.cardDescription}>{t('seniorType.independent.desc')}</Text>
            </View>
            {largeText ? null : (
              <MaterialIcons name="chevron-right" size={28} color={OnboardingPalette.textSecondary} />
            )}
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: OnboardingPalette.background,
  },
  container: {
    flexGrow: 1,
    padding: Theme.spacing.l,
    backgroundColor: OnboardingPalette.background,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: Theme.spacing.xxl,
  },
  title: {
    fontSize: Theme.typography.largeTitle,
    fontWeight: 'bold',
    color: OnboardingPalette.textPrimary,
    marginTop: Theme.spacing.m,
    marginBottom: Theme.spacing.xs,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: Theme.typography.body,
    color: OnboardingPalette.textPrimary,
    textAlign: 'center',
  },
  cardsContainer: {
    gap: Theme.spacing.l,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: OnboardingPalette.surface,
    padding: Theme.spacing.l,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 2,
    borderColor: OnboardingPalette.navy,
    shadowColor: Theme.colors.shadowNeutral,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardIndependent: {
    borderColor: OnboardingPalette.orange,
  },
  cardPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  iconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Theme.colors.shadowNeutral,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 1,
  },
  cardStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: Theme.spacing.s,
  },
  cardContentStacked: {
    width: '100%',
  },
  cardContent: {
    flex: 1,
    marginLeft: Theme.spacing.m,
    marginRight: Theme.spacing.s,
  },
  cardTitle: {
    fontSize: Theme.typography.title,
    fontWeight: 'bold',
    color: OnboardingPalette.textPrimary,
    marginBottom: Theme.spacing.xs,
  },
  cardDescription: {
    fontSize: Theme.typography.small,
    color: OnboardingPalette.textPrimary,
    lineHeight: 20,
  }
});
