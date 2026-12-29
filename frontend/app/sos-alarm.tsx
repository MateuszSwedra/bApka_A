import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Vibration,
  ScrollView,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';
import { cancelAllNotifeeNotifications } from '../services/notifeeSafe';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveSosSoundAsset } from '../constants/notificationSounds';
import { getSosSoundChoice } from '../services/notificationSoundPreferences';
import { navigateAfterSosDismiss } from '../services/sosDismissRouting';
import { Theme } from '../constants/theme';
import { announceForAccessibility } from '../utils/a11y';
import { useOptionalDependentDisplay } from '../context/DependentDisplayContext';

const SOS_SOUND = resolveSosSoundAsset('strong');

export default function SosAlarmScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { highContrast } = useOptionalDependentDisplay();
  const sosBg = highContrast ? '#000000' : Theme.colors.sosBackground;
  const params = useLocalSearchParams<{
    dependentId?: string;
    dependentName?: string;
    body?: string;
  }>();
  const soundRef = useRef<Audio.Sound | null>(null);
  const vibrateInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const [muted, setMuted] = useState(false);

  const dependentName = params.dependentName?.trim() || t('sosAlarm.unknownSenior');
  const bodyText = params.body?.trim() || t('sosAlarm.defaultBody', { name: dependentName });

  useEffect(() => {
    if (Platform.OS === 'android') {
      void cancelAllNotifeeNotifications();
    }
  }, []);

  const stopAlarm = useCallback(async () => {
    if (vibrateInterval.current) {
      clearInterval(vibrateInterval.current);
      vibrateInterval.current = null;
    }
    Vibration.cancel();
    if (soundRef.current) {
      try {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
      } catch {
      }
      soundRef.current = null;
    }
    if (Platform.OS === 'android') {
      await cancelAllNotifeeNotifications();
    }
  }, []);

  const dismiss = useCallback(async () => {
    await stopAlarm();
    if (router.canGoBack()) {
      router.back();
      return;
    }
    await navigateAfterSosDismiss(params.dependentId);
  }, [stopAlarm, params.dependentId]);

  const toggleMute = useCallback(async () => {
    const next = !muted;
    setMuted(next);
    if (soundRef.current) {
      try {
        await soundRef.current.setIsMutedAsync(next);
      } catch {
      }
    }
    void announceForAccessibility(next ? t('sosAlarm.mute') : t('sosAlarm.unmute'));
  }, [muted, t]);

  useEffect(() => {
    let mounted = true;

    const startAlarm = async () => {
      void announceForAccessibility(`${t('sosAlarm.title')} ${dependentName}. ${bodyText}`);
      if (Platform.OS !== 'web') {
        vibrateInterval.current = setInterval(() => {
          Vibration.vibrate([0, 600, 200, 600]);
        }, 1800);
      }

      const choice = await getSosSoundChoice();
      const asset = resolveSosSoundAsset(choice) ?? SOS_SOUND;
      if (!asset || !mounted) return;

      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          interruptionModeIOS: InterruptionModeIOS.DoNotMix,
          interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
          shouldDuckAndroid: false,
          staysActiveInBackground: true,
        });
        const { sound } = await Audio.Sound.createAsync(asset, { isLooping: true, volume: 1 });
        if (!mounted) {
          await sound.unloadAsync();
          return;
        }
        soundRef.current = sound;
        await sound.playAsync();
      } catch {
        /* fallback: vibration only */
      }
    };

    void startAlarm();
    return () => {
      mounted = false;
      void stopAlarm();
    };
  }, [stopAlarm, t, dependentName, bodyText]);

  return (
    <View
      style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: sosBg }]}
      accessibilityViewIsModal
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <MaterialIcons name="crisis-alert" size={72} color="#FFFFFF" />
        <Text accessibilityRole="header" style={styles.title}>
          {t('sosAlarm.title')}
        </Text>
        <Text style={styles.name}>{dependentName}</Text>
        <Text style={styles.body}>{bodyText}</Text>
        <Text style={styles.help}>{t('sosAlarm.help')}</Text>
      </ScrollView>

      <Pressable
        style={styles.muteBtn}
        onPress={() => void toggleMute()}
        accessibilityRole="button"
        accessibilityLabel={muted ? t('sosAlarm.unmute') : t('sosAlarm.mute')}
        accessibilityState={{ selected: muted }}
      >
        <Text style={styles.muteText}>{muted ? t('sosAlarm.unmute') : t('sosAlarm.mute')}</Text>
      </Pressable>

      <Pressable
        style={styles.dismissBtn}
        onPress={() => void dismiss()}
        accessibilityRole="button"
        accessibilityLabel={t('sosAlarm.dismiss')}
      >
        <Text style={[styles.dismissText, { color: sosBg }]}>{t('sosAlarm.dismiss')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Theme.colors.sosBackground,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  title: {
    fontSize: 36,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 2,
    textAlign: 'center',
  },
  name: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  body: {
    fontSize: 18,
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 26,
    paddingHorizontal: 8,
  },
  help: {
    fontSize: 16,
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 8,
  },
  muteBtn: {
    backgroundColor: 'transparent',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    paddingVertical: 16,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  muteText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  dismissBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 18,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  dismissText: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    color: Theme.colors.sosBackground,
  },
});
