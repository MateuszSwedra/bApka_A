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
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { enUS, pl } from 'date-fns/locale';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from 'expo-router';
import { Theme } from '../../constants/theme';
import {
  TREATMENT_VISUAL,
  type TreatmentIconName,
  type TreatmentType,
} from '../../constants/treatmentVisuals';
import type { ScheduleItem } from '../../context/MedsContext';
import { getScheduleTreatmentId } from '../../context/MedsContext';
import { scheduleAppliesToDate, timeToMinutes } from '../../utils/scheduleHelpers';
import { useBottomSheetDismiss } from '../../hooks/useBottomSheetDismiss';
import { useTextScale } from '../../hooks/useTextScale';

export type CalendarDepletionAlert = { date: string; inventoryItemName: string; pillsLeft?: number };

type DayChip = {
  id: string;
  label: string;
  color: string;
  textColor: string;
  /** Typ wpisu rozpoznawalny bez koloru (WCAG 1.4.1). */
  icon: TreatmentIconName;
  /** Pełny opis wpisu dla czytnika ekranu. */
  a11yText: string;
  kind: 'schedule' | 'alert';
};

type Props = {
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  /** Otwiera pełny godzinowy widok dnia (w pionie po kliknięciu dnia, w poziomie przyciskiem w panelu dnia). */
  onOpenDay?: (dateStr: string) => void;
  /** Opcjonalne kliknięcie aktywności w bocznym panelu dnia w trybie poziomym. */
  onEventPress?: (sch: ScheduleItem, dateStr: string) => void;
  schedules: ScheduleItem[];
  treatments: { id: string; name: string; type?: TreatmentType }[];
  depletionAlerts: CalendarDepletionAlert[];
  labelForSchedule: (sch: ScheduleItem) => string;
};

const MAX_CHIPS = 2;
const MAX_LANDSCAPE_BARS = 3;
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
  onOpenDay,
  onEventPress,
  schedules,
  treatments,
  depletionAlerts,
  labelForSchedule,
}: Props) {
  const { t, i18n } = useTranslation();
  const dateLocale = i18n.language.startsWith('pl') ? pl : enUS;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isLandscape = width > height && width >= 560;
  const { scale, largeText } = useTextScale();
  const baseRowHeight = Math.round(WEEK_ROW_HEIGHT * scale);
  const minRowHeight = largeText ? Math.round(56 * scale) : MIN_WEEK_ROW_HEIGHT;
  /** Min. 48 dp — pełny cel dotykowy; więcej, gdy rośnie czcionka. */
  const landscapeRowMinHeight = Math.round(24 + 24 * scale);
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
        icon: 'warning-amber',
        a11yText: depletionAlerts
          .filter(a => a.date === alert.date)
          .map(a => t('caretaker.calendar.alertDepletionWithName', { name: a.inventoryItemName }))
          .join(', '),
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
        .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time))
        .forEach(sch => {
          const tid = getScheduleTreatmentId(sch);
          const treatmentType = treatments.find(tr => tr.id === tid)?.type;
          const visual = treatmentType ? TREATMENT_VISUAL[treatmentType] : undefined;
          const label = labelForSchedule(sch);
          push(dateStr, {
            id: sch.id,
            label,
            color: visual?.accent ?? Theme.colors.primaryLimeDark,
            textColor: Theme.colors.surfaceWhite,
            icon: visual?.icon ?? 'event',
            a11yText: `${sch.time} ${label}`,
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
    gridViewportH > 0 ? Math.floor((gridViewportH - gridGaps) / Math.max(rowCount, 1)) : baseRowHeight;
  const needsScroll = gridViewportH > 0 && fittedRowHeight < minRowHeight;
  const weekRowHeight = needsScroll
    ? baseRowHeight
    : Math.max(minRowHeight, fittedRowHeight || baseRowHeight);
  const compactRows = weekRowHeight < 68 * scale;
  const gridBodyMinHeight = needsScroll
    ? rowCount * baseRowHeight + gridGaps
    : gridViewportH || rowCount * baseRowHeight + gridGaps;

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

  const selectedDaySchedules = useMemo(
    () =>
      schedules
        .filter(s => scheduleAppliesToDate(s, selectedDate))
        .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time)),
    [schedules, selectedDate],
  );

  const selectedDayAlerts = useMemo(
    () => depletionAlerts.filter(a => a.date === selectedDate),
    [depletionAlerts, selectedDate],
  );

  const selectedWeekdayKey = String(selectedParsed.getDay() === 0 ? 7 : selectedParsed.getDay());
  const selectedWeekdayShort = t(`calendar.weekdayShort.${selectedWeekdayKey}`);
  const selectedDayNumber = format(selectedParsed, 'd');
  const todayDayNumber = format(new Date(), 'd');

  const jumpToToday = () => {
    const now = new Date();
    setVisibleMonth(startOfMonth(now));
    onSelectDate(format(now, 'yyyy-MM-dd'));
  };

  const handleDayPress = (day: Date, dateStr: string) => {
    if (isLandscape) {
      if (!isSameMonth(day, visibleMonth)) {
        setVisibleMonth(startOfMonth(day));
      }
      onSelectDate(dateStr);
      return;
    }
    if (onOpenDay) {
      onOpenDay(dateStr);
    } else {
      onSelectDate(dateStr);
    }
  };

  /** Np. „wtorek, 29 grudnia, Dzisiaj, Kończy się lek: Acard, 20:35 Acard”. */
  const dayA11yLabel = (day: Date, chips: DayChip[]) =>
    [
      format(day, 'EEEE, d MMMM', { locale: dateLocale }),
      ...(isToday(day) ? [t('calendar.today')] : []),
      ...(chips.length > 0 ? chips.map(chip => chip.a11yText) : [t('calendar.emptyDay')]),
    ].join(', ');

  const resolveTreatment = (sch: ScheduleItem) => {
    const tid = getScheduleTreatmentId(sch);
    return tid ? treatments.find(tr => tr.id === tid) : undefined;
  };

  // Przy dużej czcionce banery przewijają się razem z listą dnia, żeby nie zasłaniały planu.
  const landscapeAlertsNode =
    selectedDayAlerts.length > 0 ? (
      <View
        style={styles.landscapeAlertsWrap}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        {selectedDayAlerts.map((alert, idx) => (
          <View
            key={`land-alert-${alert.inventoryItemName}-${idx}`}
            style={styles.landscapeAlertBanner}
          >
            <MaterialIcons
              name="warning-amber"
              size={16}
              color={Theme.colors.accentOrangeText}
              style={styles.landscapeAlertIcon}
            />
            <Text style={styles.landscapeAlertText}>
              {typeof alert.pillsLeft === 'number'
                ? t('caretaker.calendar.alertLowStockDetail', {
                    name: alert.inventoryItemName,
                    count: alert.pillsLeft,
                  })
                : t('caretaker.calendar.alertDepletionWithName', {
                    name: alert.inventoryItemName,
                  })}
            </Text>
          </View>
        ))}
      </View>
    ) : null;

  return (
    <View
      style={[
        styles.root,
        isLandscape && { paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      <View style={[styles.toolbar, isLandscape && styles.toolbarLandscape]}>
        <Pressable
          onPress={goPrevMonth}
          style={[styles.navBtn, isLandscape && styles.navBtnLandscape]}
          accessibilityRole="button"
          accessibilityLabel={t('calendar.prevMonth')}
        >
          <MaterialIcons name="chevron-left" size={isLandscape ? 24 : 28} color={Theme.colors.textDark} />
        </Pressable>

        <Pressable
          style={[styles.monthTitleBtn, isLandscape && styles.monthTitleBtnLandscape]}
          onPress={() => setMonthPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('calendar.pickMonth')}
        >
          <Text
            style={[styles.monthTitle, isLandscape && styles.monthTitleLandscape]}
            {...(largeText
              ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 }
              : null)}
          >
            {monthTitle}
          </Text>
          <MaterialIcons name="arrow-drop-down" size={isLandscape ? 24 : 28} color={Theme.colors.textDark} />
        </Pressable>

        <Pressable
          onPress={goNextMonth}
          style={[styles.navBtn, isLandscape && styles.navBtnLandscape]}
          accessibilityRole="button"
          accessibilityLabel={t('calendar.nextMonth')}
        >
          <MaterialIcons name="chevron-right" size={isLandscape ? 24 : 28} color={Theme.colors.textDark} />
        </Pressable>

        {isLandscape ? (
          <Pressable
            onPress={jumpToToday}
            style={styles.todayBadgeBtn}
            accessibilityRole="button"
            accessibilityLabel={t('calendar.today')}
          >
            <View style={styles.todayBadgeBox}>
              <Text style={styles.todayBadgeText}>{todayDayNumber}</Text>
            </View>
          </Pressable>
        ) : null}
      </View>

      {isLandscape ? (
        <View style={styles.landscapeSplit}>
          <View style={styles.landscapeLeftPane} {...monthSwipeHandlers}>
            <View style={styles.weekdayRowLandscape}>
              {weekdayLabels(t).map((label, idx) => (
                <View key={label} style={styles.weekdayCellLandscape}>
                  <Text
                    style={[
                      styles.weekdayTextLandscape,
                      idx === 6 && styles.weekdayTextSunday,
                    ]}
                  >
                    {label}
                  </Text>
                </View>
              ))}
            </View>

            <ScrollView
              key={`grid-land-${format(visibleMonth, 'yyyy-MM')}-${gridLayoutEpoch}`}
              style={styles.landscapeGridScroll}
              contentContainerStyle={styles.landscapeGridBody}
            >
              {weeks.map(week => {
                const weekKey = format(week[0], 'yyyy-MM-dd');
                return (
                  <View
                    key={weekKey}
                    style={[styles.landscapeWeekRow, { minHeight: landscapeRowMinHeight }]}
                  >
                    {week.map(day => {
                      const dateStr = format(day, 'yyyy-MM-dd');
                      const isSelected = isSameDay(day, selectedParsed);
                      const isTodayDate = isToday(day);
                      const inCurrentMonth = isSameMonth(day, visibleMonth);
                      const isSunday = day.getDay() === 0;
                      const chips = chipsByDate.get(dateStr) ?? [];
                      const visibleBars =
                        chips.length > MAX_LANDSCAPE_BARS
                          ? chips.slice(0, MAX_LANDSCAPE_BARS - 1)
                          : chips;
                      const extraBars = chips.length - visibleBars.length;

                      return (
                        <Pressable
                          key={dateStr}
                          accessibilityRole="button"
                          onPress={() => handleDayPress(day, dateStr)}
                          accessibilityLabel={dayA11yLabel(day, chips)}
                          accessibilityState={{ selected: isSelected }}
                          style={[
                            styles.landscapeDayCell,
                            isSelected && styles.landscapeDayCellSelected,
                          ]}
                        >
                          <View style={styles.landscapeDayNumWrap}>
                            {isTodayDate ? (
                              <View style={styles.landscapeTodayPill}>
                                <Text style={styles.landscapeTodayPillText}>
                                  {format(day, 'd')}
                                </Text>
                              </View>
                            ) : (
                              <Text
                                style={[
                                  styles.landscapeDayNumber,
                                  isSunday && styles.landscapeDayNumberSunday,
                                  !inCurrentMonth && styles.landscapeDayNumberOutside,
                                  isSelected && styles.landscapeDayNumberSelected,
                                ]}
                              >
                                {format(day, 'd')}
                              </Text>
                            )}
                          </View>

                          <View style={styles.landscapeBarsWrap}>
                            {visibleBars.map(bar => (
                              <View
                                key={bar.id}
                                style={[
                                  styles.landscapeEventBar,
                                  { backgroundColor: bar.color, borderColor: bar.color },
                                  !inCurrentMonth && styles.landscapeEventBarOutside,
                                ]}
                              >
                                <MaterialIcons
                                  name={bar.icon}
                                  size={11}
                                  color={inCurrentMonth ? bar.textColor : bar.color}
                                />
                              </View>
                            ))}
                            {extraBars > 0 ? (
                              <Text style={styles.landscapeMoreEvents}>
                                {t('calendar.moreEvents', { count: extraBars })}
                              </Text>
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.landscapeRightPane}>
            <View style={styles.landscapeDayHeader}>
              <View style={styles.landscapeDayTitleRow}>
                <Text style={styles.landscapeSelectedDayNum}>{selectedDayNumber}</Text>
                <Text style={styles.landscapeSelectedWeekday}>
                  {selectedWeekdayShort}
                </Text>
              </View>

              {onOpenDay ? (
                <Pressable
                  onPress={() => onOpenDay(selectedDate)}
                  style={styles.landscapeOpenDayBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t('calendar.openDayView')}
                >
                  <Text style={styles.landscapeOpenDayText}>
                    {t('calendar.openDayView')}
                  </Text>
                  <MaterialIcons
                    name="chevron-right"
                    size={18}
                    color={Theme.colors.primaryLimeDark}
                  />
                </Pressable>
              ) : null}
            </View>

            {!largeText ? landscapeAlertsNode : null}

            <ScrollView
              style={styles.landscapeAgendaScroll}
              contentContainerStyle={styles.landscapeAgendaContent}
              showsVerticalScrollIndicator
            >
              {largeText ? landscapeAlertsNode : null}
              {selectedDaySchedules.length === 0 ? (
                <Text style={styles.landscapeEmptyText}>{t('calendar.emptyDay')}</Text>
              ) : (
                selectedDaySchedules.map(sch => {
                  const treatment = resolveTreatment(sch);
                  const visual =
                    treatment?.type && TREATMENT_VISUAL[treatment.type]
                      ? TREATMENT_VISUAL[treatment.type]
                      : null;
                  const accent = visual?.accent ?? Theme.colors.primaryLimeDark;
                  const icon = visual?.icon ?? ('event' as const);
                  const label = labelForSchedule(sch);
                  const isMed = treatment?.type === 'MEDICATION';
                  const doseText =
                    isMed && sch.dosage?.trim()
                      ? `${sch.dosage.trim()} ${t('schedule.add.dosageUnit')}`
                      : null;

                  return (
                    <Pressable
                      key={sch.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${sch.time}, ${label}${doseText ? `, ${doseText}` : ''}`}
                      onPress={() => {
                        if (onEventPress) {
                          onEventPress(sch, selectedDate);
                        } else if (onOpenDay) {
                          onOpenDay(selectedDate);
                        }
                      }}
                      style={({ pressed }) => [
                        styles.landscapeAgendaCard,
                        pressed && styles.landscapeAgendaCardPressed,
                      ]}
                    >
                      <View style={[styles.landscapeAgendaStripe, { backgroundColor: accent }]} />
                      <Text style={styles.landscapeAgendaTime}>{sch.time}</Text>
                      <MaterialIcons name={icon} size={20} color={accent} />
                      <View style={styles.landscapeAgendaBody}>
                        <Text style={styles.landscapeAgendaName}>
                          {label}
                        </Text>
                        {doseText ? (
                          <Text style={styles.landscapeAgendaDose}>
                            {doseText}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      ) : (
        <>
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
                          onPress={() => handleDayPress(day, dateStr)}
                          accessibilityLabel={dayA11yLabel(day, chips)}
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
        </>
      )}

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
    minHeight: 28,
    borderRadius: 14,
    backgroundColor: Theme.colors.primaryLime,
    borderWidth: 1,
    borderColor: Theme.colors.primaryLimeDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  todayPillCompact: {
    minWidth: 22,
    minHeight: 22,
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
  toolbarLandscape: {
    paddingVertical: 2,
    paddingHorizontal: Theme.spacing.s,
  },
  navBtnLandscape: {
    padding: 4,
    minWidth: 48,
    minHeight: 48,
  },
  monthTitleBtnLandscape: {
    minHeight: 48,
  },
  monthTitleLandscape: {
    fontSize: 18,
    fontWeight: '700',
  },
  todayBadgeBtn: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  todayBadgeBox: {
    minWidth: 28,
    minHeight: 26,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Theme.colors.textDark,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    backgroundColor: Theme.colors.surfaceWhite,
  },
  todayBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: Theme.colors.textDark,
  },
  landscapeSplit: {
    flex: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  landscapeLeftPane: {
    flex: 1.05,
    paddingHorizontal: Theme.spacing.xs,
    paddingBottom: Theme.spacing.xs,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: Theme.colors.border,
  },
  weekdayRowLandscape: {
    flexDirection: 'row',
    paddingBottom: 2,
  },
  weekdayCellLandscape: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },
  weekdayTextLandscape: {
    fontSize: 11,
    fontWeight: '700',
    color: Theme.colors.textLight,
    textTransform: 'uppercase',
  },
  weekdayTextSunday: {
    color: Theme.colors.accentOrangeText,
  },
  landscapeGridScroll: {
    flex: 1,
  },
  landscapeGridBody: {
    flexGrow: 1,
    gap: 2,
  },
  landscapeWeekRow: {
    flexGrow: 1,
    flexDirection: 'row',
    gap: 2,
  },
  landscapeDayCell: {
    flex: 1,
    borderRadius: 8,
    paddingTop: 2,
    paddingBottom: 2,
    paddingHorizontal: 2,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  landscapeDayCellSelected: {
    borderColor: Theme.colors.primaryLimeDark,
    backgroundColor: 'rgba(200, 224, 240, 0.35)',
  },
  landscapeDayNumWrap: {
    minHeight: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  landscapeDayNumber: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.textDark,
    lineHeight: 16,
  },
  landscapeDayNumberSunday: {
    color: Theme.colors.accentOrangeText,
  },
  landscapeDayNumberOutside: {
    color: Theme.colors.calendarOutsideDay,
    fontWeight: '400',
  },
  landscapeDayNumberSelected: {
    fontWeight: '800',
    color: Theme.colors.primaryLimeDark,
  },
  landscapeTodayPill: {
    minWidth: 20,
    minHeight: 20,
    borderRadius: 6,
    backgroundColor: Theme.colors.primaryLimeDark,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  landscapeTodayPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: Theme.colors.surfaceWhite,
    lineHeight: 14,
  },
  landscapeBarsWrap: {
    width: '88%',
    marginTop: 2,
    gap: 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  landscapeEventBar: {
    flex: 1,
    height: 14,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Dni spoza miesiąca: sam kontur zamiast przezroczystości, żeby ikona zachowała kontrast. */
  landscapeEventBarOutside: {
    backgroundColor: 'transparent',
  },
  landscapeMoreEvents: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: Theme.colors.textDark,
  },
  landscapeRightPane: {
    flex: 0.95,
    paddingHorizontal: Theme.spacing.m,
    paddingTop: 2,
    overflow: 'hidden',
  },
  landscapeDayHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Theme.spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Theme.colors.border,
  },
  landscapeDayTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Theme.spacing.xs,
  },
  landscapeSelectedDayNum: {
    fontSize: 22,
    fontWeight: '800',
    color: Theme.colors.textDark,
  },
  landscapeSelectedWeekday: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.colors.textLight,
    textTransform: 'uppercase',
  },
  landscapeOpenDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: Theme.borderRadius.round,
    backgroundColor: Theme.colors.surfaceWhite,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    gap: 2,
  },
  landscapeOpenDayText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.primaryLimeDark,
  },
  landscapeAlertsWrap: {
    paddingVertical: Theme.spacing.xs,
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Theme.colors.border,
  },
  landscapeAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF7E8',
    borderRadius: Theme.borderRadius.small,
    borderWidth: 1,
    borderColor: Theme.colors.accentOrange,
    borderLeftWidth: 4,
    borderLeftColor: Theme.colors.accentOrangeText,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  landscapeAlertIcon: {
    flexShrink: 0,
  },
  landscapeAlertText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.accentOrangeText,
    lineHeight: 16,
  },
  landscapeAgendaScroll: {
    flex: 1,
  },
  landscapeAgendaContent: {
    paddingTop: Theme.spacing.s,
    paddingBottom: 84,
    gap: Theme.spacing.xs,
  },
  landscapeEmptyText: {
    fontSize: Theme.typography.caption,
    color: Theme.colors.textLight,
    marginTop: Theme.spacing.s,
  },
  landscapeAgendaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    backgroundColor: Theme.colors.surfaceWhite,
    borderRadius: Theme.borderRadius.medium,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 8,
  },
  landscapeAgendaCardPressed: {
    opacity: 0.85,
  },
  landscapeAgendaStripe: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: 2,
  },
  landscapeAgendaTime: {
    fontSize: Theme.typography.caption,
    fontWeight: '800',
    color: Theme.colors.textDark,
    minWidth: 44,
  },
  landscapeAgendaBody: {
    flex: 1,
  },
  landscapeAgendaName: {
    fontSize: Theme.typography.caption,
    fontWeight: '700',
    color: Theme.colors.textDark,
  },
  landscapeAgendaDose: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textLight,
  },
});
