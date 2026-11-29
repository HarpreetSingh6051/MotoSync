import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import { riderRequest } from '@/lib/riderApi'

export interface SosAlertPayload {
  canResolve?: boolean
  id: string
  riderName: string
  distanceMeters?: number | null
  lat?: number | null
  lng?: number | null
  phone?: string | null
  rideId?: string | null
}

type SosListener = (alert: SosAlertPayload) => void
const sosListeners = new Set<SosListener>()

export function subscribeSosAlert(listener: SosListener): () => void {
  sosListeners.add(listener)
  return () => {
    sosListeners.delete(listener)
  }
}

export function emitSosAlert(payload: SosAlertPayload) {
  sosListeners.forEach((fn) => fn(payload))
}

export async function registerExpoPushToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null
  try {
    const existing = await Notifications.getPermissionsAsync()
    let status = existing.status
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync()
      status = requested.status
    }
    if (status !== 'granted') return null

    const tokenRes = await Notifications.getExpoPushTokenAsync()
    const token = tokenRes.data
    if (token) {
      await riderRequest(
        '/notifications/token',
        { token, platform: Platform.OS },
        'POST',
      ).catch(() => null)
    }
    return token ?? null
  } catch {
    return null
  }
}
