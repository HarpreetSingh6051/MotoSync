import React, { useEffect, useState } from 'react'
import { Linking, Modal, Platform, StyleSheet, Text, Vibration, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import { AlertTriangle, Navigation, Phone } from 'lucide-react-native'
import * as Haptics from 'expo-haptics'
import { PrimaryButton, SecondaryButton } from '@/components/ui'
import { Colors, Radii, Spacing, Typography } from '@/theme/tokens'
import { subscribeSosAlert, type SosAlertPayload } from '@/lib/notifications'

export function SosAlertOverlay() {
  const router = useRouter()
  const [alert, setAlert] = useState<SosAlertPayload | null>(null)

  useEffect(() => {
    return subscribeSosAlert((payload) => {
      setAlert(payload)
    })
  }, [])

  useEffect(() => {
    if (!alert) return
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => null,
      )
      Vibration.vibrate([0, 400, 150, 400, 150, 600], true)
    }
    return () => {
      if (Platform.OS !== 'web') {
        Vibration.cancel()
      }
    }
  }, [alert])

  if (!alert) return null

  const distanceText =
    typeof alert.distanceMeters === 'number'
      ? alert.distanceMeters >= 1000
        ? `${(alert.distanceMeters / 1000).toFixed(1)} km away`
        : `${Math.round(alert.distanceMeters)} m away`
      : 'Distance updating...'

  const handleNavigate = () => {
    if (typeof alert.lat === 'number' && typeof alert.lng === 'number') {
      const url = `https://www.google.com/maps/dir/?api=1&destination=${alert.lat},${alert.lng}`
      void Linking.openURL(url)
    } else {
      setAlert(null)
      router.push('/(tabs)/pack' as Href)
    }
  }

  const handleCall = () => {
    if (alert.phone) {
      void Linking.openURL(`tel:${alert.phone}`)
    } else {
      void Linking.openURL('tel:112')
    }
  }

  return (
    <Modal
      visible
      transparent={false}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => setAlert(null)}
    >
      <View style={styles.root}>
        <View style={styles.badge}>
          <AlertTriangle size={40} color={Colors.text} />
        </View>
        <Text style={styles.eyebrow}>PACK EMERGENCY SOS</Text>
        <Text style={styles.riderName} numberOfLines={2}>
          {alert.riderName}
        </Text>
        <Text style={styles.distance}>{distanceText}</Text>

        <View style={styles.actions}>
          <PrimaryButton
            title="Navigate to rider"
            icon={<Navigation size={18} color={Colors.background} />}
            onPress={handleNavigate}
          />
          <SecondaryButton
            title="Call"
            icon={<Phone size={18} color={Colors.text} />}
            onPress={handleCall}
          />
          <SecondaryButton
            title="Acknowledge"
            onPress={() => setAlert(null)}
          />
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.red,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xxl,
    gap: Spacing.md,
  },
  badge: {
    width: 84,
    height: 84,
    borderRadius: Radii.full,
    backgroundColor: Colors.overlayDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  eyebrow: {
    ...Typography.caption,
    color: Colors.text,
    letterSpacing: 1.5,
    fontWeight: '700',
  },
  riderName: {
    ...Typography.hero,
    color: Colors.text,
    textAlign: 'center',
  },
  distance: {
    ...Typography.title,
    color: Colors.text,
    opacity: 0.9,
  },
  actions: {
    width: '100%',
    gap: Spacing.sm,
    marginTop: Spacing.xl,
  },
})
