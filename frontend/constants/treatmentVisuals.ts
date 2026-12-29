import React from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Theme } from './theme';

export type TreatmentType =
  | 'MEDICATION'
  | 'BLOOD_SUGAR'
  | 'BLOOD_PRESSURE'
  | 'EXERCISE'
  | 'CUSTOM';

export type TreatmentIconName = React.ComponentProps<typeof MaterialIcons>['name'];

/**
 * Ikona i kolor - do kafelków / wyboru w kalendarzu.
 * Każdy `accent` jest tłem dla białego tekstu, więc musi mieć z bielą min. 4.5:1 (WCAG 1.4.3).
 */
export const TREATMENT_VISUAL: Record<
  TreatmentType,
  { icon: TreatmentIconName; accent: string }
> = {
  MEDICATION: {
    icon: 'medication',
    accent: Theme.colors.primaryLimeDark,
  },
  BLOOD_SUGAR: {
    icon: 'water-drop',
    accent: '#C0392B',
  },
  BLOOD_PRESSURE: {
    icon: 'monitor-heart',
    accent: '#8E44AD',
  },
  EXERCISE: {
    icon: 'directions-run',
    accent: '#1E7B45',
  },
  CUSTOM: {
    icon: 'stars',
    accent: '#9A5B00',
  },
};

export const TREATMENT_TYPE_ORDER: TreatmentType[] = [
  'MEDICATION',
  'BLOOD_SUGAR',
  'BLOOD_PRESSURE',
  'EXERCISE',
  'CUSTOM',
];
