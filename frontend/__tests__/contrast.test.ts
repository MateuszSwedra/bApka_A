import { Theme } from '../constants/theme';
import { OnboardingPalette } from '../constants/onboardingTheme';
import { TREATMENT_TYPE_ORDER, TREATMENT_VISUAL } from '../constants/treatmentVisuals';
import { contrastRatio } from '../utils/contrast';

describe('WCAG AA contrast tokens', () => {
  it('keeps body and secondary text at least 4.5:1 on light surfaces', () => {
    expect(contrastRatio(Theme.colors.textDark, Theme.colors.surfaceWhite)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(Theme.colors.textLight, Theme.colors.surfaceWhite)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(Theme.colors.textLight, Theme.colors.surfaceGrey)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(Theme.colors.placeholder, Theme.colors.surfaceGrey)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(Theme.colors.accentOrangeText, Theme.colors.surfaceWhite)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(OnboardingPalette.placeholder, OnboardingPalette.background)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps control borders at least 3:1 against white', () => {
    expect(contrastRatio(Theme.colors.border, Theme.colors.surfaceWhite)).toBeGreaterThanOrEqual(3);
  });

  it('keeps the current-time line and chart bars at least 3:1 against white', () => {
    expect(contrastRatio(Theme.colors.accentOrangeGraphic, Theme.colors.surfaceWhite)).toBeGreaterThanOrEqual(3);
  });

  // Tekst i jego tło: kolor soft z palety nałożony na biel.
  it.each([
    [Theme.colors.primaryLimeDark, '#E5EAED'],
    [Theme.colors.accentOrangeText, '#FBEDD8'],
    ['#3B6B82', '#E5EDF1'],
    ['#4C6E4C', '#E7EDE7'],
  ])('keeps avatar initials %s at least 4.5:1 on %s', (text, background) => {
    expect(contrastRatio(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps SOS text at least 4.5:1', () => {
    expect(contrastRatio('#FFFFFF', Theme.colors.sosBackground)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeGreaterThanOrEqual(7);
  });

  it.each(TREATMENT_TYPE_ORDER)('keeps white text on the %s accent at least 4.5:1', (type) => {
    expect(contrastRatio('#FFFFFF', TREATMENT_VISUAL[type].accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps white text on the senior SOS tile at least 4.5:1', () => {
    expect(contrastRatio('#FFFFFF', '#D32F2F')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps calendar days outside the month and past events at least 4.5:1', () => {
    expect(contrastRatio(Theme.colors.calendarOutsideDay, Theme.colors.calendarCanvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(Theme.colors.textLight, Theme.colors.surfaceGrey)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps high-contrast body text at AAA 7:1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeGreaterThanOrEqual(7);
    expect(contrastRatio('#1A1A1A', '#FFFFFF')).toBeGreaterThanOrEqual(7);
  });
});
