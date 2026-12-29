import React, { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, Alert } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from '../../../../../constants/theme';
import { format } from 'date-fns';
import { router, useGlobalSearchParams, useLocalSearchParams, useFocusEffect, useSegments } from 'expo-router';
import { useMeds } from '../../../../../context/MedsContext';
import { pickDependentUserId } from '../../../../../utils/resolveMedsTargetUserId';
import { openAddMedForDependent } from '../../../../../utils/caretakerNavigation';
import { useFabBottomOffset } from '../../../../../utils/useFabBottomOffset';
import { isScheduleItemInPast } from '../../../../../utils/scheduleDateHelpers';
import type { ScheduleItem } from '../../../../../context/MedsContext';
import { getScheduleTreatmentId } from '../../../../../context/MedsContext';
import { useTranslation } from 'react-i18next';
import { AndroidStyleMonthCalendar } from '../../../../../components/caretaker/AndroidStyleMonthCalendar';
import { ScheduleEventSheet } from '../../../../../components/caretaker/ScheduleEventSheet';
import { useDependentTabTopInset } from '../../../../../utils/useDependentTabTopInset';

export default function DependentCalendarMonthScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const localParams = useLocalSearchParams<{ id?: string }>();
  const globalParams = useGlobalSearchParams<{ id?: string }>();
  const segments = useSegments();
  const fabBottomOffset = useFabBottomOffset({ aboveTabBar: true });
  const topInset = useDependentTabTopInset();

  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleItem | null>(null);
  const { calendarDepletionAlerts, schedules, treatments, refetchFromServer, targetUserId } = useMeds();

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

  useFocusEffect(
    useCallback(() => {
      if (dependentId) void refetchFromServer(dependentId);
    }, [dependentId, refetchFromServer]),
  );

  const labelForSchedule = useCallback(
    (sch: ScheduleItem) => {
      if (sch.customName) return sch.customName;
      const tid = getScheduleTreatmentId(sch);
      if (tid) return treatments.find(tr => tr.id === tid)?.name ?? t('schedule.activityFallback');
      return t('schedule.activityFallback');
    },
    [treatments, t],
  );

  const selectedLabel = useMemo(
    () => (selectedSchedule ? labelForSchedule(selectedSchedule) : ''),
    [selectedSchedule, labelForSchedule],
  );

  const openDay = useCallback(
    (dateStr: string) => {
      if (!dependentId) return;
      setSelectedDate(dateStr);
      router.push(`/(caretaker)/dependent/${dependentId}/calendar/${dateStr}`);
    },
    [dependentId],
  );

  const handleEventPress = useCallback((sch: ScheduleItem, dateStr: string) => {
    if (isScheduleItemInPast(dateStr, sch.time)) return;
    setSelectedSchedule(sch);
  }, []);

  return (
    <View style={styles.container}>
      <View style={[styles.calendarWrap, { paddingTop: topInset, paddingBottom: 8 }]}>
        <AndroidStyleMonthCalendar
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onOpenDay={openDay}
          onEventPress={handleEventPress}
          schedules={schedules}
          treatments={treatments}
          depletionAlerts={calendarDepletionAlerts}
          labelForSchedule={labelForSchedule}
        />
      </View>

      <ScheduleEventSheet
        schedule={selectedSchedule}
        label={selectedLabel}
        visible={selectedSchedule != null}
        onClose={() => setSelectedSchedule(null)}
      />

      <Pressable
        style={[
          styles.fab,
          styles.fabInner,
          { bottom: fabBottomOffset, right: Math.max(Theme.spacing.l, insets.right + Theme.spacing.m) },
        ]}
        onPress={() => {
          if (!dependentId) {
            Alert.alert(t('common.error'), t('errors.invalidDependentProfile'));
            return;
          }
          openAddMedForDependent(dependentId);
        }}
        accessibilityRole="button"
        accessibilityLabel={t('calendar.addActivity')}
      >
        <MaterialIcons name="add" size={28} color={Theme.colors.textDark} style={styles.fabAddIcon} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.calendarCanvas,
  },
  calendarWrap: {
    flex: 1,
  },
  fab: {
    position: 'absolute',
    right: Theme.spacing.xl,
    zIndex: 10,
    elevation: 6,
    shadowColor: Theme.colors.shadowNeutral,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  fabInner: {
    backgroundColor: Theme.colors.primaryLime,
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Theme.colors.primaryLimeDark,
  },
  fabAddIcon: {
    marginTop: 3,
  },
});
