import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, Pressable, Platform , ScrollView } from 'react-native';
import { LoadingStatus } from '../components/a11y/LoadingStatus';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { Theme } from '../constants/theme';
import { OnboardingPalette } from '../constants/onboardingTheme';
import { useAuth } from '../context/AuthContext';
import { usersAPI } from '../services/api';
import * as SecureStore from 'expo-secure-store';
import { useTranslation } from 'react-i18next';
import { useScreenBottomPadding } from '../utils/safeAreaInsets';
import { useTextScale } from '../hooks/useTextScale';
import { phoneIntactWordsStyle } from '../utils/phoneText';

export default function RoleSelectionScreen() {
  const { t } = useTranslation();
  const { largeText } = useTextScale();
  const { loginFake, setUserSession } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const bottomPadding = useScreenBottomPadding(Theme.spacing.l);

  const updateAndNavigate = async (role: 'CARETAKER' | 'DEPENDENT') => {
    setIsLoading(true);
    try {
      const updated = await usersAPI.updateRole(role);
      if (updated && updated.roleSelected === false) {
        throw new Error(t('role.errorUpdate'));
      }

      let token = null;
      if (Platform.OS === 'web') {
        token = localStorage.getItem('userToken');
      } else {
        token = await SecureStore.getItemAsync('userToken');
      }

      if (token) {
        await setUserSession(token, role);
      } else {
        loginFake(role);
      }

      if (role === 'DEPENDENT') {
        router.replace('/senior-type');
      } else {
        router.replace('/profile-ready');
      }
    } catch (e) {
      const detail = e instanceof Error && e.message ? e.message : t('role.errorUpdate');
      if (Platform.OS === 'web') {
        window.alert(`${t('common.error')}: ${detail}`);
      } else {
        Alert.alert(t('common.error'), detail);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.container, { paddingBottom: bottomPadding }]}>
      <View style={styles.header}>
        <MaterialIcons name="account-circle" size={64} color={OnboardingPalette.navy} />
        <Text accessibilityRole="header" style={styles.title}>{t('role.title')}</Text>
        <Text style={styles.subtitle}>{t('role.subtitle')}</Text>
      </View>
      
      {isLoading ? (
        <LoadingStatus label={t('common.loading')} color={OnboardingPalette.navy} style={{ marginTop: 40 }} />
      ) : (
        <View style={styles.cardsContainer}>
          <Pressable 
            style={({ pressed }) => [styles.card, largeText && styles.cardStacked, pressed && styles.cardPressed]}
            onPress={() => updateAndNavigate('CARETAKER')}
            accessibilityRole="button"
            accessibilityLabel={`${t('role.caretaker.title')}. ${t('role.caretaker.desc')}`}
          >
            <View style={[styles.iconWrapper, { backgroundColor: OnboardingPalette.background }]}>
              <MaterialIcons name="favorite" size={40} color={OnboardingPalette.navy} />
            </View>
            <View style={largeText ? styles.cardContentStacked : styles.cardContent}>
              <Text style={styles.cardTitle}>{t('role.caretaker.title')}</Text>
              <Text style={styles.cardDescription}>{t('role.caretaker.desc')}</Text>
            </View>
            {largeText ? null : (
              <MaterialIcons name="chevron-right" size={28} color={OnboardingPalette.textSecondary} />
            )}
          </Pressable>

          <Pressable 
            style={({ pressed }) => [styles.card, largeText && styles.cardStacked, pressed && styles.cardPressed, styles.cardDependent]}
            onPress={() => updateAndNavigate('DEPENDENT')}
            accessibilityRole="button"
            accessibilityLabel={`${t('role.dependent.title')}. ${t('role.dependent.desc')}`}
          >
            <View style={[styles.iconWrapper, { backgroundColor: OnboardingPalette.background }]}>
              <MaterialIcons name="elderly" size={40} color={OnboardingPalette.orange} />
            </View>
            <View style={largeText ? styles.cardContentStacked : styles.cardContent}>
              <Text style={styles.cardTitle}>{t('role.dependent.title')}</Text>
              <Text style={styles.cardDescription}>{t('role.dependent.desc')}</Text>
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
  cardDependent: {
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
    ...phoneIntactWordsStyle(),
  },
  cardDescription: {
    fontSize: Theme.typography.small,
    color: OnboardingPalette.textPrimary,
    lineHeight: 20,
  }
});
