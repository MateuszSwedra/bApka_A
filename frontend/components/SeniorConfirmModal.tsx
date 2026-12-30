import React from 'react';
import { Modal, View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Theme } from '../constants/theme';
import { useOptionalDependentDisplay } from '../context/DependentDisplayContext';
import { useTextScale } from '../hooks/useTextScale';

interface Props {
  visible: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmColor?: string;
  showCancel?: boolean;
}

export function SeniorConfirmModal({
  visible,
  title,
  message,
  onConfirm,
  onCancel,
  confirmLabel,
  cancelLabel,
  confirmColor,
  showCancel = true,
}: Props) {
  const { t } = useTranslation();
  const { largeText } = useTextScale();
  const { colors, highContrast } = useOptionalDependentDisplay();
  const resolvedConfirm = confirmLabel ?? t('common.yes');
  const resolvedCancel = cancelLabel ?? t('common.no');
  const resolvedConfirmColor = confirmColor ?? colors.primaryLimeDark;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={styles.overlay} bounces={false}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceWhite,
              borderColor: highContrast ? '#000000' : colors.textDark,
              borderWidth: highContrast ? 4 : 2,
            },
          ]}
        >
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.textDark }]}
          >
            {title}
          </Text>
          <Text style={[styles.message, { color: colors.textDark }]}>{message}</Text>
          <View style={[styles.row, largeText && styles.rowStacked]}>
            {showCancel ? (
              <Pressable
                onPress={onCancel}
                accessibilityRole="button"
                accessibilityLabel={resolvedCancel}
                style={({ pressed }) => [
                  styles.btn,
                  !largeText && styles.btnShared,
                  styles.btnCancel,
                  {
                    backgroundColor: colors.surfaceGrey,
                    borderColor: colors.textDark,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.btnCancelText, { color: colors.textDark }]}>
                  {resolvedCancel}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              accessibilityLabel={resolvedConfirm}
              style={({ pressed }) => [
                styles.btn,
                !largeText && styles.btnShared,
                !largeText && !showCancel && styles.btnSingle,
                { backgroundColor: resolvedConfirmColor },
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.btnConfirmText}>{resolvedConfirm}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 60, 83, 0.55)',
  },
  overlay: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Theme.spacing.l,
  },
  card: {
    borderRadius: Theme.borderRadius.xlarge,
    padding: Theme.spacing.xl,
    width: '100%',
    maxWidth: 420,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: Theme.spacing.m,
  },
  message: {
    fontSize: 22,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 30,
    marginBottom: Theme.spacing.xl,
  },
  row: {
    flexDirection: 'row',
    gap: Theme.spacing.m,
  },
  rowStacked: {
    flexDirection: 'column',
  },
  btnShared: {
    flex: 1,
  },
  btn: {
    paddingHorizontal: Theme.spacing.s,
    paddingVertical: Theme.spacing.xs,
    minHeight: 64,
    borderRadius: Theme.borderRadius.large,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnSingle: {
    flexBasis: '100%',
  },
  btnCancel: {
    borderWidth: 2,
  },
  btnCancelText: {
    fontSize: 24,
    fontWeight: '800',
  },
  btnConfirmText: {
    fontSize: 24,
    fontWeight: '800',
    color: Theme.colors.surfaceWhite,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
});
