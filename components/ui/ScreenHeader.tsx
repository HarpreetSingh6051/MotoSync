import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated'
import { ChevronLeft } from 'lucide-react-native'
import { Colors, Spacing, TouchTargets, TypeScale } from '@/theme/tokens'
import { useReducedMotion } from '@/lib/motion'

export interface ScreenHeaderProps {
  title: string
  subtitle?: string
  onBack?: () => void
  rightSlot?: React.ReactNode
  scrollY?: SharedValue<number>
}

export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title,
  subtitle,
  onBack,
  rightSlot,
  scrollY,
}) => {
  const reduced = useReducedMotion()

  const titleStyle = useAnimatedStyle(() => {
    if (!scrollY || reduced) return {}
    const scale = interpolate(scrollY.value, [0, 60], [1, 0.88], Extrapolation.CLAMP)
    return { transform: [{ scale }] }
  })

  return (
    <View style={styles.container}>
      <View style={styles.leftRow}>
        {onBack && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={Spacing.sm}
            onPress={onBack}
            style={styles.backBtn}
          >
            <ChevronLeft size={24} color={Colors.text} strokeWidth={2} />
          </Pressable>
        )}
        <Animated.View style={[styles.titleCol, titleStyle]}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {!!subtitle && (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          )}
        </Animated.View>
      </View>
      {rightSlot ? <View style={styles.right}>{rightSlot}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    minHeight: TouchTargets.primaryButtonHeight,
    gap: Spacing.sm,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  backBtn: {
    width: TouchTargets.minTouch,
    height: TouchTargets.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -Spacing.sm,
  },
  titleCol: {
    flex: 1,
    gap: Spacing.xxs,
  },
  title: {
    ...TypeScale.title,
  },
  subtitle: {
    ...TypeScale.caption,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
})
