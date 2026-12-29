import React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Theme } from '../../constants/theme';

type Props = TextInputProps & {
  label: string;
  required?: boolean;
  requiredLabel?: string;
  error?: string;
};

export function FormField({
  label,
  required,
  requiredLabel,
  error,
  style,
  accessibilityLabel,
  ...inputProps
}: Props) {
  const a11yName = [label, required ? requiredLabel : null, error].filter(Boolean).join('. ');

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>
        {label}
        {required && requiredLabel ? ` (${requiredLabel})` : ''}
      </Text>
      <TextInput
        {...inputProps}
        accessibilityLabel={accessibilityLabel ?? a11yName}
        placeholderTextColor={inputProps.placeholderTextColor ?? Theme.colors.placeholder}
        style={[styles.input, error ? styles.inputError : null, style]}
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    marginBottom: Theme.spacing.m,
  },
  label: {
    fontSize: Theme.typography.body,
    fontWeight: '700',
    color: Theme.colors.textDark,
    marginBottom: Theme.spacing.xs,
  },
  input: {
    minHeight: 48,
    borderWidth: 2,
    borderColor: Theme.colors.border,
    borderRadius: Theme.borderRadius.medium,
    paddingHorizontal: Theme.spacing.m,
    paddingVertical: 12,
    fontSize: 16,
    color: Theme.colors.textDark,
    backgroundColor: Theme.colors.surfaceWhite,
  },
  inputError: {
    borderColor: '#7F1D1D',
  },
  error: {
    marginTop: Theme.spacing.xs,
    fontSize: Theme.typography.caption,
    fontWeight: '700',
    color: '#7F1D1D',
  },
});
