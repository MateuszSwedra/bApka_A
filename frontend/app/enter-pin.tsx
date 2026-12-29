import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Platform,
  Alert,
  BackHandler,
  Pressable,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { HugeButton } from '../components/HugeButton';
import { Theme } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { usersAPI } from '../services/api';
import * as SecureStore from 'expo-secure-store';
import { normalizePinInput } from '../utils/pin';
import { setRequiresCaretakerPairing } from '../services/caretakerPairingState';
import { resolvePostAuthRoute, type MeProfile } from '../services/postAuthRouting';
import { useTranslation } from 'react-i18next';
import { useScreenBottomPadding } from '../utils/safeAreaInsets';
import { phoneIntactWordsTextProps } from '../utils/phoneText';
import { useDependentDisplay } from '../context/DependentDisplayContext';
import { LoadingStatus } from '../components/a11y/LoadingStatus';

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') {
    window.alert(`${title}: ${message}`);
  } else {
    Alert.alert(title, message);
  }
};

export default function EnterPinScreen() {
  const { t } = useTranslation();
  const { loginFake, setUserSession, logout } = useAuth();
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const bottomPadding = useScreenBottomPadding(Theme.spacing.l);
  const { colors, highContrast } = useDependentDisplay();
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const handlePair = async () => {
    const digits = normalizePinInput(pin);
    if (digits.length !== 6) {
      setPinError(t('pairing.validationLength'));
      return;
    }
    setPinError(null);

    setIsLoading(true);
    try {
      await usersAPI.pairWithPin(digits);
      await usersAPI.updateRole('DEPENDENT');

      let token = null;
      if (Platform.OS === 'web') {
        token = localStorage.getItem('userToken');
      } else {
        token = await SecureStore.getItemAsync('userToken');
      }

      if (token) {
        await setUserSession(token, 'DEPENDENT');
      } else {
        loginFake('DEPENDENT');
      }

      await setRequiresCaretakerPairing(false);

      showAlert(t('pairing.alertSuccessTitle'), t('pairing.alertSuccessMessage'));
      const me = (await usersAPI.getMe().catch(() => null)) as MeProfile | null;
      const destination = await resolvePostAuthRoute(me, { storedRole: 'DEPENDENT' });
      router.replace(destination as Parameters<typeof router.replace>[0]);
    } catch {
      setPinError(t('pairing.alertInvalidPin'));
      showAlert(t('pairing.alertErrorTitle'), t('pairing.alertInvalidPin'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingBottom: bottomPadding, backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.topBar}>
        <Pressable
          onPress={() => void handleLogout()}
          style={({ pressed }) => [styles.logoutBtn, pressed && styles.logoutBtnPressed, { borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('hybrid.logout')}
        >
          <MaterialIcons name="logout" size={22} color={colors.textDark} />
          <Text style={[styles.logoutText, { color: colors.textDark }]} {...phoneIntactWordsTextProps()}>
            {t('hybrid.logout')}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <MaterialIcons name="dialpad" size={64} color={colors.primaryLimeDark} style={styles.icon} />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textDark }]}>{t('pairing.enterPin.title')}</Text>
      <Text style={[styles.subtitle, { color: colors.textLight }]}>{t('pairing.enterPin.subtitle')}</Text>
      <Text style={[styles.help, { color: colors.textDark }]}>{t('pairing.pinHelp')}</Text>

      <View style={styles.inputContainer}>
        <Text style={[styles.pinLabel, { color: colors.textDark }]}>{t('pairing.pinLabel')}</Text>
        <TextInput
          style={[
            styles.input,
            {
              color: colors.primaryLimeDark,
              borderColor: highContrast ? '#000000' : colors.primaryLimeDark,
              backgroundColor: colors.surfaceWhite,
            },
          ]}
          placeholder={t('pairing.pinPlaceholder')}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={t('pairing.pinLabel')}
          value={pin}
          onChangeText={text => {
            setPinError(null);
            setPin(normalizePinInput(text));
          }}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          editable={!isLoading}
          textAlign="center"
          autoFocus
        />
        {pinError ? (
          <Text style={styles.pinError} accessibilityLiveRegion="polite">
            {pinError}
          </Text>
        ) : null}
      </View>

      {isLoading ? (
        <LoadingStatus
          label={t('common.loading')}
          color={colors.primaryLimeDark}
          style={styles.loader}
        />
      ) : (
        <View style={styles.actions}>
          <HugeButton title={t('pairing.ctaConnect')} onPress={() => void handlePair()} style={styles.button} />
        </View>
      )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: Theme.spacing.l,
    backgroundColor: Theme.colors.background,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: Theme.spacing.s,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Theme.borderRadius.round,
    backgroundColor: Theme.colors.surfaceWhite,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  logoutBtnPressed: {
    opacity: 0.85,
  },
  logoutText: {
    fontSize: Theme.typography.body,
    fontWeight: '700',
    color: Theme.colors.textLight,
  },
  body: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  icon: {
    alignSelf: 'center',
    marginBottom: Theme.spacing.m,
  },
  title: {
    fontSize: Theme.typography.largeTitle,
    fontWeight: 'bold',
    textAlign: 'center',
    color: Theme.colors.textDark,
    marginBottom: Theme.spacing.s,
  },
  subtitle: {
    fontSize: Theme.typography.body,
    textAlign: 'center',
    color: Theme.colors.textLight,
    marginBottom: Theme.spacing.m,
    lineHeight: 22,
  },
  help: {
    fontSize: Theme.typography.body,
    textAlign: 'center',
    marginBottom: Theme.spacing.l,
    lineHeight: 22,
  },
  pinLabel: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: Theme.spacing.s,
  },
  pinError: {
    marginTop: Theme.spacing.s,
    color: '#7F1D1D',
    fontWeight: '700',
    textAlign: 'center',
  },
  inputContainer: {
    marginBottom: Theme.spacing.xxl,
    alignItems: 'center',
  },
  input: {
    backgroundColor: Theme.colors.surfaceWhite,
    padding: Theme.spacing.m,
    borderRadius: Theme.borderRadius.medium,
    fontSize: 48,
    fontWeight: 'bold',
    letterSpacing: 8,
    borderWidth: 2,
    borderColor: Theme.colors.primaryLime,
    color: Theme.colors.primaryLimeDark,
    width: '100%',
  },
  loader: {
    marginVertical: Theme.spacing.xl,
  },
  actions: {
    gap: Theme.spacing.m,
  },
  button: {
    width: '100%',
  },
});
