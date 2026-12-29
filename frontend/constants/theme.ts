/**
 * Globalny motyw UI - wartości zsynchronizowane z onboardingiem / logowaniem
 * (`onboardingTheme.ts`: niebieski #456882 / #1B3C53, pomarańcz #E9A43D, tło #F9F3EF).
 * Nazwy `primaryLime*` zachowane dla kompatybilności z istniejącymi importami (dawniej zieleń).
 */
export const Theme = {
  colors: {
    primaryLime: '#C8E0F0',
    primaryLimeDark: '#456882',
    accentOrange: '#E9A43D',
    /** Tekst i ikony na jasnym tle — #E9A43D nie spełnia 4.5:1 / 3:1. */
    accentOrangeText: '#8A4B08',
    /** Linie, kropki i słupki wykresów na jasnym tle — min. 3:1 (WCAG 1.4.11). */
    accentOrangeGraphic: '#B8690B',
    background: '#FFFFFF',
    surfaceGrey: '#F9F3EF',
    surfaceWhite: '#FFFFFF',
    textDark: '#1B3C53',
    textLight: '#3D5A70',
    placeholder: '#3D5A70',
    border: '#5A7384',
    success: '#456882',
    badgeSuccessBackground: 'rgba(69, 104, 130, 0.14)',
    badgeWarningBackground: 'rgba(233, 164, 61, 0.2)',
    surfaceSoftOrange: 'rgba(233, 164, 61, 0.18)',
    surfaceWarmHighlight: '#FFF8F6',
    schedulePendingBackground: 'rgba(233, 164, 61, 0.14)',
    schedulePendingText: '#8A4B08',
    sosBackground: '#7F1D1D',
    sosText: '#FFFFFF',
    shadowNeutral: 'rgba(27, 60, 83, 0.12)',
    /** Tło siatki kalendarza opiekuna (jaśniejsze, między bielą a beżem). */
    calendarCanvas: '#F7F6F4',
    /** Kafelek dnia - beż (spójny z surfaceGrey). */
    calendarCell: '#F9F3EF',
    /** Numery dni spoza miesiąca — jaśniejsze, ale nadal min. 4.5:1 na calendarCanvas. */
    calendarOutsideDay: '#5A6F7E',
  },
  typography: {
    huge: 48,
    largeTitle: 32,
    title: 20,
    body: 16,
    caption: 14,
    small: 12,
  },
  borderRadius: {
    small: 8,
    medium: 12,
    large: 16,
    xlarge: 24,
    round: 9999,
  },
  spacing: {
    xs: 4,
    s: 8,
    m: 16,
    l: 24,
    xl: 32,
    xxl: 48,
  },
};
