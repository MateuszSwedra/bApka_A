import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Theme } from '../../constants/theme';
import { usersAPI } from '../../services/api';
import { LoadingStatus } from '../../components/a11y/LoadingStatus';
import {
  applyAppLanguage,
  getStoredAppLanguagePreference,
  normalizeAppLanguage,
  resolveLanguageFromPreference,
  type AppLanguagePreference,
} from '../../services/appLanguage';
import type { AppLanguage } from '../../i18n/resolveLanguage';
import {
  NOTIFICATION_SOUND_CHOICE_IDS,
  type NotificationSoundChoiceId,
  resolveMedicationSoundAsset,
  resolveSosSoundAsset,
} from '../../constants/notificationSounds';
import {
  getMedicationSoundChoice,
  getSosSoundChoice,
  setMedicationSoundChoice,
  setSosSoundChoice,
} from '../../services/notificationSoundPreferences';
import { previewNotificationAsset } from '../../services/notificationSoundPreview';
import { getScreenBottomPadding } from '../../utils/safeAreaInsets';
import {
  getConsentPreferences,
  setConsentPreferences,
} from '../../services/consentPreferences';
import { ConsentPreferencesCard } from '../../components/settings/ConsentPreferencesCard';

export default function CaretakerSettingsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [language, setLanguage] = useState<AppLanguage>('pl');
  const [medSound, setMedSound] = useState<NotificationSoundChoiceId>('default');
  const [sosSound, setSosSound] = useState<NotificationSoundChoiceId>('default');
  const [loading, setLoading] = useState(true);
  const [savingLang, setSavingLang] = useState(false);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [consentAnalytics, setConsentAnalytics] = useState(false);
  const [consentTailored, setConsentTailored] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
    else Alert.alert(title, message);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [me, storedPreference, med, sos, consents] = await Promise.all([
        usersAPI.getMe(),
        getStoredAppLanguagePreference(),
        getMedicationSoundChoice(),
        getSosSoundChoice(),
        getConsentPreferences(),
      ]);
      const preference: AppLanguagePreference =
        storedPreference ?? normalizeAppLanguage(me?.appLanguage);
      setLanguage(resolveLanguageFromPreference(preference));
      setMedSound(med);
      setSosSound(sos);
      setConsentAnalytics(consents.analytics);
      setConsentTailored(consents.tailoredContent);
    } catch {
      Alert.alert(t('common.error'), t('caretaker.settings.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const saveLanguage = useCallback(
    async (next: AppLanguage) => {
      if (savingLang) return;
      setSavingLang(true);
      try {
        await applyAppLanguage(next);
        await usersAPI.updateSettings({ appLanguage: next });
        setLanguage(next);
      } catch {
        Alert.alert(t('common.error'), t('caretaker.settings.saveError'));
      } finally {
        setSavingLang(false);
      }
    },
    [savingLang, t],
  );

  const saveConsent = useCallback(
    async (next: { analytics: boolean; tailoredContent: boolean }) => {
      if (savingConsent) return;
      const prev = { analytics: consentAnalytics, tailoredContent: consentTailored };
      setConsentAnalytics(next.analytics);
      setConsentTailored(next.tailoredContent);
      setSavingConsent(true);
      try {
        await setConsentPreferences(next);
      } catch {
        setConsentAnalytics(prev.analytics);
        setConsentTailored(prev.tailoredContent);
        showAlert(t('common.error'), t('settings.consents.saveError'));
      } finally {
        setSavingConsent(false);
      }
    },
    [consentAnalytics, consentTailored, savingConsent, t],
  );

  const onSelectMed = async (id: NotificationSoundChoiceId) => {
    setMedSound(id);
    await setMedicationSoundChoice(id);
  };

  const onSelectSos = async (id: NotificationSoundChoiceId) => {
    setSosSound(id);
    await setSosSoundChoice(id);
  };

  const onPreview = async (id: NotificationSoundChoiceId, kind: 'med' | 'sos') => {
    const key = `${kind}-${id}`;
    setPreviewKey(key);
    try {
      await previewNotificationAsset(
        kind === 'med' ? resolveMedicationSoundAsset(id) : resolveSosSoundAsset(id),
      );
    } finally {
      setPreviewKey(null);
    }
  };

  const renderSoundRow = (
    soundId: NotificationSoundChoiceId,
    selected: boolean,
    onSelect: (id: NotificationSoundChoiceId) => void,
    kind: 'med' | 'sos',
  ) => {
    const label = t(`sounds.${soundId}.label`);
    const hint = t(`sounds.${soundId}.description`);
    const rowPreviewKey = `${kind}-${soundId}`;
    return (
      <View key={`${kind}-${soundId}`} style={styles.soundRow}>
        <Pressable accessibilityRole="button"
          onPress={() => void onSelect(soundId)}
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
          onPress={() => void onPreview(soundId, kind)}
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
      <View style={[styles.header, { paddingTop: Math.max(insets.top, Platform.OS === 'web' ? 12 : 0) }]}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <MaterialIcons name="arrow-back" size={24} color={Theme.colors.primaryLimeDark} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>{t('tabs.settings')}</Text>
        <View style={styles.backBtn} />
      </View>

      {loading ? (
        <LoadingStatus
          label={t('common.loading')}
          color={Theme.colors.primaryLimeDark}
          style={{ marginTop: 32 }}
        />
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: getScreenBottomPadding(insets.bottom, Theme.spacing.xl) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.sectionTitle}>{t('sounds.sectionMedication')}</Text>
          <Text style={styles.sectionHint}>{t('sounds.sectionMedicationSubtitleCaretaker')}</Text>
          {NOTIFICATION_SOUND_CHOICE_IDS.map(id =>
            renderSoundRow(id, medSound === id, onSelectMed, 'med'),
          )}

          <Text style={[styles.sectionTitle, styles.sectionGap]}>{t('sounds.sectionSos')}</Text>
          <Text style={styles.sectionHint}>{t('sounds.sectionSosSubtitle')}</Text>
          {NOTIFICATION_SOUND_CHOICE_IDS.map(id =>
            renderSoundRow(id, sosSound === id, onSelectSos, 'sos'),
          )}

          {Platform.OS === 'web' ? (
            <Text style={styles.webHint}>{t('sounds.webHint')}</Text>
          ) : null}

          <Text style={[styles.sectionTitle, styles.sectionGap]}>
            {t('caretaker.settings.languageSection')}
          </Text>
          <View style={styles.card}>
            <Text style={styles.rowTitle}>{t('caretaker.settings.caretakerLanguage')}</Text>
            <Text style={styles.rowSub}>{t('caretaker.settings.caretakerLanguageSub')}</Text>
            <View style={styles.langRow}>
              {(['pl', 'en'] as AppLanguage[]).map(lang => {
                const selected = language === lang;
                return (
                  <Pressable accessibilityRole="button"
                    key={lang}
                    disabled={savingLang}
                    onPress={() => void saveLanguage(lang)}
                    style={[
                      styles.langChip,
                      selected && styles.langChipActive,
                      savingLang && { opacity: 0.6 },
                    ]}
                  >
                    <Text style={[styles.langChipText, selected && styles.langChipTextActive]}>
                      {t(`caretaker.settings.language.${lang}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Text style={[styles.sectionTitle, styles.sectionGap]}>
            {t('settings.consents.title')}
          </Text>
          <ConsentPreferencesCard
            analytics={consentAnalytics}
            tailoredContent={consentTailored}
            busy={savingConsent}
            onChangeAnalytics={value =>
              void saveConsent({ analytics: value, tailoredContent: consentTailored })
            }
            onChangeTailored={value =>
              void saveConsent({ analytics: consentAnalytics, tailoredContent: value })
            }
          />

          <Text style={[styles.sectionTitle, styles.sectionGap]}>
            {t('caretaker.settings.aboutAccount')}
          </Text>
          <Pressable
            onPress={() => router.push('/(caretaker)/about-account' as never)}
            style={({ pressed }) => [styles.navCard, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
            accessibilityLabel={t('caretaker.settings.aboutAccount')}
          >
            <View style={styles.navIconWrap}>
              <MaterialIcons name="manage-accounts" size={24} color={Theme.colors.primaryLimeDark} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{t('caretaker.settings.aboutAccount')}</Text>
              <Text style={styles.rowSub}>{t('caretaker.settings.aboutAccountSub')}</Text>
            </View>
            <MaterialIcons name="chevron-right" size={24} color={Theme.colors.textLight} />
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.l,
    paddingBottom: Theme.spacing.m,
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Theme.colors.surfaceWhite,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  backBtnPressed: { opacity: 0.8 },
  title: {
    fontSize: Theme.typography.title,
    fontWeight: '800',
    color: Theme.colors.textDark,
  },
  scroll: {
    paddingHorizontal: Theme.spacing.l,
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
  card: {
    backgroundColor: Theme.colors.surfaceWhite,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: Theme.spacing.m,
  },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Theme.spacing.m,
    backgroundColor: Theme.colors.surfaceWhite,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: Theme.spacing.m,
  },
  navIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(69, 104, 130, 0.12)',
  },
  rowText: { flex: 1 },
  rowTitle: {
    fontSize: Theme.typography.body,
    fontWeight: '700',
    color: Theme.colors.textDark,
  },
  rowSub: {
    marginTop: 4,
    fontSize: Theme.typography.caption,
    color: Theme.colors.textLight,
    lineHeight: 20,
  },
  langRow: {
    flexDirection: 'row',
    gap: Theme.spacing.s,
    marginTop: Theme.spacing.s,
  },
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
  langChipText: {
    fontWeight: '700',
    color: Theme.colors.textLight,
  },
  langChipTextActive: {
    color: Theme.colors.primaryLimeDark,
  },
  soundRow: {
    flexDirection: 'row',
    gap: Theme.spacing.s,
    marginBottom: Theme.spacing.m,
  },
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
  webHint: {
    fontSize: Theme.typography.small,
    color: Theme.colors.textLight,
    fontStyle: 'italic',
    lineHeight: 18,
    marginBottom: Theme.spacing.m,
  },
});
