import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  ScrollView,
  PanResponder,
  Animated,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from 'expo-router';
import { Theme } from '../../constants/theme';
import { TREATMENT_VISUAL, type TreatmentType } from '../../constants/treatmentVisuals';
import type { ScheduleItem } from '../../context/MedsContext';
import { getScheduleTreatmentId } from '../../context/MedsContext';
import { scheduleAppliesToDate } from '../../utils/scheduleHelpers';
import { useBottomSheetDismiss } from '../../hooks/useBottomSheetDismiss';

export type CalendarDepletionAlert = { date: string; inventoryItemName: string; pillsLeft?: number };

type DayChip = {
  id: string;
  label: string;
  color: string;
  textColor: string;
  kind: 'schedule' | 'alert';
};

type Props = {
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  schedules: ScheduleItem[];
  treatments: { id: string; name: string; type?: TreatmentType }[];
  depletionAlerts: CalendarDepletionAlert[];
  labelForSchedule: (sch: ScheduleItem) => string;
};

const MAX_CHIPS = 2;
const WEEK_STARTS_ON = 1 as const;
const CELL_GAP = 3;
const CELL_RADIUS = 8;
const WEEK_ROW_HEIGHT = 80;
const MIN_WEEK_ROW_HEIGHT = 36;

function weekdayLabels(t: (key: string) => string): string[] {
  return ['1', '2', '3', '4', '5', '6', '7'].map(k => t(`calendar.weekdayShort.${k}`));
}

export function AndroidStyleMonthCalendar({
  selectedDate,
  onSelectDate,
  schedules,
  treatments,
  depletionAlerts,
  labelForSchedule,
}: Props) {
  const { t } = useTranslation();
  const [visibleMonth, setVisibleMonth] = useState(() =>
    startOfMonth(parseISO(selectedDate)),
  );
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => visibleMonth.getFullYear());
  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [gridLayoutEpoch, setGridLayoutEpoch] = useState(0);
  const [gridViewportH, setGridViewportH] = useState(0);

  // Po powrocie z widoku dnia RN czasem nie przelicza flex — wymuś odświeżenie siatki.
  useFocusEffect(
    useCallback(() => {
      setGridLayoutEpoch(epoch => epoch + 1);
    }, []),
  );

  useEffect(() => {
    if (!monthPickerOpen) return;
    setPickerYear(visibleMonth.getFullYear());
    setYearPickerOpen(false);
  }, [monthPickerOpen, visibleMonth]);

  const closeMonthPicker = () => setMonthPickerOpen(false);
  const { panHandlers: pickerPanHandlers, translateY: pickerTranslateY } =
    useBottomSheetDismiss(closeMonthPicker);

  const monthNames = t('calendar.monthNames', { returnObjects: true }) as string[];
  const monthTitle = monthNames[visibleMonth.getMonth()] ?? format(visibleMonth, 'MMMM');

  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(visibleMonth), { weekStartsOn: WEEK_STARTS_ON });
    const end = endOfWeek(endOfMonth(visibleMonth), { weekStartsOn: WEEK_STARTS_ON });
    return eachDayOfInterval({ start, end });
  }, [visibleMonth]);

  const weeks = useMemo(() => {
    const rows: Date[][] = [];
    for (let i = 0; i < gridDays.length; i += 7) {
      rows.push(gridDays.slice(i, i + 7));
    }
    return rows;
  }, [gridDays]);

  const chipsByDate = useMemo(() => {
    const map = new Map<string, DayChip[]>();

    const push = (dateStr: string, chip: DayChip) => {
      const list = map.get(dateStr) ?? [];
      list.push(chip);
      map.set(dateStr, list);
    };

    const alertDatesSeen = new Set<string>();
    depletionAlerts.forEach(alert => {
      if (alertDatesSeen.has(alert.date)) return;
      alertDatesSeen.add(alert.date);
      push(alert.date, {
        id: `alert-${alert.date}`,
        label: t('caretaker.calendar.alertLowStock'),
        color: Theme.colors.accentOrangeText,
        textColor: Theme.colors.surfaceWhite,
        kind: 'alert',
      });
    });

    const windowStart = gridDays[0];
    const windowEnd = gridDays[gridDays.length - 1];
    const windowDays = eachDayOfInterval({ start: windowStart, end: windowEnd });

    windowDays.forEach(day => {
      const dateStr = format(day, 'yyyy-MM-dd');
      schedules
        .filter(s => scheduleAppliesToDate(s, dateStr))
        .forEach(sch => {
          const tid = getScheduleTreatmentId(sch);
          const treatmentType = treatments.find(tr => tr.id === tid)?.type;
          const accent =
            treatmentType && TREATMENT_VISUAL[treatmentType]
              ? TREATMENT_VISUAL[treatmentType].accent
              : Theme.colors.primaryLimeDark;
          push(dateStr, {
            id: sch.id,
            label: labelForSchedule(sch),
            color: accent,
            textColor: Theme.colors.surfaceWhite,
            kind: 'schedule',
          });
        });
    });

    return map;
  }, [depletionAlerts, schedules, treatments, gridDays, labelForSchedule, t]);

  const selectedParsed = parseISO(selectedDate);
  const rowCount = weeks.length;
  const gridGaps = CELL_GAP * (rowCount + 1);
  const fittedRowHeight =
    gridViewportH > 0 ? Math.floor((gridViewportH - gridGaps) / Math.max(rowCount, 1)) : WEEK_ROW_HEIGHT;
  const needsScroll = gridViewportH > 0 && fittedRowHeight < MIN_WEEK_ROW_HEIGHT;
  const weekRowHeight = needsScroll
    ? WEEK_ROW_HEIGHT
    : Math.max(MIN_WEEK_ROW_HEIGHT, fittedRowHeight || WEEK_ROW_HEIGHT);
  const compactRows = weekRowHeight < 68;
  const gridBodyMinHeight = needsScroll
    ? rowCount * WEEK_ROW_HEIGHT + gridGaps
    : gridViewportH || rowCount * WEEK_ROW_HEIGHT + gridGaps;

  const goPrevMonth = () => setVisibleMonth(m => addMonths(m, -1));
  const goNextMonth = () => setVisibleMonth(m => addMonths(m, 1));

  const monthSwipeHandlers = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 32 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.8,
        onPanResponderTerminationRequest: () => true,
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx < -48 || gesture.vx < -0.4) goNextMonth();
          else if (gesture.dx > 48 || gesture.vx > 0.4) goPrevMonth();
        },
      }).panHandlers,
    [],
  );

  const pickMonth = (monthIndex: number) => {
    const next = new Date(pickerYear, monthIndex, 1);
    setVisibleMonth(next);
    setMonthPickerOpen(false);
  };

  const pickYear = (year: number) => {
    setPickerYear(year);
    setYearPickerOpen(false);
    setVisibleMonth(m => new Date(year, m.getMonth(), 1));
  };

  const yearOptions = useMemo(() => {
    const base = pickerYear;
    const years: number[] = [];
    for (let y = base - 6; y <= base + 6; y += 1) {
      if (y >= 2000 && y <= 2100) years.push(y);
    }
    return years;
  }, [pickerYear]);

  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <Pressable
          onPress={goPrevMonth}
          style={styles.navBtn}
          accessibilityRole="button"
          accessibilityLabel={t('calendar.prevMonth')}
        >
          <MaterialIcons name="chevron-left" size={28} color={Theme.colors.textDark} />
        </Pressable>

        <Pressable
          style={styles.monthTitleBtn}
          onPress={() => setMonthPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('calendar.pickMonth')}
        >
          <Text style={styles.monthTitle}>{monthTitle}</Text>
          <MaterialIcons name="arrow-drop-down" size={28} color={Theme.colors.textDark} />
        </Pressable>

        <Pressable
          onPress={goNextMonth}
          style={styles.navBtn}
          accessibilityRole="button"
          accessibilityLabel={t('calendar.nextMonth')}
        >
          <MaterialIcons name="chevron-right" size={28} color={Theme.colors.textDark} />
        </Pressable>
      </View>

      <View style={styles.weekdayRow}>
        {weekdayLabels(t).map(label => (
          <View key={label} style={styles.weekdayCell}>
            <Text style={styles.weekdayText}>{label}</Text>
          </View>
        ))}
      </View>

      <View
        style={styles.gridSwipeClip}
        onLayout={e => {
          const nextH = Math.round(e.nativeEvent.layout.height);
          setGridViewportH(prev => (prev === nextH ? prev : nextH));
        }}
      >
        <ScrollView
          style={styles.gridScroll}
          contentContainerStyle={needsScroll ? undefined : styles.gridScrollContentFit}
          scrollEnabled={needsScroll}
          nestedScrollEnabled
          showsVerticalScrollIndicator={needsScroll}
        >
          <View
            key={`grid-${format(visibleMonth, 'yyyy-MM')}-${gridLayoutEpoch}`}
            style={[
              styles.gridBody,
              { minHeight: gridBodyMinHeight },
              !needsScroll && gridViewportH > 0 ? { height: gridViewportH } : null,
            ]}
            {...monthSwipeHandlers}
          >
            {weeks.map(week => {
              const weekKey = format(week[0], 'yyyy-MM-dd');
              return (
              <View
                key={weekKey}
                style={[
                  styles.weekRow,
                  { minHeight: weekRowHeight, height: needsScroll ? weekRowHeight : undefined },
                  !needsScroll && styles.weekRowFit,
                ]}
              >
                {week.map(day => {
                  const dateStr = format(day, 'yyyy-MM-dd');
                  const isSelected = isSameDay(day, selectedParsed);
                  const isTodayDate = isToday(day);
                  const chips = chipsByDate.get(dateStr) ?? [];
                  const visibleChips = chips.slice(0, compactRows ? 1 : MAX_CHIPS);
                  const extra = chips.length - visibleChips.length;

                  return (
                    <Pressable accessibilityRole="button"
                      key={dateStr}
                      style={[
                        styles.dayCell,
                        compactRows && styles.dayCellCompact,
                        isSelected && styles.dayCellSelected,
                      ]}
                      onPress={() => onSelectDate(dateStr)}
                      accessibilityLabel={t('calendar.dayA11y', { day: format(day, 'd'), status: format(day, 'EEEE') })}
                      accessibilityState={{ selected: isSelected }}
                    >
                      <View style={styles.dayNumberWrap}>
                        {isTodayDate ? (
                          <View style={[styles.todayPill, compactRows && styles.todayPillCompact]}>
                            <Text style={styles.todayPillText}>{format(day, 'd')}</Text>
                          </View>
                        ) : (
                          <Text style={[styles.dayNumber, isSelected && styles.dayNumberSelected]}>
                            {format(day, 'd')}
                          </Text>
                        )}
                      </View>

                      <View style={styles.chipColumn}>
                        {visibleChips.map(chip => (
                          <View
                            key={chip.id}
                            style={[styles.eventChip, { backgroundColor: chip.color }]}
                          >
                            <Text
                              style={[styles.eventChipText, { color: chip.textColor }]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {chip.label}
                            </Text>
                          </View>
                        ))}
                        {extra > 0 && (
                          <Text style={styles.moreEvents} numberOfLines={1}>
                            {t('calendar.moreEvents', { count: extra })}
                          </Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              );
            })}
          </View>
        </ScrollView>
      </View>

      <Modal visible={monthPickerOpen} transparent animationType="slide" onRequestClose={closeMonthPicker}>
        <Pressable accessibilityRole="button" style={styles.pickerBackdrop} onPress={closeMonthPicker}>
          <Animated.View
            style={[styles.pickerSheet, { transform: [{ translateY: pickerTranslateY }] }]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityViewIsModal
              onPress={e => e.stopPropagation()}
            >
              <View style={styles.pickerHandle} {...pickerPanHandlers}>
                <View style={styles.pickerHandleBar} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                onPress={closeMonthPicker}
                style={styles.pickerCloseBtn}
              >
                <Text style={styles.pickerCloseText}>{t('common.close')}</Text>
              </Pressable>
              <Pressable
                style={styles.pickerYearBtn}
                onPress={() => setYearPickerOpen(open => !open)}
                accessibilityRole="button"
                accessibilityLabel={t('calendar.pickYear')}
              >
                <Text style={styles.pickerTitle}>{pickerYear}</Text>
                <MaterialIcons
                  name={yearPickerOpen ? 'arrow-drop-up' : 'arrow-drop-down'}
                  size={28}
                  color={Theme.colors.textDark}
                />
              </Pressable>
              <ScrollView style={styles.pickerScroll} keyboardShouldPersistTaps="handled">
                {yearPickerOpen
                  ? yearOptions.map(year => {
                      const active = year === pickerYear;
                      return (
                        <Pressable accessibilityRole="button"
                          key={year}
                          style={[styles.pickerRow, active && styles.pickerRowActive]}
                          onPress={() => pickYear(year)}
                        >
                          <Text style={[styles.pickerRowText, active && styles.pickerRowTextActive]}>
                            {year}
                          </Text>
                        </Pressable>
                      );
                    })
                  : monthNames.map((name, idx) => {
                      const active =
                        idx === visibleMonth.getMonth() && pickerYear === visibleMonth.getFullYear();
                      return (
                        <Pressable accessibilityRole="button"
                          key={name}
                          style={[styles.pickerRow, active && styles.pickerRowActive]}
                          onPress={() => pickMonth(idx)}
                        >
                          <Text style={[styles.pickerRowText, active && styles.pickerRowTextActive]}>
                            {name}
                          </Text>
                        </Pressable>
                      );
                    })}
              </ScrollView>
              <Pressable accessibilityRole="button"
                style={styles.todayBtn}
                onPress={() => {
                  const now = new Date();
                  setVisibleMonth(startOfMonth(now));
                  onSelectDate(format(now, 'yyyy-MM-dd'));
                  closeMonthPicker();
                }}
              >
                <Text style={styles.todayBtnText}>{t('calendar.today')}</Text>
              </Pressable>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Theme.colors.calendarCanvas,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.s,
    paddingVertical: Theme.spacing.s,
    backgroundColor: Theme.colors.calendarCanvas,
  },
  navBtn: {
    padding: Theme.spacing.s,
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthTitleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    gap: 2,
  },
  monthTitle: {
    fontSize: 22,
    fontWeight: '500',
    color: Theme.colors.textDark,
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingBottom: Theme.spacing.xs,
    backgroundColor: Theme.colors.calendarCanvas,
  },
  weekdayCell: {
    flex: 1,
    paddingVertical: 4,
    alignItems: 'center',
  },
  weekdayText: {
    fontSize: Theme.typography.small,
    fontWeight: '600',
    color: Theme.colors.textLight,
    textTransform: 'uppercase',
  },
  gridSwipeClip: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: Theme.colors.calendarCanvas,
  },
  gridScroll: {
    flex: 1,
  },
  gridScrollContentFit: {
    flexGrow: 1,
  },
  gridBody: {
    flexGrow: 1,
    backgroundColor: Theme.colors.calendarCanvas,
    paddingHorizontal: CELL_GAP,
    paddingTop: CELL_GAP,
    paddingBottom: CELL_GAP,
  },
  weekRow: {
    flexDirection: 'row',
    gap: CELL_GAP,
    marginBottom: CELL_GAP,
    minHeight: MIN_WEEK_ROW_HEIGHT,
  },
  weekRowFit: {
    flex: 1,
  },
  dayCell: {
    flex: 1,
    borderRadius: CELL_RADIUS,
    paddingHorizontal: 3,
    paddingTop: 4,
    paddingBottom: 3,
    minHeight: 36,
    backgroundColor: Theme.colors.calendarCell,
    overflow: 'hidden',
  },
  dayCellCompact: {
    paddingTop: 2,
    paddingBottom: 2,
  },
  dayCellSelected: {
    borderWidth: 2,
    borderColor: Theme.colors.primaryLimeDark,
    paddingHorizontal: 1,
    paddingTop: 2,
  },
  dayNumberWrap: {
    alignItems: 'center',
    marginBottom: 3,
    flexShrink: 0,
  },
  dayNumber: {
    fontSize: Theme.typography.caption,
    fontWeight: '500',
    color: Theme.colors.textDark,
    textAlign: 'center',
    minWidth: 28,
    paddingVertical: 2,
  },
  dayNumberSelected: {
    fontWeight: '700',
    color: Theme.colors.primaryLimeDark,
  },
  todayPill: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Theme.colors.primaryLime,
    borderWidth: 1,
    borderColor: Theme.colors.primaryLimeDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  todayPillCompact: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
  },
  todayPillText: {
    fontSize: Theme.typography.caption,
    fontWeight: '700',
    color: Theme.colors.textDark,
  },
  chipColumn: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
    overflow: 'hidden',
  },
  eventChip: {
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 3,
    justifyContent: 'center',
  },
  eventChipText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 12,
  },
  moreEvents: {
    fontSize: 12,
    color: Theme.colors.textLight,
    paddingLeft: 2,
    fontWeight: '600',
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 60, 83, 0.45)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: Theme.colors.calendarCell,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '72%',
    padding: Theme.spacing.m,
    paddingBottom: Theme.spacing.xl,
  },
  pickerHandle: {
    alignSelf: 'center',
    width: 56,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Theme.spacing.s,
  },
  pickerHandleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Theme.colors.border,
  },
  pickerCloseBtn: {
    alignSelf: 'flex-end',
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    paddingHorizontal: Theme.spacing.s,
    marginBottom: Theme.spacing.s,
  },
  pickerCloseText: {
    fontSize: Theme.typography.body,
    fontWeight: '700',
    color: Theme.colors.primaryLimeDark,
  },
  pickerYearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    marginBottom: Theme.spacing.m,
    minHeight: 48,
  },
  pickerRow: {
    paddingVertical: 12,
    paddingHorizontal: Theme.spacing.m,
    borderRadius: Theme.borderRadius.medium,
  },
  pickerRowActive: {
    backgroundColor: Theme.colors.primaryLime,
  },
  pickerRowText: {
    fontSize: Theme.typography.body,
    color: Theme.colors.textDark,
  },
  pickerRowTextActive: {
    fontWeight: '700',
    color: Theme.colors.primaryLimeDark,
  },
  todayBtn: {
    marginTop: Theme.spacing.m,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: Theme.spacing.l,
  },
  todayBtnText: {
    fontSize: Theme.typography.body,
    fontWeight: '700',
    color: Theme.colors.primaryLimeDark,
  },
  pickerTitle: {
    fontSize: Theme.typography.title,
    fontWeight: '700',
    color: Theme.colors.textDark,
    textAlign: 'center',
  },
  pickerScroll: {
    maxHeight: 320,
  },
});
