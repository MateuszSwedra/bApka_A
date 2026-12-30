import React from 'react';
import { Text, StyleSheet, ViewStyle, Pressable } from 'react-native';
import { Theme } from '../constants/theme';
import { useOptionalDependentDisplay } from '../context/DependentDisplayContext';

interface Props {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'success' | 'warning' | 'outline';
  size?: 'normal' | 'huge';
  disabled?: boolean;
  style?: ViewStyle | ViewStyle[];
  accessibilityLabel?: string;
}

export function HugeButton({
  title,
  onPress,
  variant = 'primary',
  size = 'normal',
  disabled,
  style,
  accessibilityLabel,
}: Props) {
  const { colors } = useOptionalDependentDisplay();
  const getBackgroundColor = () => {
    if (disabled) return colors.surfaceGrey;
    if (variant === 'success') return colors.primaryLime;
    if (variant === 'warning') return colors.accentOrange;
    if (variant === 'outline') return 'transparent';
    return colors.primaryLimeDark;
  };

  const getTextColor = () => {
    if (disabled) return colors.textLight;
    if (variant === 'outline') return colors.primaryLimeDark;
    if (variant === 'success' || variant === 'warning') return colors.textDark;
    return colors.surfaceWhite;
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: getBackgroundColor() },
        size === 'huge' && styles.hugeContainer,
        variant === 'outline' && styles.outline,
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: getTextColor() },
          size === 'huge' && styles.hugeText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: Theme.borderRadius.large,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.l,
    paddingVertical: Theme.spacing.m,
    minHeight: 64,
  },
  outline: {
    borderWidth: 2,
    borderColor: Theme.colors.primaryLimeDark,
  },
  hugeContainer: {
    width: '100%',
    minHeight: 120,
  },
  text: {
    fontSize: Theme.typography.title,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  hugeText: {
    fontSize: Theme.typography.largeTitle,
  },
});
