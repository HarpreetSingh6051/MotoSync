import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Colors, Radii, Spacing, TypeScale } from '@/theme/tokens'
import { Card } from './Card'
import { PrimaryButton } from './PrimaryButton'

export interface EmptyStateProps {
  icon: React.ReactNode
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <Card variant="flat" style={styles.card}>
    <View style={styles.iconBox}>{icon}</View>
    <Text style={styles.title} numberOfLines={1}>
      {title}
    </Text>
    <Text style={styles.body} numberOfLines={2}>
      {description}
    </Text>
    {actionLabel && onAction ? (
      <View style={styles.cta}>
        <PrimaryButton title={actionLabel} onPress={onAction} />
      </View>
    ) : null}
  </Card>
)

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xxl,
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: Radii.full,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  title: {
    ...TypeScale.headline,
    textAlign: 'center',
  },
  body: {
    ...TypeScale.body,
    textAlign: 'center',
    maxWidth: 280,
  },
  cta: {
    width: '100%',
    marginTop: Spacing.sm,
  },
})
