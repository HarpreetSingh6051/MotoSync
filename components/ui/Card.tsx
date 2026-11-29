import React from 'react'
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import {
  ColorOverlays,
  Colors,
  Gradients,
  Radii,
  Shadows,
  Spacing,
} from '@/theme/tokens'

export type CardVariant = 'flat' | 'elevated' | 'glass'

export interface CardProps extends ViewProps {
  variant?: CardVariant
  padded?: boolean
  style?: StyleProp<ViewStyle>
  children: React.ReactNode
}

/**
 * Opaque card surfaces/gradients per blur policy (cards never use BlurView).
 */
export const Card: React.FC<CardProps> = ({
  variant = 'elevated',
  padded = true,
  style,
  children,
  ...props
}) => {
  if (variant === 'glass') {
    return (
      <View
        style={[styles.base, styles.glassBorder, Shadows.cardAmbient, style]}
        {...props}
      >
        <LinearGradient
          colors={[...Gradients.heroCard]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.innerHighlight} pointerEvents="none" />
        <View style={padded ? styles.padded : undefined}>{children}</View>
      </View>
    )
  }

  return (
    <View
      style={[
        styles.base,
        variant === 'flat' ? styles.flat : styles.elevated,
        padded && styles.padded,
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radii.card,
    overflow: 'hidden',
    borderWidth: 1,
  },
  flat: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  elevated: {
    backgroundColor: Colors.card,
    borderColor: Colors.border,
    ...Shadows.cardAmbient,
  },
  glassBorder: {
    backgroundColor: Colors.card,
    borderColor: Colors.borderLight,
  },
  innerHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: ColorOverlays.innerHighlight,
  },
  padded: {
    padding: Spacing.lg,
  },
})
