/**
 * Paleta onboardingu - ta sama baza co `Theme` w `theme.ts` (spójna marka w całej aplikacji).
 */
export const OnboardingPalette = {
  /** Główne tło ekranów */
  background: '#F9F3EF',
  /** Elementy dekoracyjne / drugi plan */
  surfaceMuted: '#D2C1B6',
  surface: '#FFFFFF',
  textPrimary: '#1B3C53',
  textSecondary: '#3D5A70',
  /** Placeholder w polach tekstowych — kontrast AA na kremowym tle. */
  placeholder: '#3D5A70',
  /** Średni ton marki (gradient + akcenty) */
  primary: '#456882',
  /** Ciemny ton marki */
  primaryDark: '#1B3C53',
  /** Alias pod istniejące importy `navy` */
  navy: '#1B3C53',
  /** Małe akcenty (obramowania, ikony) */
  accent: '#E9A43D',
  accentText: '#8A4B08',
  /** Alias pod istniejące importy `orange` */
  orange: '#E9A43D',
  border: '#5A7384',
} as const;

/** Główny motyw marki - gradient */
export const OnboardingGradient = {
  colors: ['#456882', '#1B3C53'] as const,
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
};
