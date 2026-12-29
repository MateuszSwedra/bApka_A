import { AccessibilityInfo, Platform } from 'react-native';

export const MIN_TOUCH_TARGET = 48;

export async function announceForAccessibility(message: string): Promise<void> {
  const text = message.trim();
  if (!text) return;
  try {
    AccessibilityInfo.announceForAccessibility(text);
  } catch {
    /* platform may not support announcements */
  }
}

export async function isReduceMotionEnabled(): Promise<boolean> {
  try {
    return await AccessibilityInfo.isReduceMotionEnabled();
  } catch {
    return false;
  }
}

export async function isScreenReaderEnabled(): Promise<boolean> {
  try {
    return await AccessibilityInfo.isScreenReaderEnabled();
  } catch {
    return false;
  }
}

export function applyWebDocumentLanguage(language: string): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const lang = language.toLowerCase().startsWith('en') ? 'en' : 'pl';
  document.documentElement.lang = lang;
  const skip = document.querySelector('.bapka-skip-link');
  if (skip) skip.textContent = lang === 'en' ? 'Skip to content' : 'Przejdź do treści';
}
