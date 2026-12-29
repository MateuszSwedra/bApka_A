import React from 'react';
import { Modal, View, Text, StyleSheet, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Theme } from '../constants/theme';
import { MoodIcon } from './mood/MoodIcon';
import type { MoodValue } from '../constants/moodVisual';
import { useOptionalDependentDisplay } from '../context/DependentDisplayContext';

interface Props {
  visible: boolean;
  onPick: (mood: MoodValue) => void;
  onClose: () => void;
}

const MOODS: MoodValue[] = ['sad', 'neutral', 'happy'];

export function MoodPickerModal({ visible, onPick, onClose }: Props) {
  const { t } = useTranslation();
  const { colors, highContrast } = useOptionalDependentDisplay();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay} accessibilityViewIsModal>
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
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textDark }]}>
            {t('mood.pickerTitle')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textLight }]}>{t('mood.pickerSubtitle')}</Text>
          <View style={styles.row}>
            {MOODS.map((mood) => {
              const label = t(`mood.${mood}`);
              return (
                <Pressable
                  key={mood}
                  onPress={() => onPick(mood)}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  style={({ pressed }) => [styles.faceBtn, pressed && styles.pressed]}
                >
                  <MoodIcon mood={mood} size="lg" />
                  <Text style={[styles.faceLabel, { color: colors.textDark }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
            style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
          >
            <Text style={[styles.closeText, { color: colors.textDark }]}>{t('common.cancel')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(27, 60, 83, 0.55)',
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
  },
  subtitle: {
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: Theme.spacing.xs,
    marginBottom: Theme.spacing.l,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: Theme.spacing.l,
    gap: Theme.spacing.s,
  },
  faceBtn: {
    flex: 1,
    alignItems: 'center',
    padding: Theme.spacing.s,
    borderRadius: Theme.borderRadius.large,
    minHeight: 48,
    maxWidth: 120,
  },
  faceLabel: {
    width: '100%',
    fontSize: 16,
    fontWeight: '700',
    marginTop: Theme.spacing.s,
    textAlign: 'center',
  },
  closeBtn: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: Theme.spacing.s,
    paddingHorizontal: Theme.spacing.l,
  },
  closeText: {
    fontSize: 18,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
});
