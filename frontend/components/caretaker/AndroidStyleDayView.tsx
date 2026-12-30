import React, { useMemo, useRef, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  useWindowDimensions,
  type ViewStyle,
  type LayoutChangeEvent,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { format, isToday } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from 'expo-router';
import { Theme } from '../../constants/theme';
import { TREATMENT_VISUAL, type TreatmentType } from '../../constants/treatmentVisuals';
import type { ScheduleItem } from '../../context/MedsContext';
import { getScheduleTreatmentId } from '../../context/MedsContext';
import { timeToMinutes } from '../../utils/scheduleHelpers';
import {
  isCalendarHourSlotInPast,
  isScheduleItemInPast,
  isCalendarDayInPast,
} from '../../utils/scheduleDateHelpers';
import { parseYmdLocal } from '../../utils/ymdDate';
import { useTextScale } from '../../hooks/useTextScale';
import type { CalendarDepletionAlert } from './AndroidStyleMonthCalendar';
const HOUR_HEIGHT = 64;
const HOURS = 24;
const TIME_GUTTER = 56;
const EVENT_COL_PAD = 4;
const EVENT_COL_RIGHT = 12;
const EVENT_GAP = 4;
const EVENT_DURATION_MIN = 60;
const MIN_EVENT_HEIGHT = 52;

type Props = {
  dateStr: string;
  onBack: () => void;
  schedules: ScheduleItem[];
  treatments: { id: string; name: string; type?: TreatmentType }[];
  depletionAlerts: CalendarDepletionAlert[];
  labelForSchedule: (sch: ScheduleItem) => string;
  onEventPress?: (sch: ScheduleItem) => void;
  onSlotPress?: (hour: number) => void;
  scrollRef?: React.RefObject<ScrollView | null>;
  timelineContentRef?: React.RefObject<View | null>;
};

function hourLabel(hour: number): string {
  return `${hour.toString().padStart(2, '0')}:00`;
}

export function AndroidStyleDayView({
  dateStr,
  onBack,
  schedules,
  treatments,
  depletionAlerts,
  labelForSchedule,
  onEventPress,
  onSlotPress,
  scrollRef: scrollRefProp,
  timelineContentRef: timelineContentRefProp,
}: Props) {
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  // Godziny i wydarzenia rosną razem z czcionką z ustawień telefonu.
  const { scale } = useTextScale();
  const hourHeight = Math.round(HOUR_HEIGHT * scale);
  const timeGutter = Math.round(TIME_GUTTER * scale);
  const scrollBottomPadding = Theme.spacing.xl;
  const [activeSlotHour, setActiveSlotHour] = useState<number | null>(null);
  const [timelineWidth, setTimelineWidth] = useState(0);

  const day = parseYmdLocal(dateStr);
  const monthNames = t('calendar.monthNames', { returnObjects: true }) as string[];
  const monthTitle = monthNames[day.getMonth()] ?? format(day, 'MMMM');
  const weekdayShort = t(`calendar.weekdayShort.${day.getDay() === 0 ? 7 : day.getDay()}`);
  const dayHeader = `${weekdayShort} ${format(day, 'd')}`;
  const dayIsToday = isToday(day);
  const dayIsPast = isCalendarDayInPast(dateStr);

  const daySchedules = useMemo(
    () =>
      schedules
        .filter(s => typeof s.time === 'string' && /^\d{1,2}:\d{2}$/.test(s.time))
        .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time)),
    [schedules],
  );

  const resolveTreatment = useCallback(
    (sch: ScheduleItem) => {
      const tid = getScheduleTreatmentId(sch);
      return (
        treatments.find(tr => tr.id === tid) ??
        (sch.customName ? treatments.find(tr => tr.name === sch.customName) : undefined)
      );
    },
    [treatments],
  );

  const dayAlerts = useMemo(
    () => depletionAlerts.filter(a => a.date === dateStr),
    [depletionAlerts, dateStr],
  );

  const timelineHeight = HOURS * hourHeight;
  const internalScrollRef = useRef<ScrollView>(null);
  const internalContentRef = useRef<View>(null);
  const scrollRef = scrollRefProp ?? internalScrollRef;
  const timelineContentRef = timelineContentRefProp ?? internalContentRef;

  const nowLineTop = useMemo(() => {
    if (!dayIsToday) return null;
    const now = new Date();
    return ((now.getHours() * 60 + now.getMinutes()) / 60) * hourHeight;
  }, [dayIsToday, dateStr, hourHeight]);

  const onTimelineLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setTimelineWidth(w);
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => setActiveSlotHour(null);
    }, []),
  );

  useEffect(() => {
    let y = 0;
    if (dayIsToday) {
      const now = new Date();
      y = Math.max(0, now.getHours() * hourHeight - hourHeight * 2);
    } else if (daySchedules.length > 0) {
      const firstMin = timeToMinutes(daySchedules[0].time);
      y = Math.max(0, (firstMin / 60) * hourHeight - hourHeight);
    }
    const timer = setTimeout(() => scrollRef.current?.scrollTo({ y, animated: false }), 80);
    return () => clearTimeout(timer);
  }, [dateStr, scrollRef, dayIsToday, daySchedules, hourHeight]);

  const effectiveTimelineWidth = timelineWidth > 0 ? timelineWidth : windowWidth - Theme.spacing.m;

  const positionedEvents = useMemo(() => {
    const colLeft = timeGutter + EVENT_COL_PAD;
    const colWidth = Math.max(0, effectiveTimelineWidth - colLeft - EVENT_COL_RIGHT);

    type TimedEvent = {
      sch: ScheduleItem;
      startMin: number;
      endMin: number;
    };

    const result: {
      sch: ScheduleItem;
      top: number;
      height: number;
      left: number;
      width: number;
      accent: string;
      label: string;
    }[] = [];

    const timedEvents: TimedEvent[] = daySchedules.map((sch) => {
      const startMin = timeToMinutes(sch.time);
      return {
        sch,
        startMin,
        endMin: startMin + EVENT_DURATION_MIN,
      };
    });

    const clusters: TimedEvent[][] = [];
    let currentCluster: TimedEvent[] = [];
    let currentClusterEnd = -1;

    for (const ev of timedEvents) {
      if (currentCluster.length === 0) {
        currentCluster = [ev];
        currentClusterEnd = ev.endMin;
        continue;
      }
      if (ev.startMin < currentClusterEnd) {
        currentCluster.push(ev);
        currentClusterEnd = Math.max(currentClusterEnd, ev.endMin);
      } else {
        clusters.push(currentCluster);
        currentCluster = [ev];
        currentClusterEnd = ev.endMin;
      }
    }
    if (currentCluster.length > 0) {
      clusters.push(currentCluster);
    }

    for (const cluster of clusters) {
      const columnEnds: number[] = [];
      const placed = cluster.map((ev) => {
        let columnIndex = columnEnds.findIndex((colEnd) => colEnd <= ev.startMin);
        if (columnIndex < 0) {
          columnIndex = columnEnds.length;
          columnEnds.push(ev.endMin);
        } else {
          columnEnds[columnIndex] = ev.endMin;
        }
        return { ...ev, columnIndex };
      });

      const columnCount = Math.max(1, columnEnds.length);
      const slotWidth =
        columnCount > 1
          ? (colWidth - (columnCount - 1) * EVENT_GAP) / columnCount
          : colWidth;

      for (const ev of placed) {
        const top = (ev.startMin / 60) * hourHeight;
        const height = Math.max((EVENT_DURATION_MIN / 60) * hourHeight, MIN_EVENT_HEIGHT);
        const sch = ev.sch;
        const treatment = resolveTreatment(sch);
        const treatmentType = treatment?.type;
        const accent =
          treatmentType && TREATMENT_VISUAL[treatmentType]
            ? TREATMENT_VISUAL[treatmentType].accent
            : Theme.colors.primaryLimeDark;
        result.push({
          sch,
          top,
          height,
          left: colLeft + ev.columnIndex * (slotWidth + EVENT_GAP),
          width: Math.max(slotWidth, 48),
          accent,
          label: labelForSchedule(sch),
        });
      }
    }

    return result;
  }, [daySchedules, labelForSchedule, resolveTreatment, effectiveTimelineWidth, hourHeight, timeGutter]);

  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <Pressable
          onPress={onBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <MaterialIcons name="arrow-back" size={28} color={Theme.colors.textDark} />
        </Pressable>
        <View style={styles.monthTitleWrap}>
          <Text style={styles.monthTitle}>{monthTitle}</Text>
        </View>
        <View style={styles.toolbarSpacer} />
      </View>

      <View style={styles.dayHeaderRow}>
        <View style={[styles.dayHeaderGutter, { minWidth: timeGutter }]}>
          <Text style={styles.dayHeaderText}>{dayHeader}</Text>
        </View>
        <View style={styles.dayHeaderLine} />
      </View>

      {dayAlerts.length > 0 ? (
        <View
          style={styles.pinnedAlertsWrap}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {dayAlerts.map((alert, i) => (
            <View key={`alert-${alert.inventoryItemName}-${i}`} style={styles.pinnedAlertBanner}>
              <MaterialIcons
                name="warning-amber"
                size={18}
                color={Theme.colors.accentOrangeText}
                style={styles.pinnedAlertIcon}
              />
              <Text style={styles.pinnedAlertText}>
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
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: scrollBottomPadding }}
        showsVerticalScrollIndicator
      >
        <View ref={timelineContentRef} collapsable={false}>
          <View
            style={[styles.timeline, { height: timelineHeight }]}
            onLayout={onTimelineLayout}
          >
            {Array.from({ length: HOURS }, (_, hour) => (
              <View
                key={`grid-${hour}`}
                pointerEvents="none"
                style={[styles.hourGridRow, { top: hour * hourHeight, height: hourHeight }]}
              >
                <Text style={[styles.hourLabel, { width: timeGutter, marginTop: -Math.round(7 * scale) }]}>{hourLabel(hour)}</Text>
                <View style={styles.hourLine} />
              </View>
            ))}
            {onSlotPress
              ? Array.from({ length: HOURS }, (_, hour) => {
                  const hourRowStyle: ViewStyle = {
                    top: hour * hourHeight,
                    height: hourHeight,
                    left: timeGutter,
                  };
                  const slotPast = !dayIsPast && isCalendarHourSlotInPast(dateStr, hour);

                  return (
                    <Pressable
                      key={`slot-${hour}`}
                      disabled={dayIsPast || slotPast}
                      onPress={() => {
                        if (dayIsPast || slotPast) return;
                        onSlotPress(hour);
                      }}
                      onPressIn={() => {
                        if (!dayIsPast && !slotPast) setActiveSlotHour(hour);
                      }}
                      onPressOut={() => setActiveSlotHour(prev => (prev === hour ? null : prev))}
                      style={({ pressed }) => [
                        styles.hourSlot,
                        hourRowStyle,
                        !dayIsPast && !slotPast && pressed ? styles.hourSlotActive : null,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={t('schedule.add.slotA11y', { time: hourLabel(hour) })}
                    >
                      {!dayIsPast && !slotPast && activeSlotHour === hour ? (
                        <View style={styles.slotAddBtn}>
                          <MaterialIcons name="add" size={18} color={Theme.colors.primaryLimeDark} />
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })
              : null}
            {nowLineTop != null ? (
              <View
                pointerEvents="none"
                style={[styles.nowLine, { top: nowLineTop, left: timeGutter - 5 }]}
              >
                <View style={styles.nowDot} />
                <View style={styles.nowBar} />
              </View>
            ) : null}
            <View
              style={[styles.eventsLayer, { height: timelineHeight }]}
              pointerEvents="box-none"
            >
              {positionedEvents.map(({ sch, top, height, left, width, accent, label }) => {
                const eventPast = isScheduleItemInPast(dateStr, sch.time);

                return (
                  <Pressable accessibilityRole="button"
                    key={sch.id}
                    style={[
                      styles.timedEvent,
                      {
                        top,
                        height,
                        left,
                        width,
                        backgroundColor: accent,
                      },
                      eventPast && [styles.timedEventPast, { borderColor: accent, borderLeftColor: accent }],
                    ]}
                    onPress={() => {
                      if (eventPast) return;
                      onEventPress?.(sch);
                    }}
                    disabled={!onEventPress}
                  >
                    <Text
                      style={[styles.timedEventText, eventPast && styles.timedEventTextPast]}
                      numberOfLines={2}
                      ellipsizeMode="tail"
                    >
                      {label}
                    </Text>
                    <Text
                      style={[styles.timedEventTime, eventPast && styles.timedEventTextPast]}
                      numberOfLines={1}
                    >
                      {sch.time}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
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
    paddingHorizontal: Theme.spacing.xs,
    paddingVertical: Theme.spacing.s,
    backgroundColor: Theme.colors.calendarCanvas,
  },
  backBtn: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  monthTitle: {
    fontSize: 22,
    fontWeight: '500',
    color: Theme.colors.textDark,
  },
  toolbarSpacer: {
    width: 48,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: Theme.spacing.s,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Theme.colors.border,
    backgroundColor: Theme.colors.calendarCanvas,
  },
  dayHeaderGutter: {
    paddingRight: Theme.spacing.xs,
    paddingLeft: Theme.spacing.s,
  },
  dayHeaderText: {
    fontSize: Theme.typography.caption,
    fontWeight: '700',
    color: Theme.colors.textDark,
  },
  dayHeaderLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: Theme.colors.border,
    marginRight: Theme.spacing.m,
  },
  scroll: {
    flex: 1,
  },
  pinnedAlertsWrap: {
    backgroundColor: Theme.colors.calendarCanvas,
    paddingHorizontal: Theme.spacing.s,
    paddingVertical: Theme.spacing.xs,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Theme.colors.border,
  },
  pinnedAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Theme.spacing.s,
    backgroundColor: '#FFF7E8',
    borderRadius: Theme.borderRadius.small,
    borderWidth: 1,
    borderColor: Theme.colors.accentOrange,
    borderLeftWidth: 4,
    borderLeftColor: Theme.colors.accentOrangeText,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pinnedAlertIcon: {
    flexShrink: 0,
  },
  pinnedAlertText: {
    flex: 1,
    fontSize: Theme.typography.caption,
    fontWeight: '700',
    color: Theme.colors.accentOrangeText,
    lineHeight: 19,
  },
  timeline: {
    position: 'relative',
    backgroundColor: Theme.colors.surfaceWhite,
    marginHorizontal: Theme.spacing.xs,
    borderRadius: Theme.borderRadius.small,
    overflow: 'hidden',
  },
  hourGridRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  hourLabel: {
    paddingLeft: Theme.spacing.s,
    fontSize: 12,
    color: Theme.colors.textLight,
    fontWeight: '600',
  },
  hourLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: Theme.colors.border,
    marginRight: Theme.spacing.s,
  },
  hourSlot: {
    position: 'absolute',
    right: 0,
    zIndex: 1,
  },
  hourSlotActive: {
    backgroundColor: 'rgba(69, 104, 130, 0.08)',
  },
  slotAddBtn: {
    position: 'absolute',
    right: Theme.spacing.s,
    top: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Theme.colors.surfaceWhite,
    borderWidth: 1,
    borderColor: Theme.colors.primaryLimeDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nowLine: {
    position: 'absolute',
    right: Theme.spacing.s,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 3,
  },
  nowDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Theme.colors.accentOrangeGraphic,
    marginRight: 2,
  },
  nowBar: {
    flex: 1,
    height: 2,
    backgroundColor: Theme.colors.accentOrangeGraphic,
  },
  eventsLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 2,
    elevation: 2,
  },
  timedEvent: {
    position: 'absolute',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: 'flex-start',
    overflow: 'hidden',
    borderLeftWidth: 3,
    borderLeftColor: 'rgba(255,255,255,0.5)',
    elevation: 3,
    shadowColor: Theme.colors.shadowNeutral,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
  },
  /** Minione aktywności: jasne tło z obramowaniem zamiast przezroczystości, która psuła kontrast. */
  timedEventPast: {
    backgroundColor: Theme.colors.surfaceGrey,
    borderWidth: 1,
    borderLeftWidth: 3,
    elevation: 0,
    shadowOpacity: 0,
  },
  timedEventTextPast: {
    color: Theme.colors.textLight,
  },
  timedEventText: {
    fontSize: Theme.typography.small,
    fontWeight: '700',
    color: Theme.colors.surfaceWhite,
    lineHeight: 16,
  },
  timedEventTime: {
    fontSize: 12,
    color: Theme.colors.surfaceWhite,
    marginTop: 2,
    fontWeight: '600',
  },
});
