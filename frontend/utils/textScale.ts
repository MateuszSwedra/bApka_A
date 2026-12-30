/** Od tej skali układy wielokolumnowe przechodzą w pionowe (WCAG 1.4.4 — tekst do 200%). */
export const LARGE_TEXT_THRESHOLD = 1.2;

/** Górna granica skalowania wymiarów układu; sam tekst skaluje system. */
const MAX_LAYOUT_SCALE = 3;

/** Skala dla wysokości i szerokości mieszczących tekst — nigdy mniejsza niż 1. */
export function layoutScaleFor(fontScale: number | undefined): number {
  if (!fontScale || !Number.isFinite(fontScale)) return 1;
  return Math.min(Math.max(fontScale, 1), MAX_LAYOUT_SCALE);
}

export function isLargeText(fontScale: number | undefined): boolean {
  return layoutScaleFor(fontScale) >= LARGE_TEXT_THRESHOLD;
}
