import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing, TypeScale } from '@/theme/tokens'
import { Card } from './Card'

export interface StatTileProps {
  label: string
  value: string | number
  icon?: React.ReactNode
  tone?: 'default' | 'lime' | 'blue' | 'green' | 'coral'
}

export const StatTile: React.FC<StatTileProps> = ({
  label,
  value,
  icon,
  tone = 'default',
}) => {
  const valueColor =
    tone === 'lime'
      ? Colors.lime
      : tone === 'blue'
        ? Colors.blue
        : tone === 'green'
          ? Colors.green
          : tone === 'coral'
            ? Colors.violet
            : Colors.text

  return (
    <Card variant="flat" style={styles.tile}>
      <View style={styles.topRow}>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        {icon}
      </View>
      <Text style={[styles.value, { color: valueColor }]} numberOfLines={1}>
        {value}
      </Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    gap: Spacing.xs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  label: {
    ...TypeScale.caption,
    flex: 1,
  },
  value: {
    ...TypeScale.title,
    ...TypeScale.metricTabular,
  },
})
