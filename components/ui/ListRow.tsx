import React from 'react'
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { Colors, Radii, Spacing, TouchTargets, TypeScale } from '@/theme/tokens'
import { triggerHaptic } from '@/lib/haptics'

export interface ListRowProps {
  title: string
  subtitle?: string
  left?: React.ReactNode
  right?: React.ReactNode
  toggle?: {
    value: boolean
    onValueChange: (next: boolean) => void
  }
  showChevron?: boolean
  disabled?: boolean
  onPress?: () => void
}

export const ListRow: React.FC<ListRowProps> = ({
  title,
  subtitle,
  left,
  right,
  toggle,
  showChevron = false,
  disabled = false,
  onPress,
}) => {
  const content = (
    <View style={[styles.row, disabled && styles.disabled]}>
      {left ? <View style={styles.left}>{left}</View> : null}
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>
      {toggle ? (
        <Switch
          value={toggle.value}
          disabled={disabled}
          onValueChange={(next) => {
            triggerHaptic('selection')
            toggle.onValueChange(next)
          }}
          trackColor={{ false: Colors.cardHover, true: Colors.lime }}
          thumbColor={Colors.text}
        />
      ) : null}
      {right ? <View style={styles.right}>{right}</View> : null}
      {showChevron && !toggle && (
        <ChevronRight size={20} color={Colors.textMuted} strokeWidth={2} />
      )}
    </View>
  )

  if (!onPress) return content

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={() => {
        triggerHaptic('selection')
        onPress()
      }}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTargets.minTouch,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.md,
    gap: Spacing.md,
  },
  pressed: {
    backgroundColor: Colors.cardHover,
  },
  disabled: {
    opacity: 0.45,
  },
  left: {
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: Spacing.xxs,
  },
  title: {
    ...TypeScale.body,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.text,
  },
  subtitle: {
    ...TypeScale.caption,
  },
  right: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
})
