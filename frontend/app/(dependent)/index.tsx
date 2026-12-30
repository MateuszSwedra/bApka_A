import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Alert,
  useWindowDimensions,
  ScrollView,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from '../../constants/theme';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { scheduleAPI, usersAPI } from '../../services/api';
import { useMeds } from '../../context/MedsContext';
import { useDependentDisplay } from '../../context/DependentDisplayContext';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useScreenBottomPadding } from '../../utils/safeAreaInsets';
import {
  computeDependentMainScheduleState,
  computeMoodScheduleState,
} from '../../utils/dependentScheduleUi';
import { normalizeMoodCheckTimes } from '../../utils/moodCheckTimes';
import {
  getCompletedScheduleIdsForDate,
  markScheduleCompletedForDate,
} from '../../services/seniorScheduleCompletion';
import { mergeDoseLogsIntoCompletionSets } from '../../utils/doseLogDay';
import {
  getCompletedMoodSlotsForDate,
  markMoodSlotCompletedForDate,
} from '../../services/seniorMoodCompletion';
import { SeniorConfirmModal } from '../../components/SeniorConfirmModal';
import { MoodPickerModal } from '../../components/MoodPickerModal';
import { VitalsMetricModal } from '../../components/senior/VitalsMetricModal';
import { MoodIcon } from '../../components/mood/MoodIcon';
import { useSelfUserId } from '../../hooks/useSelfUserId';
import { useForegroundDataRefresh } from '../../hooks/useForegroundDataRefresh';
import { treatmentTypeForSchedule } from '../../utils/scheduleTreatmentType';
import { seniorActionTileContent } from '../../utils/seniorActionTile';
import { phoneIntactWordsStyle, phoneIntactWordsTextProps } from '../../utils/phoneText';
import { useTextScale } from '../../hooks/useTextScale';
import {
  canSubmitMarkTaken,
  canSubmitMood,
  resolveMedPressAction,
} from '../../utils/seniorHomeInteractions';
import { announceForAccessibility } from '../../utils/a11y';

const DEFAULT_TILE_COLORS = {
  medActive: '#2E7D32',
  medInactive: '#B0BEC5',
  moodActive: '#F9A825',
  moodInactive: '#CFD8DC',
  schedule: '#456882',
  sos: '#D32F2F',
};

export default function DependentDashboard() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const { largeText } = useTextScale();
  const bottomPadding = useScreenBottomPadding(landscape ? Theme.spacing.xs : Theme.spacing.s);
  const { logout } = useAuth();
  const { colors, colorBlindFriendly, highContrast, reload } = useDependentDisplay();
  const selfUserId = useSelfUserId();
  const { schedules, treatments, refetchFromServer } = useMeds();
  const [now, setNow] = useState(() => new Date());
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [completedMoodSlots, setCompletedMoodSlots] = useState<Set<string>>(new Set());
  const [seniorName, setSeniorName] = useState(t('dependent.nameFallback'));
  const [moodEnabled, setMoodEnabled] = useState(true);
  const [moodCheckTimes, setMoodCheckTimes] = useState<string[]>(normalizeMoodCheckTimes(undefined));
  const [vitalsEntryEnabled, setVitalsEntryEnabled] = useState(false);

  const [medConfirmVisible, setMedConfirmVisible] = useState(false);
  const [upcomingInfoVisible, setUpcomingInfoVisible] = useState(false);
  const [sosConfirmVisible, setSosConfirmVisible] = useState(false);
  const [moodPickerVisible, setMoodPickerVisible] = useState(false);
  const [vitalsModalVisible, setVitalsModalVisible] = useState(false);
  const [vitalsModalType, setVitalsModalType] = useState<'BP' | 'GLUCOSE'>('BP');

  const todayStr = format(now, 'yyyy-MM-dd');

  const tileColors = useMemo(() => {
    if (colorBlindFriendly || highContrast) {
      return {
        medActive: colors.primaryLimeDark,
        medInactive: '#CFD8DC',
        moodActive: colors.accentOrange,
        moodInactive: '#CFD8DC',
        schedule: colors.primaryLimeDark,
        sos: '#B91C1C',
      };
    }
    return DEFAULT_TILE_COLORS;
  }, [colorBlindFriendly, highContrast, colors]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const loadCompleted = useCallback(async () => {
    const [ids, moodSlots] = await Promise.all([
      getCompletedScheduleIdsForDate(todayStr),
      getCompletedMoodSlotsForDate(todayStr),
    ]);
    const completed = new Set(ids);
    const missed = new Set<string>();
    try {
      const me = await usersAPI.getMe();
      if (me?.id) {
        const logs = await scheduleAPI.getTodayLogs(me.id, todayStr);
        mergeDoseLogsIntoCompletionSets(logs, todayStr, completed, missed);
      }
    } catch {
    }
    setCompletedIds(completed);
    setCompletedMoodSlots(new Set(moodSlots));
  }, [todayStr]);

  const syncDashboardData = useCallback(async () => {
    if (selfUserId) await refetchFromServer(selfUserId);
    else await refetchFromServer();
    await loadCompleted();
    await reload();
    try {
      const me = await usersAPI.getMe();
      if (me?.name?.trim()) setSeniorName(me.name.trim());
      else if (me?.email) setSeniorName(me.email);
      if (me && typeof me.moodEnabled === 'boolean') setMoodEnabled(me.moodEnabled);
      setMoodCheckTimes(normalizeMoodCheckTimes(me?.moodCheckTimes));
      if (me && typeof me.vitalsEntryEnabled === 'boolean') setVitalsEntryEnabled(me.vitalsEntryEnabled);
    } catch {
    }
  }, [selfUserId, refetchFromServer, loadCompleted, reload]);

  useForegroundDataRefresh({ onRefresh: syncDashboardData });

  const mainState = useMemo(
    () => computeDependentMainScheduleState(schedules, treatments, completedIds, now),
    [schedules, treatments, completedIds, now],
  );

  const moodState = useMemo(
    () =>
      moodEnabled
        ? computeMoodScheduleState(moodCheckTimes, completedMoodSlots, now)
        : { kind: 'disabled' as const },
    [moodEnabled, moodCheckTimes, completedMoodSlots, now],
  );

  const handleLogout = async () => {
    await logout();
    if (Platform.OS === 'web') {
      window.location.href = '/login';
    } else {
      router.replace('/login');
    }
  };

  const onMedPress = () => {
    const action = resolveMedPressAction(mainState.kind);
    if (action === 'open_confirm') {
      setMedConfirmVisible(true);
      return;
    }
    if (action === 'open_upcoming_info') {
      setUpcomingInfoVisible(true);
    }
  };

  const maybeShowVitalsForm = (scheduleId: string) => {
    if (!vitalsEntryEnabled) return;
    const activityType = treatmentTypeForSchedule(scheduleId, schedules, treatments);
    if (activityType === 'BLOOD_PRESSURE') {
      setVitalsModalType('BP');
      setVitalsModalVisible(true);
    } else if (activityType === 'BLOOD_SUGAR') {
      setVitalsModalType('GLUCOSE');
      setVitalsModalVisible(true);
    }
  };

  const confirmMed = async () => {
    if (!canSubmitMarkTaken(mainState.kind) || !('scheduleId' in mainState)) return;
    const scheduleId = mainState.scheduleId;
    setMedConfirmVisible(false);
    try {
      await scheduleAPI.markTaken(scheduleId);
      await markScheduleCompletedForDate(todayStr, scheduleId);
      await refetchFromServer();
      await loadCompleted();
      void announceForAccessibility(t('common.success'));
      maybeShowVitalsForm(scheduleId);
    } catch {
      Alert.alert(t('common.error'), t('dependent.errorMarkTaken'));
      void announceForAccessibility(t('dependent.errorMarkTaken'));
    }
  };

  const onMoodPress = () => {
    if (!canSubmitMood(moodState.kind)) return;
    setMoodPickerVisible(true);
  };

  const onMoodPick = async (mood: 'sad' | 'neutral' | 'happy') => {
    setMoodPickerVisible(false);
    if (!canSubmitMood(moodState.kind) || !('slotTime' in moodState)) return;
    try {
      await usersAPI.updateMood(mood);
      await markMoodSlotCompletedForDate(todayStr, moodState.slotTime);
      await loadCompleted();
    } catch {
      Alert.alert(t('common.error'), t('dependent.home.moodSaveError'));
    }
  };

  const onSosConfirm = async () => {
    setSosConfirmVisible(false);
    try {
      await usersAPI.createSos();
      Alert.alert(t('dependent.sosTitle'), t('dependent.sosSent'));
      void announceForAccessibility(t('dependent.sosSent'));
    } catch {
      Alert.alert(t('common.error'), t('dependent.sosError'));
      void announceForAccessibility(t('dependent.sosError'));
    }
  };

  const medActive = canSubmitMarkTaken(mainState.kind);
  const medPressEnabled = medActive || mainState.kind === 'upcoming';
  const moodActive = canSubmitMood(moodState.kind);

  const actionTile = useMemo(
    () => seniorActionTileContent(mainState, schedules, treatments, t),
    [mainState, schedules, treatments, t],
  );

  const currentScheduleId =
    mainState.kind === 'due' || mainState.kind === 'missed' || mainState.kind === 'upcoming'
      ? mainState.scheduleId
      : null;
  const currentActivityType = currentScheduleId
    ? treatmentTypeForSchedule(currentScheduleId, schedules, treatments)
    : null;
  const showsDose = currentActivityType === 'MEDICATION';
  const isCustomActivity = currentActivityType === 'CUSTOM';

  const medTitle = medActive ? actionTile.title : actionTile.idleTitle;
  const medLine1 =
    mainState.kind === 'due'
      ? isCustomActivity
        ? t('dependent.home.medAt', { time: mainState.time })
        : mainState.name
      : mainState.kind === 'missed'
        ? isCustomActivity
          ? actionTile.lateLabel ?? t('dependent.home.lateLabel')
          : actionTile.lateLabel ?? mainState.name
        : mainState.kind === 'upcoming'
          ? t('dependent.home.medAt', { time: mainState.nextTime })
          : mainState.kind === 'all_done'
            ? t('dependent.mainAllDone')
            : t('dependent.home.medNoPlan');
  const medLine2 =
    mainState.kind === 'due'
      ? showsDose
        ? mainState.dose
        : ''
      : mainState.kind === 'missed'
        ? showsDose
          ? `${mainState.name} · ${mainState.dose}`
          : ''
        : mainState.kind === 'upcoming'
          ? showsDose
            ? `${mainState.nextName} · ${mainState.dose}`
            : mainState.nextName
          : '';

  const medConfirmMessage =
    mainState.kind === 'due' || mainState.kind === 'missed'
      ? showsDose
        ? t('dependent.home.confirmMed', { name: mainState.name, dose: mainState.dose })
        : t('dependent.home.confirmMedGeneric')
      : t('dependent.home.confirmMedGeneric');

  const moodCheckTime = moodCheckTimes[0] ?? '08:00';

  const moodTitle = moodActive ? t('dependent.home.moodDue') : t('dependent.home.moodIdle');
  const moodLine1 =
    moodState.kind === 'active'
      ? t('dependent.home.moodTap')
      : moodState.kind === 'inactive'
        ? t('dependent.home.moodNext', { time: moodCheckTime })
        : moodEnabled
          ? t('dependent.home.moodDone')
          : t('dependent.home.moodDisabled');
  const moodLine2 =
    moodEnabled && moodState.kind === 'active' ? moodCheckTime : null;

  const upcomingAmountText = useMemo(() => {
    if (mainState.kind !== 'upcoming') return null;
    const activityType = treatmentTypeForSchedule(mainState.scheduleId, schedules, treatments);
    if (activityType !== 'MEDICATION') return null;
    const schedule = schedules.find(s => s.id === mainState.scheduleId);
    const dosage = schedule?.dosage?.trim() || '1';
    return `${dosage} szt.`;
  }, [mainState, schedules, treatments]);

  const upcomingInfoMessage =
    mainState.kind === 'upcoming'
      ? [
          t('dependent.home.upcomingInfoNameLine', { name: mainState.nextName }),
          t('dependent.home.upcomingInfoTimeLine', { time: mainState.nextTime }),
          ...(upcomingAmountText
            ? [t('dependent.home.upcomingInfoAmountLine', { amount: upcomingAmountText })]
            : []),
        ].join('\n')
      : '';

  const tileIconSize = landscape ? 36 : 48;

  // Duża czcionka w pionie: imię dostaje własny wiersz, żeby nie łamało się w środku słowa.
  const nameBelowButtons = largeText && !landscape;
  const nameHeading = (
    <View style={nameBelowButtons ? styles.headerNameRow : styles.headerCenter}>
      <Text
        accessibilityRole="header"
        style={[
          styles.seniorName,
          (landscape || largeText) && styles.seniorNameLandscape,
          { color: colors.textDark },
        ]}
      >
        {seniorName}
      </Text>
    </View>
  );

  const gridStyle = [
    styles.grid,
    landscape && styles.gridLandscape,
    {
      paddingBottom: largeText ? Theme.spacing.s : bottomPadding,
      paddingLeft: Math.max(insets.left, Theme.spacing.m),
      paddingRight: Math.max(insets.right, Theme.spacing.m),
    },
  ];
  // Przy dużej czcionce kafelki idą jeden pod drugim, a ekran można przewinąć.
  const tileLayout = largeText
    ? landscape
      ? styles.tileLarge
      : [styles.tileLarge, styles.tileFullWidth]
    : landscape && styles.tileLandscape;

  // Przy dużej czcionce SOS jest przypięty na dole, żeby był widoczny bez przewijania.
  const sosTile = (
    <Pressable
      onPress={() => setSosConfirmVisible(true)}
      accessibilityRole="button"
      accessibilityLabel={`${t('dependent.sosTitle')}. ${t('dependent.home.sosSub')}`}
      style={({ pressed }) => [
        styles.tile,
        largeText ? styles.sosPinned : tileLayout,
        { backgroundColor: tileColors.sos, borderColor: colors.border, borderWidth: colors.mainButtonBorderWidth ?? 3 },
        pressed && styles.pressed,
      ]}
    >
      <MaterialIcons name="emergency" size={tileIconSize} color="#FFFFFF" />
      <View style={largeText ? styles.sosPinnedText : styles.tileTextBlock}>
        <Text style={[styles.tileTitle, { color: '#FFFFFF' }]} {...phoneIntactWordsTextProps()}>
          {t('dependent.sosTitle')}
        </Text>
        <Text style={[styles.tileLine1, { color: '#FFFFFF' }]} {...phoneIntactWordsTextProps()}>
          {t('dependent.home.sosSub')}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.surfaceGrey }]}>
      <View
        style={[
          styles.header,
          landscape && styles.headerLandscape,
          largeText && styles.headerLarge,
          {
            backgroundColor: colors.surfaceWhite,
            borderBottomColor: colors.border,
            paddingTop: Math.max(insets.top, landscape ? Theme.spacing.s : Theme.spacing.l),
            paddingLeft: Math.max(insets.left, Theme.spacing.l),
            paddingRight: Math.max(insets.right, Theme.spacing.l),
          },
        ]}
      >
        <Pressable
          onPress={() => router.push('/(dependent)/account' as never)}
          style={[styles.iconBtn, { backgroundColor: colors.surfaceWhite, borderWidth: 1, borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('dependent.account.infoA11y')}
        >
          <MaterialIcons name="info-outline" size={28} color={colors.primaryLimeDark} />
        </Pressable>
        {nameBelowButtons ? null : nameHeading}
        <Pressable
          onPress={handleLogout}
          style={[styles.iconBtn, { backgroundColor: colors.surfaceSoftOrange }]}
          accessibilityRole="button"
          accessibilityLabel={t('hybrid.logout')}
        >
          <MaterialIcons name="logout" size={28} color={colors.accentOrangeText} />
        </Pressable>
        {nameBelowButtons ? nameHeading : null}
      </View>

      <TileGrid scrollable={largeText} style={gridStyle}>
        <Pressable
          onPress={onMedPress}
          disabled={!medPressEnabled}
          accessibilityRole="button"
          accessibilityLabel={`${medTitle}. ${medLine1}${medLine2 ? `. ${medLine2}` : ''}`}
          accessibilityState={{ disabled: !medPressEnabled }}
          style={({ pressed }) => [
            styles.tile,
            tileLayout,
            !moodEnabled && styles.tileFullWidth,
            {
              backgroundColor: medActive ? actionTile.accent : tileColors.medInactive,
              borderColor: medActive
                ? colorBlindFriendly || highContrast
                  ? colors.border
                  : actionTile.accent
                : '#90A4AE',
              borderWidth: colors.mainButtonBorderWidth ?? 3,
            },
            medActive && styles.tileActive,
            pressed && medPressEnabled && styles.pressed,
          ]}
        >
          <MaterialIcons
            name={actionTile.icon}
            size={tileIconSize}
            color={medActive ? '#FFFFFF' : '#1B3C53'}
          />
          <View style={styles.tileTextBlock}>
            <Text
              style={[styles.tileTitle, { color: medActive ? '#FFFFFF' : '#1B3C53' }]}
              {...phoneIntactWordsTextProps()}
            >
              {medTitle}
            </Text>
            <Text
              style={[styles.tileLine1, { color: medActive ? '#FFFFFF' : '#1B3C53' }]}
              {...phoneIntactWordsTextProps()}
            >
              {medLine1}
            </Text>
            {medLine2 ? (
              <Text
                style={[styles.tileLine2, { color: medActive ? '#FFFFFF' : '#1B3C53' }]}
                {...phoneIntactWordsTextProps()}
              >
                {medLine2}
              </Text>
            ) : null}
          </View>
        </Pressable>

        {moodEnabled ? (
          <Pressable
            onPress={onMoodPress}
            disabled={!moodActive}
            accessibilityRole="button"
            accessibilityLabel={`${moodTitle}. ${moodLine1}${moodLine2 ? `. ${moodLine2}` : ''}`}
            accessibilityState={{ disabled: !moodActive }}
            style={({ pressed }) => [
              styles.tile,
              tileLayout,
              {
                backgroundColor: moodActive ? tileColors.moodActive : tileColors.moodInactive,
                borderColor: moodActive
                  ? colorBlindFriendly || highContrast
                    ? colors.moodBorder ?? colors.border
                    : '#F57F17'
                  : '#90A4AE',
                borderWidth: colors.mainButtonBorderWidth ?? 3,
              },
              moodActive && styles.tileActive,
              pressed && moodActive && styles.pressed,
            ]}
          >
            <MoodIcon mood="happy" size="lg" selected={moodActive} />
            <View style={styles.tileTextBlock}>
              <Text
                style={[styles.tileTitle, { color: moodActive ? '#3E2723' : '#1B3C53' }]}
                {...phoneIntactWordsTextProps()}
              >
                {moodTitle}
              </Text>
              <Text
                style={[styles.tileLine1, { color: moodActive ? '#3E2723' : '#1B3C53' }]}
                {...phoneIntactWordsTextProps()}
              >
                {moodLine1}
              </Text>
              {moodLine2 ? (
                <Text
                  style={[styles.tileLine2, { color: moodActive ? '#3E2723' : '#1B3C53' }]}
                  {...phoneIntactWordsTextProps()}
                >
                  {moodLine2}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => router.push('/(dependent)/calendar' as any)}
          accessibilityRole="button"
          accessibilityLabel={`${t('dependent.home.schedule')}. ${t('dependent.home.scheduleSub')}`}
          style={({ pressed }) => [
            styles.tile,
            tileLayout,
            { backgroundColor: tileColors.schedule, borderColor: colors.border, borderWidth: colors.mainButtonBorderWidth ?? 3 },
            pressed && styles.pressed,
          ]}
        >
          <MaterialIcons name="calendar-month" size={tileIconSize} color="#FFFFFF" />
          <View style={styles.tileTextBlock}>
            <Text style={[styles.tileTitle, { color: '#FFFFFF' }]} {...phoneIntactWordsTextProps()}>
              {t('dependent.home.schedule')}
            </Text>
          </View>
        </Pressable>

        {largeText ? null : sosTile}
      </TileGrid>
      {largeText ? (
        <View
          style={[
            styles.sosBar,
            {
              paddingBottom: bottomPadding,
              paddingLeft: Math.max(insets.left, Theme.spacing.m),
              paddingRight: Math.max(insets.right, Theme.spacing.m),
            },
          ]}
        >
          {sosTile}
        </View>
      ) : null}

      <SeniorConfirmModal
        visible={medConfirmVisible}
        title={t('dependent.home.confirmTitle')}
        message={`${medConfirmMessage}\n${t('dependent.home.confirmHelp')}`}
        onConfirm={() => void confirmMed()}
        onCancel={() => setMedConfirmVisible(false)}
        confirmColor={tileColors.medActive}
      />

      <SeniorConfirmModal
        visible={upcomingInfoVisible}
        title={t('dependent.home.upcomingInfoTitle')}
        message={upcomingInfoMessage}
        onConfirm={() => setUpcomingInfoVisible(false)}
        onCancel={() => setUpcomingInfoVisible(false)}
        confirmLabel={t('common.back')}
        showCancel={false}
        confirmColor={tileColors.schedule}
      />

      <SeniorConfirmModal
        visible={sosConfirmVisible}
        title={t('dependent.sosTitle')}
        message={`${t('dependent.home.sosConfirm')} ${t('dependent.home.sosHelp')}`}
        onConfirm={onSosConfirm}
        onCancel={() => setSosConfirmVisible(false)}
        confirmColor={tileColors.sos}
      />

      <MoodPickerModal
        visible={moodPickerVisible}
        onPick={mood => void onMoodPick(mood)}
        onClose={() => setMoodPickerVisible(false)}
      />

      <VitalsMetricModal
        visible={vitalsModalVisible}
        type={vitalsModalType}
        colors={colors}
        onClose={() => setVitalsModalVisible(false)}
      />
    </View>
  );
}

/** Siatka na cały ekran, a przy dużej czcionce przewijana, żeby żaden kafelek nie zniknął. */
function TileGrid({
  scrollable,
  style,
  children,
}: {
  scrollable: boolean;
  style: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  if (!scrollable) return <View style={[style, styles.gridFixed]}>{children}</View>;
  return (
    <ScrollView style={styles.gridScroll} contentContainerStyle={[style, styles.gridScrollContent]}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.l,
    paddingTop: Theme.spacing.l,
    paddingBottom: Theme.spacing.m,
    borderBottomWidth: 2,
    zIndex: 2,
    elevation: 2,
    flexShrink: 0,
  },
  headerLandscape: {
    paddingBottom: Theme.spacing.s,
  },
  headerLarge: {
    flexWrap: 'wrap',
  },
  headerNameRow: {
    width: '100%',
    marginTop: Theme.spacing.s,
  },
  headerCenter: {
    flex: 1,
    paddingHorizontal: Theme.spacing.m,
  },
  seniorName: {
    fontSize: 32,
    fontWeight: '900',
  },
  seniorNameLandscape: {
    fontSize: 22,
  },
  iconBtn: {
    padding: Theme.spacing.s,
    borderRadius: Theme.borderRadius.round,
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: Theme.spacing.m,
    gap: Theme.spacing.m,
    alignContent: 'stretch',
    justifyContent: 'center',
  },
  gridLandscape: {
    paddingVertical: Theme.spacing.s,
    gap: Theme.spacing.s,
  },
  tile: {
    width: '47%',
    flexGrow: 1,
    minHeight: 160,
    borderRadius: Theme.borderRadius.xlarge,
    padding: Theme.spacing.s,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Theme.spacing.xs,
    overflow: 'hidden',
  },
  tileLandscape: {
    minHeight: 0,
    maxHeight: '48%',
    paddingVertical: Theme.spacing.xs,
  },
  tileFullWidth: {
    width: '100%',
  },
  tileLarge: {
    minHeight: 120,
    paddingVertical: Theme.spacing.m,
    overflow: 'visible',
  },
  sosBar: {
    paddingTop: Theme.spacing.s,
  },
  sosPinned: {
    width: '100%',
    flexGrow: 0,
    flexDirection: 'row',
    minHeight: 72,
    gap: Theme.spacing.s,
  },
  sosPinnedText: {
    flexShrink: 1,
    alignItems: 'center',
  },
  gridFixed: {
    flex: 1,
    overflow: 'hidden',
  },
  gridScroll: {
    flex: 1,
  },
  gridScrollContent: {
    flexGrow: 1,
  },
  tileActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  tileTextBlock: {
    width: '100%',
    paddingHorizontal: Theme.spacing.s,
    alignItems: 'center',
  },
  tileTitle: {
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: Theme.spacing.xs,
    ...phoneIntactWordsStyle(),
  },
  tileLine1: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 22,
    ...phoneIntactWordsStyle(),
  },
  tileLine2: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 0,
    width: '100%',
    ...phoneIntactWordsStyle(),
  },
  pressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.92,
  },
});
