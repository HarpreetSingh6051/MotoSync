import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { AlertCircle } from 'lucide-react-native'
import { Colors, Radii, Spacing, TypeScale } from '@/theme/tokens'
import { Card } from './Card'
import { SecondaryButton } from './SecondaryButton'

export interface ErrorStateProps {
  title?: string
  message: string
  onRetry: () => void
  retryLabel?: string
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Retry',
}) => (
  <Card variant="flat" style={styles.card}>
    <View style={styles.iconBox}>
      <AlertCircle size={24} color={Colors.violet} strokeWidth={2} />
    </View>
    <Text style={styles.title} numberOfLines={1}>
      {title}
    </Text>
    <Text style={styles.body} numberOfLines={2}>
      {message}
    </Text>
    <View style={styles.cta}>
      <SecondaryButton title={retryLabel} onPress={onRetry} />
    </View>
  </Card>
)

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: Spacing.sm,
    borderColor: Colors.violetBorder,
    paddingVertical: Spacing.xl,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: Radii.full,
    backgroundColor: Colors.violetSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...TypeScale.headline,
    color: Colors.violet,
    textAlign: 'center',
  },
  body: {
    ...TypeScale.body,
    textAlign: 'center',
    maxWidth: 280,
  },
  cta: {
    width: '100%',
    marginTop: Spacing.xs,
  },
})
