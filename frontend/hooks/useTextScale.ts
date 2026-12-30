import { useWindowDimensions } from 'react-native';
import { isLargeText, layoutScaleFor } from '../utils/textScale';

/** Rozmiar czcionki z ustawień telefonu przełożony na wymiary układu. */
export function useTextScale(): { scale: number; largeText: boolean } {
  const { fontScale } = useWindowDimensions();
  return { scale: layoutScaleFor(fontScale), largeText: isLargeText(fontScale) };
}
