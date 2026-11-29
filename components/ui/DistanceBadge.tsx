import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Navigation } from 'lucide-react-native'
import { Colors, Radii, Spacing, TypeScale } from '@/theme/tokens'

export interface DistanceBadgeProps {
  distanceMeters: number
  unit?: 'km' | 'mi'
  tone?: 'blue' | 'lime' | 'coral'
}

export const DistanceBadge: React.FC<DistanceBadgeProps> = ({
  distanceMeters,
  unit = 'km',
  tone = 'blue',
}) => {
  const formatted =
    unit === 'mi'
      ? `${(distanceMeters / 1609.34).toFixed(1)} mi`
      : distanceMeters >= 1000
        ? `${(distanceMeters / 1000).toFixed(1)} km`
        : `${Math.round(distanceMeters)} m`

  const palette =
    tone === 'lime'
      ? { bg: Colors.greenSoft, border: Colors.greenBorder, text: Colors.lime }
      : tone === 'coral'
        ? { bg: Colors.violetSoft, border: Colors.violetBorder, text: Colors.violet }
        : { bg: Colors.blueSoft, border: Colors.blueBorder, text: Colors.blue }

  return (
    <View
      accessibilityLabel={`Distance ${formatted}`}
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Navigation size={13} color={palette.text} strokeWidth={2} />
      <Text style={[styles.text, { color: palette.text }]}>{formatted}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  text: {
    ...TypeScale.caption,
    ...TypeScale.metricTabular,
    fontSize: 12,
  },
})
