import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import { Theme } from '../../constants/theme';
import { useTextScale } from '../../hooks/useTextScale';
import { MoodIcon } from '../mood/MoodIcon';
import { MOOD_VISUAL, parseMood } from '../../constants/moodVisual';

export type TodayDoseStats = {
  taken: number;
  late: number;
  missed: number;
  pending: number;
  total: number;
};

type Accent = { solid: string; soft: string };

const STAT_CONFIG = [
  {
    key: 'taken',
    field: 'taken' as const,
    icon: 'check-circle',
    color: '#1F7A4D',
    activeBg: 'rgba(31, 122, 77, 0.12)',
  },
  {
    key: 'late',
    field: 'late' as const,
    icon: 'schedule',
    color: Theme.colors.accentOrangeText,
    activeBg: Theme.colors.surfaceSoftOrange,
  },
  {
    key: 'missed',
    field: 'missed' as const,
    icon: 'cancel',
    color: '#C23D3D',
    activeBg: 'rgba(194, 61, 61, 0.1)',
  },
  {
    key: 'pending',
    field: 'pending' as const,
    icon: 'radio-button-unchecked',
    color: Theme.colors.primaryLimeDark,
    activeBg: 'rgba(69, 104, 130, 0.1)',
  },
] as const;

type Props = {
  initials: string;
  greeting: string;
  accent: Accent;
  mood?: string | null;
  moodSubtitle?: string | null;
  stats: TodayDoseStats;
  statLabel: (key: string) => string;
  overviewLabel: string;
  emptyDayLabel: string;
};

export function DependentTodayHeroCard({
  initials,
  greeting,
  accent,
  mood,
  moodSubtitle,
  stats,
  statLabel,
  overviewLabel,
  emptyDayLabel,
}: Props) {
  const { scale, largeText } = useTextScale();
  const avatarSize = Math.round(56 * Math.min(scale, 1.7));
  const parsedMood = mood ? parseMood(mood) : null;
  const moodVisual = parsedMood ? MOOD_VISUAL[parsedMood] : null;

  return (
    <View style={styles.wrap}>
      <LinearGradient
        colors={['#FFFFFF', '#F8FAFC']}
        style={styles.card}
      >
        <View style={[styles.accentBar, { backgroundColor: accent.solid }]} />

        <View style={styles.topRow}>
          <View
            style={[
              styles.avatar,
              { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 },
              { borderColor: accent.solid, backgroundColor: accent.soft },
            ]}
          >
            <Text style={[styles.initials, { color: accent.solid }]}>{initials}</Text>
          </View>
          <Text style={styles.greeting}>{greeting}</Text>
        </View>

        {parsedMood && moodVisual && moodSubtitle ? (
          <View
            style={[
              styles.moodStrip,
              { backgroundColor: moodVisual.background, borderColor: moodVisual.ring },
            ]}
          >
            <MoodIcon mood={parsedMood} size="md" />
            <Text style={[styles.moodText, { color: moodVisual.color }]}>{moodSubtitle}</Text>
          </View>
        ) : null}

        <Text style={styles.overviewLabel}>{overviewLabel}</Text>

        {stats.total > 0 ? (
          <View style={[styles.statsRow, largeText && styles.statsRowWrap]}>
            {STAT_CONFIG.map((item, index) => {
              const count = stats[item.field];
              const isActive = count > 0;
              return (
                <View
                  key={item.key}
                  style={[
                    styles.statCell,
                    largeText ? styles.statCellHalf : styles.statCellShared,
                    index < STAT_CONFIG.length - 1 && styles.statCellBorder,
                    isActive && { backgroundColor: item.activeBg },
                  ]}
                >
                  <MaterialIcons
                    name={item.icon as 'check-circle'}
                    size={18}
                    color={isActive ? item.color : Theme.colors.textLight}
                  />
                  <Text
                    style={[
                      styles.statCount,
                      { color: isActive ? item.color : Theme.colors.textLight },
                    ]}
                  >
                    {count}
                  </Text>
                  <Text style={styles.statLabel}>
                    {statLabel(item.key)}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.statsEmpty}>
            <View style={styles.statsEmptyIconWrap}>
              <MaterialIcons name="event-available" size={20} color={Theme.colors.textLight} />
            </View>
            <Text style={styles.statsEmptyText}>{emptyDayLabel}</Text>
          </View>
        )}
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: Theme.spacing.m,
  },
  card: {
    borderRadius: Theme.borderRadius.xlarge,
    padding: Theme.spacing.l,
    paddingLeft: Theme.spacing.l + 4,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    overflow: 'hidden',
    shadowColor: Theme.colors.shadowNeutral,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Theme.spacing.m,
  },
  avatar: {
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  initials: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  greeting: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: Theme.colors.textDark,
    lineHeight: 24,
  },
  moodStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Theme.spacing.m,
    marginTop: Theme.spacing.m,
    paddingVertical: 10,
    paddingHorizontal: Theme.spacing.m,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 1,
  },
  moodText: {
    flex: 1,
    fontSize: Theme.typography.caption,
    fontWeight: '700',
  },
  overviewLabel: {
    marginTop: Theme.spacing.l,
    marginBottom: Theme.spacing.s,
    fontSize: Theme.typography.small,
    fontWeight: '700',
    color: Theme.colors.textLight,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: Theme.colors.surfaceGrey,
    borderRadius: Theme.borderRadius.large,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  statsRowWrap: {
    flexWrap: 'wrap',
  },
  statCellShared: {
    flex: 1,
  },
  statCellHalf: {
    width: '50%',
  },
  statCell: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    gap: 2,
    backgroundColor: Theme.colors.surfaceWhite,
  },
  statCellBorder: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: Theme.colors.border,
  },
  statCount: {
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 26,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.textLight,
    textAlign: 'center',
  },
  statsEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Theme.spacing.s,
    paddingVertical: Theme.spacing.m,
    paddingHorizontal: Theme.spacing.m,
    backgroundColor: Theme.colors.surfaceGrey,
    borderRadius: Theme.borderRadius.large,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    overflow: 'hidden',
  },
  statsEmptyIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Theme.colors.surfaceWhite,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  statsEmptyText: {
    flex: 1,
    flexShrink: 1,
    fontSize: Theme.typography.caption,
    color: Theme.colors.textLight,
    fontWeight: '600',
    lineHeight: 18,
  },
});
