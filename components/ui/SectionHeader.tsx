import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing, TouchTargets, TypeScale } from '@/theme/tokens'

export interface SectionHeaderProps {
  title: string
  actionLabel?: string
  onAction?: () => void
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  actionLabel,
  onAction,
}) => (
  <View style={styles.row}>
    <Text style={styles.title} numberOfLines={1}>
      {title}
    </Text>
    {actionLabel && onAction ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        hitSlop={Spacing.sm}
        onPress={onAction}
        style={styles.actionBtn}
      >
        <Text style={styles.actionText}>{actionLabel}</Text>
      </Pressable>
    ) : null}
  </View>
)

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TouchTargets.minTouch,
    gap: Spacing.sm,
  },
  title: {
    ...TypeScale.headline,
    flex: 1,
  },
  actionBtn: {
    minHeight: TouchTargets.minTouch,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
  actionText: {
    ...TypeScale.caption,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.lime,
  },
})
