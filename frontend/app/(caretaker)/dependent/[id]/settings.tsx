import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Switch,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useGlobalSearchParams, useSegments, useFocusEffect, router } from 'expo-router';
import { pickDependentUserId } from '../../../../utils/resolveMedsTargetUserId';
import { useMeds } from '../../../../context/MedsContext';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Theme } from '../../../../constants/theme';
import { usersAPI } from '../../../../services/api';
import { ConfirmPhraseModal } from '../../../../components/ConfirmPhraseModal';
import { DependentProfileHeader } from '../../../../components/caretaker/DependentProfileHeader';
import { LoadingStatus } from '../../../../components/a11y/LoadingStatus';
import type { NotificationSoundChoiceId } from '../../../../constants/notificationSounds';
import {
  NOTIFICATION_SOUND_CHOICE_IDS,
  resolveMedicationSoundAsset,
} from '../../../../constants/notificationSounds';
import { previewNotificationAsset } from '../../../../services/notificationSoundPreview';
import { MoodCheckTimesEditor } from '../../../../components/caretaker/MoodCheckTimesEditor';
import { normalizeMoodCheckTimes } from '../../../../utils/moodCheckTimes';
import { normalizeAppLanguage } from '../../../../services/appLanguage';
import type { AppLanguage } from '../../../../i18n/resolveLanguage';
import { useTabScreenScrollBottomPadding } from '../../../../utils/safeAreaInsets';

type DependentSettings = {
  moodEnabled: boolean;
  moodCheckTimes: string[];
  appLanguage: AppLanguage;
  highContrast: boolean;
  colorBlindFriendly: boolean;
  medicationSoundChoice: NotificationSoundChoiceId;
};

const DEFAULT_SETTINGS: DependentSettings = {
  moodEnabled: true,
  moodCheckTimes: normalizeMoodCheckTimes(undefined),
  appLanguage: 'pl',
  highContrast: false,
  colorBlindFriendly: false,
  medicationSoundChoice: 'default',
};

export default function DependentSettingsScreen() {
  const { t } = useTranslation();
  const scrollBottomPadding = useTabScreenScrollBottomPadding();
  const localParams = useLocalSearchParams<{ id?: string }>();
  const globalParams = useGlobalSearchParams<{ id?: string }>();
  const segments = useSegments();
  const { targetUserId } = useMeds();

  const dependentId = useMemo(
    () =>
      pickDependentUserId({
        localId: localParams.id,
        globalId: globalParams.id,
        segments: segments as string[],
        contextUserId: targetUserId,
      }),
    [localParams.id, globalParams.id, segments, targetUserId],
  );
  const [dependentName, setDependentName] = useState('');
  const [settings, setSettings] = useState<DependentSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [unpairOpen, setUnpairOpen] = useState(false);
  const [unpairBusy, setUnpairBusy] = useState(false);

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
    else Alert.alert(title, message);
  };

  const onUnpair = async () => {
    if (!dependentId) return;
    setUnpairBusy(true);
    try {
      await usersAPI.unpairDependent(dependentId);
      setUnpairOpen(false);
      showAlert(t('common.success'), t('caretaker.settings.unpairSuccess'));
      router.replace('/(caretaker)' as never);
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('caretaker.settings.unpairError');
      showAlert(t('common.error'), msg || t('caretaker.settings.unpairError'));
    } finally {
      setUnpairBusy(false);
    }
  };

  const load = useCallback(async () => {
    if (!dependentId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const dependents = await usersAPI.getDependents();
      const dep = (dependents as any[]).find(d => d.id === dependentId);
      if (dep) {
        setDependentName(dep.name?.trim() || dep.email || '');
        setSettings({
          moodEnabled: dep.moodEnabled ?? true,
          moodCheckTimes: normalizeMoodCheckTimes(dep.moodCheckTimes),
          appLanguage: normalizeAppLanguage(dep.appLanguage),
          highContrast: dep.highContrast ?? false,
          colorBlindFriendly: dep.colorBlindFriendly ?? false,
          medicationSoundChoice: (dep.medicationSoundChoice ?? 'default') as NotificationSoundChoiceId,
        });
      }
    } catch {
      Alert.alert(t('common.error'), t('caretaker.settings.loadError'));
    } finally {
      setLoading(false);
    }
  }, [dependentId, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const patchDependent = async (patch: Partial<DependentSettings>, key: string) => {
    if (!dependentId) return;
    const payload = { ...patch };
    if (payload.moodCheckTimes) {
      payload.moodCheckTimes = normalizeMoodCheckTimes(payload.moodCheckTimes);
    }
    setSavingKey(key);
    try {
      await usersAPI.updateDependentSettings(dependentId, payload);
      setSettings(prev => ({ ...prev, ...payload }));
    } catch {
      Alert.alert(t('common.error'), t('caretaker.settings.saveError'));
      void load();
    } finally {
      setSavingKey(null);
    }
  };

  const onPreview = async (soundId: NotificationSoundChoiceId) => {
    const key = `med-${soundId}`;
    setPreviewKey(key);
    try {
      await previewNotificationAsset(resolveMedicationSoundAsset(soundId));
    } finally {
      setPreviewKey(null);
    }
  };

  const renderSoundRow = (soundId: NotificationSoundChoiceId) => {
    const label = t(`sounds.${soundId}.label`);
    const hint = t(`sounds.${soundId}.description`);
    const selected = settings.medicationSoundChoice === soundId;
    const rowPreviewKey = `med-${soundId}`;
    return (
      <View key={soundId} style={styles.soundRow}>
        <Pressable accessibilityRole="button"
          onPress={() => void patchDependent({ medicationSoundChoice: soundId }, `sound-${soundId}`)}
          style={[styles.soundCard, selected && styles.soundCardSelected]}
        >
          <MaterialIcons
            name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
            size={28}
            color={Theme.colors.primaryLimeDark}
          />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{label}</Text>
            <Text style={styles.rowSub}>{hint}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button"
          onPress={() => void onPreview(soundId)}
          style={styles.previewBtn}
          accessibilityLabel={t('sounds.a11yPreview', { label })}
          disabled={previewKey !== null}
        >
          {previewKey === rowPreviewKey ? (
            <ActivityIndicator color={Theme.colors.primaryLimeDark} />
          ) : (
            <MaterialIcons name="volume-up" size={28} color={Theme.colors.primaryLimeDark} />
          )}
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <DependentProfileHeader
        title={t('caretaker.settings.title')}
        subtitle={dependentName || t('caretaker.dependentFallbackName')}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: scrollBottomPadding }]} keyboardShouldPersistTaps="handled">
        {loading ? (
          <LoadingStatus label={t('common.loading')} color={Theme.colors.primaryLimeDark} style={{ marginTop: 32 }} />
        ) : (
          <>
            <Text style={styles.sectionTitle}>{t('caretaker.settings.seniorSection')}</Text>
            <Text style={styles.sectionHint}>{t('caretaker.settings.seniorSectionHint')}</Text>

            <View style={styles.rowCard}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t('caretaker.settings.mood')}</Text>
                <Text style={styles.rowSub}>{t('caretaker.settings.moodSub')}</Text>
              </View>
              <Switch
                value={settings.moodEnabled}
                disabled={savingKey === 'moodEnabled'}
                onValueChange={v => void patchDependent({ moodEnabled: v }, 'moodEnabled')}
                accessibilityLabel={t('caretaker.settings.mood')}
                trackColor={{ true: Theme.colors.primaryLimeDark, false: Theme.colors.border }}
              />
            </View>

            {settings.moodEnabled ? (
              <MoodCheckTimesEditor
                savedTime={settings.moodCheckTimes[0] ?? '08:00'}
                busy={savingKey === 'moodCheckTimes'}
                onSave={time => void patchDependent({ moodCheckTimes: [time] }, 'moodCheckTimes')}
              />
            ) : null}

            <Text style={[styles.sectionTitle, styles.sectionGap]}>{t('caretaker.settings.languageSection')}</Text>
            <Text style={styles.sectionHint}>{t('caretaker.settings.seniorLanguageSub')}</Text>
            <View style={styles.langBlock}>
              <Text style={styles.rowTitle}>{t('caretaker.settings.seniorLanguage')}</Text>
              <View style={styles.langRow}>
                {(['pl', 'en'] as AppLanguage[]).map(lang => (
                  <Pressable accessibilityRole="button"
                    key={lang}
                    disabled={savingKey === 'appLanguage'}
                    onPress={() => void patchDependent({ appLanguage: lang }, 'appLanguage')}
                    style={[styles.langChip, settings.appLanguage === lang && styles.langChipActive]}
                  >
                    <Text style={[styles.langChipText, settings.appLanguage === lang && styles.langChipTextActive]}>
                      {t(`caretaker.settings.language.${lang}`)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Text style={[styles.sectionTitle, styles.sectionGap]}>{t('caretaker.settings.accessibility')}</Text>
            <Text style={styles.sectionHint}>{t('caretaker.settings.accessibilityHint')}</Text>

            <View style={styles.rowCard}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t('dependent.settings.colorBlind')}</Text>
                <Text style={styles.rowSub}>{t('dependent.settings.colorBlindSub')}</Text>
              </View>
              <Switch
                value={settings.colorBlindFriendly}
                disabled={savingKey === 'colorBlindFriendly'}
                onValueChange={v => void patchDependent({ colorBlindFriendly: v }, 'colorBlindFriendly')}
                accessibilityLabel={t('dependent.settings.colorBlind')}
                trackColor={{ true: Theme.colors.primaryLimeDark, false: Theme.colors.border }}
              />
            </View>

            <View style={styles.rowCard}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t('dependent.settings.highContrast')}</Text>
                <Text style={styles.rowSub}>{t('dependent.settings.highContrastSub')}</Text>
              </View>
              <Switch
                value={settings.highContrast}
                disabled={savingKey === 'highContrast'}
                onValueChange={v => void patchDependent({ highContrast: v }, 'highContrast')}
                accessibilityLabel={t('dependent.settings.highContrast')}
                trackColor={{ true: Theme.colors.primaryLimeDark, false: Theme.colors.border }}
              />
            </View>

            <Text style={[styles.sectionTitle, styles.sectionGap]}>{t('dependent.settings.reminderSound')}</Text>
            <Text style={styles.sectionHint}>{t('caretaker.settings.soundHint')}</Text>
            {NOTIFICATION_SOUND_CHOICE_IDS.map(soundId => renderSoundRow(soundId))}

            <Text style={[styles.sectionTitle, styles.sectionGap]}>
              {t('caretaker.settings.dangerSection')}
            </Text>
            <Text style={styles.sectionHint}>{t('caretaker.settings.unpairMessage', {
              name: dependentName || t('caretaker.dependentFallbackName'),
            })}</Text>
            <Pressable accessibilityRole="button"
              onPress={() => setUnpairOpen(true)}
              style={({ pressed }) => [styles.dangerBtnOutline, pressed && { opacity: 0.9 }]}
            >
              <MaterialIcons name="link-off" size={22} color="#C62828" />
              <Text style={styles.dangerBtnOutlineText}>{t('caretaker.settings.unpairBtn')}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <ConfirmPhraseModal
        visible={unpairOpen}
        title={t('caretaker.settings.unpairTitle')}
        message={t('caretaker.settings.unpairMessage', {
          name: dependentName || t('caretaker.dependentFallbackName'),
        })}
        expectedPhrase={t('caretaker.settings.unpairPhrase')}
        phraseHint={t('caretaker.settings.phraseHint')}
        confirmLabel={t('caretaker.settings.unpairConfirm')}
        cancelLabel={t('common.cancel')}
        loading={unpairBusy}
        onCancel={() => !unpairBusy && setUnpairOpen(false)}
        onConfirm={onUnpair}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Theme.colors.background },
  scroll: {
    padding: Theme.spacing.l,
  },
  sectionTitle: {
    fontSize: Theme.typography.title,
    fontWeight: '800',
    color: Theme.colors.textDark,
    marginBottom: Theme.spacing.s,
  },
  sectionGap: { marginTop: Theme.spacing.xl },
  sectionHint: {
    fontSize: Theme.typography.caption,
    color: Theme.colors.textLight,
    marginBottom: Theme.spacing.m,
    lineHeight: 20,
  },
  rowCardWrap: {
    width: '100%',
  },
  soundSectionWrap: {
    width: '100%',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Theme.spacing.m,
    backgroundColor: Theme.colors.surfaceWhite,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: Theme.spacing.m,
    marginBottom: Theme.spacing.m,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: Theme.typography.body, fontWeight: '700', color: Theme.colors.textDark },
  rowSub: { marginTop: 4, fontSize: Theme.typography.caption, color: Theme.colors.textLight, lineHeight: 20 },
  langBlock: {
    backgroundColor: Theme.colors.surfaceWhite,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: Theme.spacing.m,
    marginBottom: Theme.spacing.m,
  },
  langRow: { flexDirection: 'row', gap: Theme.spacing.s, marginTop: Theme.spacing.s },
  langChip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: Theme.borderRadius.medium,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    alignItems: 'center',
  },
  langChipActive: {
    borderColor: Theme.colors.primaryLimeDark,
    backgroundColor: 'rgba(69, 104, 130, 0.12)',
  },
  langChipText: { fontWeight: '700', color: Theme.colors.textLight },
  langChipTextActive: { color: Theme.colors.primaryLimeDark },
  soundRow: { flexDirection: 'row', gap: Theme.spacing.s, marginBottom: Theme.spacing.m },
  soundCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Theme.spacing.s,
    backgroundColor: Theme.colors.surfaceWhite,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: Theme.spacing.m,
  },
  soundCardSelected: {
    borderColor: Theme.colors.primaryLimeDark,
    borderWidth: 2,
  },
  previewBtn: {
    width: 56,
    borderRadius: Theme.borderRadius.medium,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: Theme.colors.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Theme.colors.surfaceWhite,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 2,
    borderColor: '#C62828',
    paddingVertical: 14,
    marginBottom: Theme.spacing.m,
  },
  dangerBtnOutlineText: {
    color: '#C62828',
    fontWeight: '800',
    fontSize: Theme.typography.body,
  },
});
