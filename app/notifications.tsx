import React, { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import {
  AlertTriangle,
  Bell,
  Calendar,
  ChevronLeft,
  Receipt,
  Users,
} from 'lucide-react-native'
import {
  GlassCard,
  Pill,
  ScreenContainer,
  SecondaryButton,
  Skeleton,
} from '@/components/ui'
import { Colors, Radii, Spacing, TouchTargets, Typography } from '@/theme/tokens'
import { riderRequest } from '@/lib/riderApi'
import { triggerHaptic } from '@/lib/haptics'
import { emitSosAlert } from '@/lib/notifications'

type NotificationKind =
  | 'ride_reminder'
  | 'rider_joined'
  | 'hazard_nearby'
  | 'settlement_request'
  | 'sos'

interface NotificationItem {
  id: string
  type: NotificationKind
  title: string
  body: string
  read: boolean
  createdAt: string
  rideId?: string | null
}

interface NotificationsResponse {
  unreadCount: number
  notifications: NotificationItem[]
}

export default function NotificationsScreen() {
  const router = useRouter()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await riderRequest<NotificationsResponse>('/notifications')
      setItems(res.notifications ?? [])
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Could not load notifications.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleTap = async (item: NotificationItem) => {
    triggerHaptic('selection')
    if (!item.read) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
      )
      await riderRequest(`/notifications/${item.id}/read`, {}, 'PATCH').catch(
        () => null,
      )
    }

    if (item.type === 'sos') {
      emitSosAlert({
        id: item.id,
        riderName: item.title.replace('SOS alert from ', ''),
        rideId: item.rideId,
      })
      return
    }
    if (item.type === 'settlement_request') {
      router.push('/(tabs)/splits' as Href)
      return
    }
    if (item.type === 'hazard_nearby') {
      router.push('/(tabs)/pack' as Href)
      return
    }
    if (item.rideId) {
      router.push(`/ride/${item.rideId}` as Href)
    }
  }

  const renderIcon = (type: NotificationKind) => {
    switch (type) {
      case 'sos':
      case 'hazard_nearby':
        return <AlertTriangle size={20} color={Colors.red} />
      case 'rider_joined':
        return <Users size={20} color={Colors.lime} />
      case 'settlement_request':
        return <Receipt size={20} color={Colors.blue} />
      default:
        return <Calendar size={20} color={Colors.blue} />
    }
  }

  return (
    <ScreenContainer scrollable={false}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={Spacing.sm}
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <ChevronLeft size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Notifications</Text>
        <View style={styles.topSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.listGap}>
            <Skeleton height={84} borderRadius={Radii.card} />
            <Skeleton height={84} borderRadius={Radii.card} />
            <Skeleton height={84} borderRadius={Radii.card} />
          </View>
        ) : error ? (
          <GlassCard style={styles.stateCard}>
            <Text style={styles.errorTitle}>Could not load notifications</Text>
            <Text style={styles.bodyText} numberOfLines={2}>
              {error}
            </Text>
            <SecondaryButton title="Retry" onPress={load} />
          </GlassCard>
        ) : !items.length ? (
          <GlassCard style={styles.stateCard}>
            <Bell size={28} color={Colors.textMuted} />
            <Text style={styles.cardTitle}>All caught up</Text>
            <Text style={styles.bodyText} numberOfLines={2}>
              Ride reminders, pack joins, hazards, and split alerts appear here.
            </Text>
          </GlassCard>
        ) : (
          <View style={styles.listGap}>
            {items.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => void handleTap(item)}
              >
                <GlassCard
                  style={[
                    styles.itemCard,
                    !item.read && styles.unreadCard,
                  ]}
                >
                  <View style={styles.itemRow}>
                    <View style={styles.iconBox}>{renderIcon(item.type)}</View>
                    <View style={styles.itemCopy}>
                      <View style={styles.titleRow}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        {!item.read && (
                          <Pill label="New" tone="blue" size="sm" />
                        )}
                      </View>
                      <Text style={styles.bodyText} numberOfLines={2}>
                        {item.body}
                      </Text>
                    </View>
                  </View>
                </GlassCard>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: TouchTargets.minTouch,
    height: TouchTargets.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    ...Typography.headline,
    color: Colors.text,
  },
  topSpacer: {
    width: TouchTargets.minTouch,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  listGap: {
    gap: Spacing.sm,
  },
  stateCard: {
    padding: Spacing.lg,
    gap: Spacing.sm,
    alignItems: 'flex-start',
  },
  errorTitle: {
    ...Typography.headline,
    color: Colors.red,
  },
  cardTitle: {
    ...Typography.headline,
    color: Colors.text,
    flex: 1,
  },
  bodyText: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  itemCard: {
    padding: Spacing.md,
  },
  unreadCard: {
    borderColor: Colors.lime,
    borderWidth: 1,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconBox: {
    width: TouchTargets.minTouch,
    height: TouchTargets.minTouch,
    borderRadius: Radii.md,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemCopy: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
})
