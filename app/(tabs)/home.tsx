import { demoMode } from '@/lib/environment'
import React, { useState } from 'react'
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  ScrollView,
  Pressable,
  RefreshControl,
  useWindowDimensions,
} from 'react-native'
import { Redirect, useRouter, useLocalSearchParams, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Clock,
  MapPin,
  CloudSun,
  Hash,
  Plus,
  Receipt,
  Volume2,
  VolumeX,
  Play,
  Navigation,
  Wrench,
  Fuel,
  Flame,
  X,
  CheckCircle2,
  Radio,
  Sparkles,
} from 'lucide-react-native'
import {
  Colors,
  Intro,
  Radii,
  Spacing,
  Typography,
  TypeScale,
  TouchTargets,
  Shadows,
} from '@/theme/tokens'
import {
  Card,
  EmptyState,
  ErrorState,
  GlassCard,
  PrimaryButton,
  SecondaryButton,
  Avatar,
  AvatarStack,
  Pill,
  BottomSheet,
  PullToRefreshWheel,
  EqualizerIcon,
  Skeleton,
} from '@/components/ui'
import Svg, { Circle, Path } from 'react-native-svg'
import { useRiderSession } from '@/context/RiderSession'
import { riderRequest } from '@/lib/riderApi'
import { signOut } from '@/lib/riderAuth'
import { useRides } from '@/lib/data'
import { profiles, garage, reelClips } from '@/lib/mockData'
import { useAppStore } from '@/store/useAppStore'
import { useSound } from '@/context/SoundContext'
import { triggerHaptic } from '@/lib/haptics'
import type { ReelClip } from '@/types'

interface HomeDashboardData {
  profile: {
    id: string
    name: string
    avatarUrl: string | null
    primaryBike: string | null
    isGuest: boolean
  }
  nextRide: {
    id: string
    title: string
    startTime: string
    meetupLabel: string
    routeSummary: string
    distanceLabel: string
    status: string
    riders: { id: string; name: string; avatarUrl: string | null }[]
    totalRiders: number
  } | null
  activePack: {
    rideId: string | null
    rideTitle: string | null
    liveRiderCount: number
  }
  hazards: {
    id: string
    rideId: string
    rideTitle: string
    reporterName: string
    createdAt: string
  }[]
  pendingSettlements: {
    count: number
    totalAmount: number
    currency: string
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function greetingForHour() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatCountdown(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now()
  if (!Number.isFinite(diff) || diff <= 0) return 'LIVE NOW'
  const totalMins = Math.floor(diff / 60000)
  const days = Math.floor(totalMins / (60 * 24))
  const hours = Math.floor((totalMins % (60 * 24)) / 60)
  const mins = totalMins % 60
  if (days > 0) return `IN ${days}D ${hours}H`
  if (hours > 0) return `IN ${hours}H ${mins}M`
  return `IN ${mins}M`
}

function formatRideDate(value?: string) {
  if (!value) return 'Date TBA'
  const ts = Date.parse(value)
  if (!Number.isFinite(ts)) return 'Date TBA'
  return new Date(ts).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatHazardAge(value?: string) {
  if (!value) return 'Just now'
  const ts = Date.parse(value)
  if (!Number.isFinite(ts)) return 'Recent'
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000))
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default function HomeScreen() {
  return demoMode ? (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <Text style={{ color: Colors.blue, padding: Spacing.md }}>
        DEMO · sample data and simulated actions
      </Text>
      <DemoScreen />
    </View>
  ) : (
    <LiveHomeScreen />
  )
}

function HomeSkeleton() {
  return (
    <View style={homeStyles.stack}>
      <View style={homeStyles.greetingRow}>
        <View style={homeStyles.greetingTextCol}>
          <Skeleton width="42%" height={TouchTargets.iconButtonSize / 3} />
          <Skeleton width="68%" height={TouchTargets.iconButtonSize / 2} />
        </View>
        <Skeleton
          width={TouchTargets.minTouch}
          height={TouchTargets.minTouch}
          borderRadius={Radii.full}
        />
      </View>
      <GlassCard variant="card">
        <View style={homeStyles.cardStack}>
          <Skeleton width="32%" height={Spacing.xl} borderRadius={Radii.pill} />
          <Skeleton width="80%" height={Spacing.xxl} />
          <Skeleton width="64%" height={Spacing.lg} />
          <Skeleton width="56%" height={Spacing.lg} />
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight} borderRadius={Radii.button} />
        </View>
      </GlassCard>
      <GlassCard variant="card">
        <View style={homeStyles.cardStack}>
          <Skeleton width="44%" height={Spacing.xl} />
          <Skeleton width="62%" height={Spacing.lg} />
        </View>
      </GlassCard>
      <Skeleton width="100%" height={TouchTargets.primaryButtonHeight} borderRadius={Radii.md} />
      <View style={homeStyles.actionsRow}>
        <Skeleton width="31%" height={TouchTargets.primaryButtonHeight} borderRadius={Radii.md} />
        <Skeleton width="31%" height={TouchTargets.primaryButtonHeight} borderRadius={Radii.md} />
        <Skeleton width="31%" height={TouchTargets.primaryButtonHeight} borderRadius={Radii.md} />
      </View>
    </View>
  )
}

function LiveHomeScreen() {
  const { session, ready, guest } = useRiderSession()
  const router = useRouter()
  const queryClient = useQueryClient()

  const [rideSheetOpen, setRideSheetOpen] = useState(false)
  const [planSheetOpen, setPlanSheetOpen] = useState(false)
  const [joinSheetOpen, setJoinSheetOpen] = useState(false)
  const [accountSheetOpen, setAccountSheetOpen] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [joinError, setJoinError] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const homeQuery = useQuery({
    queryKey: ['home', session?.user.id],
    enabled: Boolean(ready && session),
    queryFn: () => riderRequest<HomeDashboardData>('home'),
  })

  if (!ready) {
    return (
      <SafeAreaView edges={['top', 'right', 'left']} style={homeStyles.screen}>
        <View style={homeStyles.shell}>
          <HomeSkeleton />
        </View>
      </SafeAreaView>
    )
  }

  if (!session) {
    return <Redirect href={'/auth' as Href} />
  }

  const data = homeQuery.data
  const displayName = data?.profile.name || session.user.name || 'Rider'
  const firstName = displayName.trim().split(/\s+/)[0] || 'Rider'
  const nextRide = data?.nextRide ?? null
  const activePack = data?.activePack ?? { rideId: null, rideTitle: null, liveRiderCount: 0 }
  const hazards = data?.hazards ?? []
  const pending = data?.pendingSettlements ?? { count: 0, totalAmount: 0, currency: 'INR' }

  const handleJoinWithCode = async () => {
    const trimmed = inviteCode.trim()
    if (trimmed.length < 4) {
      setJoinError('Enter a valid ride invite code.')
      return
    }
    setActionBusy(true)
    setJoinError('')
    try {
      await riderRequest('packs/join', {
        code: trimmed,
      })
      triggerHaptic('success')
      setInviteCode('')
      setJoinSheetOpen(false)
      setNotice('Joined ride. Pulling latest schedule.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['home'] }),
        queryClient.invalidateQueries({ queryKey: ['rides'] }),
        queryClient.invalidateQueries({ queryKey: ['pack'] }),
        queryClient.invalidateQueries({ queryKey: ['rider'] }),
      ])
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Could not join ride. Retry.')
    } finally {
      setActionBusy(false)
    }
  }

  const handleLeaveNextRide = async () => {
    if (!nextRide) return
    setActionBusy(true)
    try {
      await riderRequest('rider/actions', {
        operation: 'leave_ride',
        target_id: nextRide.id,
      })
      triggerHaptic('selection')
      setRideSheetOpen(false)
      setNotice('Updated your ride RSVP.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['home'] }),
        queryClient.invalidateQueries({ queryKey: ['rider'] }),
      ])
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not update RSVP.')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSignOut = async () => {
    setActionBusy(true)
    try {
      await signOut()
      setAccountSheetOpen(false)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Sign out failed.')
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <SafeAreaView edges={['top', 'right', 'left']} style={homeStyles.screen}>
      <ScrollView
        contentContainerStyle={homeStyles.shell}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={homeQuery.isRefetching}
            onRefresh={() => {
              triggerHaptic('light')
              void homeQuery.refetch()
            }}
            tintColor={Colors.blue}
            colors={[Colors.blue]}
          />
        }
      >
        {homeQuery.isPending && !data ? (
          <HomeSkeleton />
        ) : homeQuery.isError && !data ? (
          <View style={homeStyles.stack}>
            <View style={homeStyles.greetingRow}>
              <View style={homeStyles.greetingTextCol}>
                <Text style={homeStyles.greetingLabel}>{greetingForHour()}</Text>
                <Text style={homeStyles.greetingName} numberOfLines={1}>
                  {firstName}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open rider account"
                onPress={() => {
                  triggerHaptic('selection')
                  router.push('/profile' as any)
                }}
              >
                <Avatar name={displayName} size="md" />
              </Pressable>
            </View>
            <GlassCard glow="violet">
              <View style={homeStyles.cardStack}>
                <Text style={homeStyles.cardTitle}>Couldn’t load your home feed</Text>
                <Text accessibilityRole="alert" numberOfLines={2} style={homeStyles.errorText}>
                  {homeQuery.error instanceof Error
                    ? homeQuery.error.message
                    : 'Check your connection and try again.'}
                </Text>
                <SecondaryButton
                  title="Retry"
                  onPress={() => void homeQuery.refetch()}
                />
              </View>
            </GlassCard>
          </View>
        ) : (
          <View style={homeStyles.stack}>
            {/* 1. Greeting row with avatar */}
            <View style={homeStyles.greetingRow}>
              <View style={homeStyles.greetingTextCol}>
                <Text style={homeStyles.greetingLabel}>{greetingForHour()}</Text>
                <Text style={homeStyles.greetingName} numberOfLines={1}>
                  {firstName}
                </Text>
                <Text style={homeStyles.greetingMeta} numberOfLines={1}>
                  {data?.profile.primaryBike ||
                    (guest ? 'Guest session · Tap avatar to save' : 'Ready to ride')}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open rider account"
                hitSlop={Spacing.sm}
                onPress={() => {
                  triggerHaptic('selection')
                  router.push('/profile' as any)
                }}
              >
                <Avatar
                  name={displayName}
                  uri={data?.profile.avatarUrl}
                  size="md"
                  isLive={activePack.liveRiderCount > 0}
                />
              </Pressable>
            </View>

            {!!notice && (
              <Text accessibilityLiveRegion="polite" numberOfLines={2} style={homeStyles.noticeText}>
                {notice}
              </Text>
            )}

            {/* 2. Next-ride hero card OR Empty state */}
            {nextRide ? (
              <Card variant="glass">
                <View style={homeStyles.cardStack}>
                  <View style={homeStyles.rowBetween}>
                    <Pill
                      label={nextRide.status === 'ongoing' ? 'LIVE RIDE' : formatCountdown(nextRide.startTime)}
                      tone={nextRide.status === 'ongoing' ? 'green' : 'blue'}
                      size="sm"
                    />
                    {!!nextRide.distanceLabel && (
                      <Text style={homeStyles.monoTag} numberOfLines={1}>
                        {nextRide.distanceLabel}
                      </Text>
                    )}
                  </View>

                  <Text style={homeStyles.heroTitle} numberOfLines={2}>
                    {nextRide.title}
                  </Text>

                  <View style={homeStyles.routeGlimpse}>
                    <Svg width="100%" height={28} viewBox="0 0 280 28">
                      <Path
                        d="M 10 20 Q 90 4, 140 16 T 270 10"
                        stroke={Colors.blue}
                        strokeWidth={2.5}
                        strokeDasharray="6 5"
                        fill="none"
                      />
                      <Circle cx={10} cy={20} r={4.5} fill={Colors.lime} />
                      <Circle cx={270} cy={10} r={4.5} fill={Colors.violet} />
                    </Svg>
                  </View>

                  <View style={homeStyles.metaList}>
                    <View style={homeStyles.metaLine}>
                      <Calendar size={Spacing.lg} color={Colors.blue} strokeWidth={2} />
                      <Text style={homeStyles.metaText} numberOfLines={1}>
                        {formatRideDate(nextRide.startTime)}
                      </Text>
                    </View>
                    <View style={homeStyles.metaLine}>
                      <MapPin size={Spacing.lg} color={Colors.violet} strokeWidth={2} />
                      <Text style={homeStyles.metaText} numberOfLines={1}>
                        {nextRide.meetupLabel}
                      </Text>
                    </View>
                  </View>

                  <View style={homeStyles.rowBetween}>
                    <AvatarStack
                      users={nextRide.riders.map((r) => ({ name: r.name, uri: r.avatarUrl }))}
                      max={4}
                      size="sm"
                    />
                    <Text style={homeStyles.captionText}>
                      {nextRide.totalRiders} {nextRide.totalRiders === 1 ? 'rider' : 'riders'} going
                    </Text>
                  </View>

                  <PrimaryButton
                    title="Open ride"
                    onPress={() => {
                      triggerHaptic('light')
                      router.push(`/ride/${nextRide.id}` as Href)
                    }}
                  />
                </View>
              </Card>
            ) : (
              <EmptyState
                icon={<Navigation size={24} color={Colors.lime} strokeWidth={2} />}
                title="No rides yet"
                description="Join a club ride or enter an invite code to ride with your pack."
                actionLabel="Plan a ride"
                onAction={() => {
                  triggerHaptic('light')
                  router.push('/rides?plan=1' as Href)
                }}
              />
            )}

            {/* 3. Active pack status card */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Active pack status. Tap to open My Pack."
              onPress={() => {
                triggerHaptic('selection')
                router.push('/(tabs)/pack' as Href)
              }}
            >
              <GlassCard
                variant="card"
                glow={activePack.liveRiderCount > 0 ? 'green' : 'none'}
              >
                <View style={homeStyles.rowBetween}>
                  <View style={homeStyles.packLeft}>
                    <View style={homeStyles.packTitleRow}>
                      <Radio
                        size={Spacing.lg}
                        color={activePack.liveRiderCount > 0 ? Colors.green : Colors.blue}
                      />
                      <Text style={homeStyles.cardTitle}>Active pack</Text>
                      <Pill
                        label={activePack.liveRiderCount > 0 ? 'LIVE' : 'STANDBY'}
                        tone={activePack.liveRiderCount > 0 ? 'green' : 'neutral'}
                        size="sm"
                      />
                    </View>
                    <Text numberOfLines={1} style={homeStyles.cardBody}>
                      {activePack.liveRiderCount > 0
                        ? `${activePack.liveRiderCount} ${
                            activePack.liveRiderCount === 1 ? 'rider' : 'riders'
                          } on ${activePack.rideTitle || 'active run'}`
                        : 'No active pack right now · Open My Pack'}
                    </Text>
                  </View>
                  <View style={homeStyles.packCountCol}>
                    <Text style={homeStyles.packCount}>{activePack.liveRiderCount}</Text>
                    <ChevronRight size={Spacing.lg} color={Colors.textSecondary} />
                  </View>
                </View>
              </GlassCard>
            </Pressable>

            {/* 4. Recent hazards strip (+ pending settlements summary link when non-zero) */}
            <View style={homeStyles.sectionBlock}>
              <View style={homeStyles.rowBetween}>
                <Text style={homeStyles.sectionLabel}>RECENT HAZARDS</Text>
                {pending.count > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="View pending ride expenses"
                    onPress={() => {
                      triggerHaptic('selection')
                      router.push('/(tabs)/splits' as Href)
                    }}
                  >
                    <Pill
                      label={`${pending.currency} ${pending.totalAmount.toFixed(0)} pending`}
                      tone="violet"
                      size="sm"
                    />
                  </Pressable>
                )}
              </View>

              {hazards.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={homeStyles.hazardStrip}
                >
                  {hazards.map((hazard) => (
                    <GlassCard key={hazard.id} variant="card" glow="red" style={homeStyles.hazardCard}>
                      <View style={homeStyles.hazardTop}>
                        <AlertTriangle size={Spacing.lg} color={Colors.red} />
                        <Text style={homeStyles.hazardAge} numberOfLines={1}>
                          {formatHazardAge(hazard.createdAt)}
                        </Text>
                      </View>
                      <Text style={homeStyles.hazardTitle} numberOfLines={1}>
                        {hazard.rideTitle}
                      </Text>
                      <Text style={homeStyles.captionText} numberOfLines={1}>
                        Flagged by {hazard.reporterName}
                      </Text>
                    </GlassCard>
                  ))}
                </ScrollView>
              ) : (
                <GlassCard variant="subtle">
                  <View style={homeStyles.allClearRow}>
                    <Pill label="ALL CLEAR" tone="green" size="sm" />
                    <Text numberOfLines={1} style={homeStyles.allClearText}>
                      No recent road hazards reported
                    </Text>
                  </View>
                </GlassCard>
              )}
            </View>

            {/* 5. Quick actions row (secondary controls only to keep max 1 primary CTA) */}
            <View style={homeStyles.sectionBlock}>
              <Text style={homeStyles.sectionLabel}>QUICK ACTIONS</Text>
              <View style={homeStyles.actionsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Plan a ride"
                  style={({ pressed }) => [
                    homeStyles.quickTile,
                    pressed && homeStyles.quickTilePressed,
                  ]}
                  onPress={() => {
                    triggerHaptic('selection')
                    router.push('/rides?plan=1' as Href)
                  }}
                >
                  <Plus size={Spacing.xl} color={Colors.lime} />
                  <Text numberOfLines={1} adjustsFontSizeToFit style={homeStyles.quickLabel}>
                    Plan a ride
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add expense"
                  style={({ pressed }) => [
                    homeStyles.quickTile,
                    pressed && homeStyles.quickTilePressed,
                  ]}
                  onPress={() => {
                    triggerHaptic('selection')
                    router.push('/(tabs)/splits' as Href)
                  }}
                >
                  <Receipt size={Spacing.xl} color={Colors.blue} />
                  <Text numberOfLines={1} adjustsFontSizeToFit style={homeStyles.quickLabel}>
                    Add expense
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Join with code"
                  style={({ pressed }) => [
                    homeStyles.quickTile,
                    pressed && homeStyles.quickTilePressed,
                  ]}
                  onPress={() => {
                    triggerHaptic('selection')
                    setJoinError('')
                    setJoinSheetOpen(true)
                  }}
                >
                  <Hash size={Spacing.xl} color={Colors.violet} />
                  <Text numberOfLines={1} adjustsFontSizeToFit style={homeStyles.quickLabel}>
                    Join with code
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Ride detail sheet */}
      <BottomSheet visible={rideSheetOpen} onClose={() => setRideSheetOpen(false)}>
        {nextRide && (
          <View style={homeStyles.sheetStack}>
            <Pill
              label={nextRide.status === 'ongoing' ? 'LIVE RIDE' : 'UPCOMING RIDE'}
              tone={nextRide.status === 'ongoing' ? 'green' : 'blue'}
              size="sm"
            />
            <Text style={homeStyles.heroTitle}>{nextRide.title}</Text>
            <Text numberOfLines={2} style={homeStyles.cardBody}>
              {nextRide.routeSummary}
            </Text>
            <View style={homeStyles.metaLine}>
              <Calendar size={Spacing.lg} color={Colors.blue} />
              <Text style={homeStyles.metaText} numberOfLines={1}>
                {formatRideDate(nextRide.startTime)}
              </Text>
            </View>
            <View style={homeStyles.metaLine}>
              <MapPin size={Spacing.lg} color={Colors.violet} />
              <Text style={homeStyles.metaText} numberOfLines={1}>
                {nextRide.meetupLabel}
              </Text>
            </View>
            <SecondaryButton
              title="Open My Pack"
              onPress={() => {
                setRideSheetOpen(false)
                router.push('/(tabs)/pack' as Href)
              }}
            />
            <SecondaryButton
              title="Leave ride"
              variant="danger"
              loading={actionBusy}
              onPress={() => void handleLeaveNextRide()}
            />
          </View>
        )}
      </BottomSheet>

      {/* Plan a ride sheet */}
      <BottomSheet visible={planSheetOpen} onClose={() => setPlanSheetOpen(false)}>
        <View style={homeStyles.sheetStack}>
          <Text style={homeStyles.heroTitle}>Plan a ride</Text>
          <Text numberOfLines={2} style={homeStyles.cardBody}>
            Browse club rides in Discover or join a pack run with an invite code.
          </Text>
          <SecondaryButton
            title="Browse club rides"
            onPress={() => {
              setPlanSheetOpen(false)
              router.push('/(tabs)/discover' as Href)
            }}
          />
          <SecondaryButton
            title="Join with code"
            variant="ghost"
            onPress={() => {
              setPlanSheetOpen(false)
              setJoinError('')
              setJoinSheetOpen(true)
            }}
          />
        </View>
      </BottomSheet>

      {/* Join with code sheet */}
      <BottomSheet visible={joinSheetOpen} onClose={() => setJoinSheetOpen(false)}>
        <View style={homeStyles.sheetStack}>
          <Text style={homeStyles.heroTitle}>Join with code</Text>
          <Text numberOfLines={2} style={homeStyles.cardBody}>
            Paste the ride invite code shared by your road captain.
          </Text>
          <TextInput
            accessibilityLabel="Ride invite code"
            value={inviteCode}
            onChangeText={(text) => {
              setInviteCode(text)
              setJoinError('')
            }}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
            placeholderTextColor={Colors.textMuted}
            style={homeStyles.input}
          />
          {!!joinError && (
            <Text accessibilityRole="alert" numberOfLines={2} style={homeStyles.errorText}>
              {joinError}
            </Text>
          )}
          <SecondaryButton
            title="Join ride"
            loading={actionBusy}
            onPress={() => void handleJoinWithCode()}
          />
        </View>
      </BottomSheet>

      {/* Account sheet */}
      <BottomSheet visible={accountSheetOpen} onClose={() => setAccountSheetOpen(false)}>
        <View style={homeStyles.sheetStack}>
          <View style={homeStyles.greetingRow}>
            <View style={homeStyles.greetingTextCol}>
              <Text style={homeStyles.heroTitle} numberOfLines={1}>
                {displayName}
              </Text>
              <Text style={homeStyles.cardBody} numberOfLines={1}>
                {data?.profile.primaryBike || (guest ? 'Guest account' : session.user.email || 'Active rider')}
              </Text>
            </View>
            <Avatar name={displayName} uri={data?.profile.avatarUrl} size="lg" />
          </View>
          {guest ? (
            <SecondaryButton
              title="Upgrade guest account"
              onPress={() => {
                setAccountSheetOpen(false)
                router.push('/auth?upgrade=1' as Href)
              }}
            />
          ) : null}
          <SecondaryButton
            title="Sign out"
            variant="danger"
            loading={actionBusy}
            onPress={() => void handleSignOut()}
          />
        </View>
      </BottomSheet>
    </SafeAreaView>
  )
}

const homeStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  shell: {
    flexGrow: 1,
    width: '100%',
    maxWidth: Intro.pageMax,
    alignSelf: 'center',
    padding: Spacing.lg,
    paddingBottom: TouchTargets.tabBarHeight + Spacing.xxxl,
  },
  routeGlimpse: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stack: {
    gap: Spacing.lg,
  },
  cardStack: {
    gap: Spacing.md,
  },
  sheetStack: {
    gap: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  greetingTextCol: {
    flex: 1,
    gap: Spacing.xxs,
  },
  greetingLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  greetingName: {
    ...Typography.titleLarge,
    color: Colors.text,
  },
  greetingMeta: {
    ...Typography.bodySmall,
    color: Colors.textMuted,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  monoTag: {
    ...TypeScale.caption,
    ...TypeScale.metricTabular,
    color: Colors.blue,
  },
  heroTitle: {
    ...TypeScale.title,
  },
  cardTitle: {
    ...TypeScale.headline,
  },
  cardBody: {
    ...TypeScale.body,
  },
  metaList: {
    gap: Spacing.xs,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  metaText: {
    ...TypeScale.body,
    flex: 1,
  },
  captionText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  noticeText: {
    ...Typography.bodySmall,
    color: Colors.blue,
  },
  errorText: {
    ...Typography.bodySmall,
    color: Colors.violet,
  },
  packLeft: {
    flex: 1,
    gap: Spacing.xs,
  },
  packTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  packCountCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  packCount: {
    ...TypeScale.display,
    ...TypeScale.metricTabular,
    color: Colors.blue,
  },
  sectionBlock: {
    gap: Spacing.sm,
  },
  sectionLabel: {
    ...TypeScale.label,
  },
  hazardStrip: {
    gap: Spacing.sm,
    paddingRight: Spacing.sm,
  },
  hazardCard: {
    minWidth: TouchTargets.primaryButtonHeight * 3,
  },
  hazardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  hazardAge: {
    ...Typography.caption,
    color: Colors.red,
  },
  hazardTitle: {
    ...Typography.headline,
    color: Colors.text,
  },
  allClearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  allClearText: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  quickTile: {
    flex: 1,
    minHeight: TouchTargets.minTouch + Spacing.lg,
    backgroundColor: Colors.card,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  quickTilePressed: {
    backgroundColor: Colors.cardHover,
  },
  quickLabel: {
    ...Typography.caption,
    color: Colors.text,
    textAlign: 'center',
  },
  input: {
    ...Typography.body,
    color: Colors.text,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    minHeight: TouchTargets.minTouch,
    paddingHorizontal: Spacing.md,
  },
})
function DemoScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ sheet?: string }>()
  const { width } = useWindowDimensions()
  const { data: rides, isLoading, refetch } = useRides()

  const { isPlaying, toggle: toggleSound } = useSound()

  const [refreshing, setRefreshing] = useState(false)
  const [routeSheetOpen, setRouteSheetOpen] = useState(params.sheet === 'route')
  const [garageSheetOpen, setGarageSheetOpen] = useState(params.sheet === 'garage')
  const [activeReel, setActiveReel] = useState<ReelClip | null>(
    params.sheet === 'reel' ? reelClips[0] : null
  )
  const [selectedExhaust, setSelectedExhaust] = useState('Harley 114 V-Twin')
  const [isPlayingExhaust, setIsPlayingExhaust] = useState(false)

  // Current featured ride
  const featuredRide = rides?.[0] || {
    id: 'r_sunrise',
    title: 'Sunrise NH-44 Express',
    distanceKm: 140,
    startTime: 'Sun 10 Nov • 05:30 AM',
    meetupLabel: 'Haveli Dhaba, Murthal (NH-44)',
  }

  const confirmedAvatars = profiles.slice(0, 5).map((p) => ({
    name: p.fullName,
  }))

  const onRefresh = async () => {
    setRefreshing(true)
    triggerHaptic('light')
    await refetch()
    setTimeout(() => {
      setRefreshing(false)
      triggerHaptic('success')
    }, 800)
  }

  const handleSoundToggle = () => {
    triggerHaptic('light')
    toggleSound()
  }

  const handleExhaustPreview = (soundName: string) => {
    triggerHaptic('medium')
    setSelectedExhaust(soundName)
    setIsPlayingExhaust(true)
    setTimeout(() => setIsPlayingExhaust(false), 2400)
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.blue}
            colors={[Colors.blue]}
          />
        }
      >
        {/* Custom Wheel Refresh Indicator */}
        <PullToRefreshWheel refreshing={refreshing} />

        {/* 1. Header: Pack Status Pill, Sound Toggle, Avatar */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.liveIndicatorRing}>
              <View style={styles.liveIndicatorDot} />
            </View>
            <Text style={styles.packStatusText}>LIVE PACK • NH-44 RUN</Text>
          </View>

          <View style={styles.headerRight}>
            {/* Ambient Sound Toggle: Miniature Equalizer when playing */}
            <Pressable
              style={[
                styles.soundToggleSlot,
                isPlaying && styles.soundToggleSlotActive,
              ]}
              onPress={handleSoundToggle}
              accessibilityRole="button"
              accessibilityLabel={
                isPlaying ? 'Mute ambient engine audio' : 'Play ambient engine audio'
              }
            >
              {isPlaying ? (
                <EqualizerIcon isPlaying={true} color={Colors.violet} size={18} />
              ) : (
                <VolumeX size={18} color={Colors.textMuted} />
              )}
            </Pressable>

            {/* Profile & Garage Avatar */}
            <Pressable
              onPress={() => {
                triggerHaptic('selection')
                setGarageSheetOpen(true)
              }}
              accessibilityRole="button"
              accessibilityLabel="Open Rider Profile and Garage"
            >
              <Avatar
                name="Arjun Singh"
                size={38}
                isLive={true}
              />
            </Pressable>
          </View>
        </View>

        {/* 2. Hero Card: "Next Ride" */}
        <View style={styles.sectionMargin}>
          <GlassCard glow="blue" style={styles.heroCard}>
            {/* Top Badge & Distance */}
            <View style={styles.heroTopRow}>
              <Pill
                label="NEXT CONFIRMED RIDE"
                tone="blue"
                size="sm"
                icon={<Radio size={10} color={Colors.blue} />}
              />
              <Text style={styles.heroDistance}>
                {featuredRide.distanceKm} km
              </Text>
            </View>

            {/* Ride Title */}
            <Text style={styles.heroTitle} numberOfLines={1}>
              {featuredRide.title}
            </Text>

            {/* Date & Time */}
            <View style={styles.heroMetaRow}>
              <View style={styles.metaItem}>
                <Calendar size={13} color={Colors.blue} />
                <Text style={styles.metaText}>Sun 10 Nov</Text>
              </View>
              <View style={styles.metaItem}>
                <Clock size={13} color={Colors.blue} />
                <Text style={styles.metaText}>05:30 AM</Text>
              </View>
            </View>

            {/* Meeting Place */}
            <View style={styles.meetupRow}>
              <MapPin size={14} color={Colors.violet} />
              <Text style={styles.meetupText} numberOfLines={1}>
                {featuredRide.meetupLabel}
              </Text>
            </View>

            {/* Weather Chip & Confirmed Avatars */}
            <View style={styles.ridersAndWeatherRow}>
              <View style={styles.weatherChip}>
                <CloudSun size={12} color="#FBBF24" />
                <Text style={styles.weatherText}>22°C Clear • 0% Rain</Text>
              </View>

              <View style={styles.avatarStackWrap}>
                <AvatarStack users={confirmedAvatars} max={4} size="sm" />
              </View>
            </View>

            {/* Route Planner Trigger Button */}
            <Pressable
              style={styles.routePlannerButton}
              onPress={() => {
                triggerHaptic('light')
                setRouteSheetOpen(true)
              }}
              accessibilityRole="button"
              accessibilityLabel="View route waypoints"
            >
              <Navigation size={13} color={Colors.blue} />
              <Text style={styles.routePlannerButtonText}>
                View 4 Route Waypoints
              </Text>
            </Pressable>

            {/* ONE BIG PRIMARY BUTTON: Start Ride (56px) */}
            <PrimaryButton
              title="Start Ride"
              icon={<Play size={18} color="#000000" fill="#000000" />}
              onPress={() => {
                triggerHaptic('medium')
                router.push('/(tabs)/pack' as any)
              }}
              style={styles.heroActionButton}
            />
          </GlassCard>
        </View>

        {/* 3. Horizontal Story-Style Pack Highlights (Reels & Runs) */}
        <View style={styles.sectionMargin}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleRow}>
              <Sparkles size={15} color={Colors.blue} />
              <Text style={styles.sectionTitle}>PACK HIGHLIGHTS</Text>
            </View>
            <Pill label="6 REELS" tone="neutral" size="sm" />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.reelsScrollContent}
          >
            {reelClips.map((clip) => (
              <Pressable
                key={clip.id}
                style={styles.reelCard}
                onPress={() => {
                  triggerHaptic('selection')
                  setActiveReel(clip)
                }}
                accessibilityRole="button"
                accessibilityLabel={`Watch reel: ${clip.label}`}
              >
                <View style={styles.reelArtwork}>
                  <View style={styles.reelBadge}>
                    <Text style={styles.reelBadgeText}>
                      {clip.durationSec}s
                    </Text>
                  </View>
                  <View style={styles.reelCenterIcon}>
                    <Play size={20} color={Colors.text} fill={Colors.text} />
                  </View>
                  <View style={styles.reelDbTag}>
                    <Flame size={10} color="#F59E0B" />
                    <Text style={styles.reelDbText}>101 dB</Text>
                  </View>
                </View>

                <Text style={styles.reelTitle} numberOfLines={1}>
                  {clip.label}
                </Text>
                <Text style={styles.reelAuthor}>Simran Kaur</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Bottom padding to clear floating tab bar */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* 4. Route Planner BottomSheet */}
      <BottomSheet
        visible={routeSheetOpen}
        onClose={() => setRouteSheetOpen(false)}
        maxHeight={520}
      >
        <View style={styles.sheetHeader}>
          <View>
            <Text style={styles.sheetTitle}>Sunrise NH-44 Route</Text>
            <Text style={styles.sheetSubtitle}>140 km • 4 Planned Stops</Text>
          </View>
          <Pressable
            onPress={() => setRouteSheetOpen(false)}
            style={styles.sheetCloseButton}
            accessibilityLabel="Close route planner"
          >
            <X size={18} color={Colors.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.waypointsList}>
          <View style={styles.waypointItem}>
            <View style={[styles.waypointDot, styles.dotBlue]} />
            <View style={styles.waypointInfo}>
              <Text style={styles.waypointTitle}>WP 1: Mukarba Chowk</Text>
              <Text style={styles.waypointDesc}>0 km • Muster & Rollout 05:30</Text>
            </View>
          </View>

          <View style={styles.waypointItem}>
            <View style={[styles.waypointDot, styles.dotViolet]} />
            <View style={styles.waypointInfo}>
              <Text style={styles.waypointTitle}>WP 2: Haveli Murthal</Text>
              <Text style={styles.waypointDesc}>48 km • Chai & Paratha Stop</Text>
            </View>
          </View>

          <View style={styles.waypointItem}>
            <View style={[styles.waypointDot, styles.dotGreen]} />
            <View style={styles.waypointInfo}>
              <Text style={styles.waypointTitle}>WP 3: Karnal Bypass</Text>
              <Text style={styles.waypointDesc}>92 km • HP Fuel Top-up</Text>
            </View>
          </View>

          <View style={styles.waypointItem}>
            <View style={[styles.waypointDot, styles.dotBlue]} />
            <View style={styles.waypointInfo}>
              <Text style={styles.waypointTitle}>WP 4: Dharampur Ridge</Text>
              <Text style={styles.waypointDesc}>140 km • Final Pack Summit</Text>
            </View>
          </View>
        </View>

        <PrimaryButton
          title="Export GPX to GPS"
          onPress={() => {
            triggerHaptic('success')
            setRouteSheetOpen(false)
          }}
          style={styles.sheetPrimaryButton}
        />
      </BottomSheet>

      {/* 5. Garage & Exhaust Audio BottomSheet */}
      <BottomSheet
        visible={garageSheetOpen}
        onClose={() => setGarageSheetOpen(false)}
        maxHeight={560}
      >
        <View style={styles.sheetHeader}>
          <View>
            <Text style={styles.sheetTitle}>Rider Garage & Sounds</Text>
            <Text style={styles.sheetSubtitle}>Arjun Singh • Road Captain</Text>
          </View>
          <Pressable
            onPress={() => setGarageSheetOpen(false)}
            style={styles.sheetCloseButton}
            accessibilityLabel="Close garage"
          >
            <X size={18} color={Colors.textSecondary} />
          </Pressable>
        </View>

        {/* Primary Bike Card */}
        <View style={styles.bikeCard}>
          <View style={styles.bikeCardTop}>
            <Text style={styles.bikeModel}>{garage.model}</Text>
            <Pill label={garage.plate} tone="blue" size="sm" />
          </View>
          <View style={styles.bikeStatsRow}>
            <View style={styles.bikeStat}>
              <Text style={styles.bikeStatLabel}>ODOMETER</Text>
              <Text style={styles.bikeStatVal}>{garage.odometerKm.toLocaleString()} km</Text>
            </View>
            <View style={styles.bikeStat}>
              <Text style={styles.bikeStatLabel}>TYRES (PSI)</Text>
              <Text style={styles.bikeStatVal}>F:36 / R:40</Text>
            </View>
            <View style={styles.bikeStat}>
              <Text style={styles.bikeStatLabel}>NEXT OIL</Text>
              <Text style={styles.bikeStatVal}>980 km</Text>
            </View>
          </View>
        </View>

        {/* Exhaust Sounds Selector */}
        <Text style={styles.exhaustSectionHeader}>EXHAUST SOUND PROFILE</Text>
        <View style={styles.exhaustList}>
          {['Harley 114 V-Twin', 'RE 650 Twin', 'KTM 390 Single'].map((sound) => {
            const isSelected = selectedExhaust === sound
            return (
              <Pressable
                key={sound}
                style={[
                  styles.exhaustItem,
                  isSelected && styles.exhaustItemActive,
                ]}
                onPress={() => handleExhaustPreview(sound)}
                accessibilityRole="button"
                accessibilityLabel={`Select and preview ${sound}`}
              >
                <View style={styles.exhaustItemLeft}>
                  <Flame
                    size={14}
                    color={isSelected ? Colors.blue : Colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.exhaustName,
                      isSelected && styles.exhaustNameActive,
                    ]}
                  >
                    {sound}
                  </Text>
                </View>
                {isSelected && isPlayingExhaust ? (
                  <Pill label="104 dB REVVING" tone="blue" size="sm" />
                ) : (
                  <Text style={styles.previewText}>Tap to Preview</Text>
                )}
              </Pressable>
            )
          })}
        </View>
      </BottomSheet>

      {/* 6. Reel Viewer Modal / Sheet */}
      <BottomSheet
        visible={Boolean(activeReel)}
        onClose={() => setActiveReel(null)}
        maxHeight={480}
      >
        {activeReel && (
          <View style={styles.reelModalContent}>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>{activeReel.label}</Text>
                <Text style={styles.sheetSubtitle}>Simran Kaur • Pack Creator</Text>
              </View>
              <Pressable
                onPress={() => setActiveReel(null)}
                style={styles.sheetCloseButton}
              >
                <X size={18} color={Colors.textSecondary} />
              </Pressable>
            </View>

            {/* Audio Wave Visualizer Simulation */}
            <View style={styles.audioWaveContainer}>
              {[24, 48, 64, 88, 52, 96, 72, 38, 80, 56, 32].map((h, i) => (
                <View
                  key={`wave-${i}`}
                  style={[
                    styles.audioWaveBar,
                    { height: h * 0.7, backgroundColor: Colors.blue },
                  ]}
                />
              ))}
            </View>

            <View style={styles.reelMetaRow}>
              <Pill label="101 dB AUDIO" tone="violet" size="sm" />
              <Pill label="4K HIGH SPEED" tone="blue" size="sm" />
            </View>

            <PrimaryButton
              title="Join Next Weekend Run"
              onPress={() => {
                triggerHaptic('success')
                setActiveReel(null)
              }}
              style={styles.sheetPrimaryButton}
            />
          </View>
        )}
      </BottomSheet>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background, // Pure #000000
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: 120,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    gap: 8,
  },
  liveIndicatorRing: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveIndicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.green,
  },
  packStatusText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 11,
    color: Colors.green,
    letterSpacing: 0.5,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  soundToggleSlot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundToggleSlotActive: {
    borderColor: 'rgba(139, 92, 246, 0.5)',
    backgroundColor: 'rgba(139, 92, 246, 0.12)',
  },
  sectionMargin: {
    marginBottom: Spacing.xl,
  },
  heroCard: {
    padding: Spacing.lg,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  heroDistance: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 16,
    color: Colors.blue,
  },
  heroTitle: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 22,
    lineHeight: 28,
    color: Colors.text,
    letterSpacing: -0.5,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 12,
    color: Colors.textSecondary,
  },
  meetupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.sm,
  },
  meetupText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: Colors.textSecondary,
    flex: 1,
  },
  ridersAndWeatherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  weatherChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    gap: 5,
  },
  weatherText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 10,
    color: '#FBBF24',
  },
  avatarStackWrap: {
    alignItems: 'flex-end',
  },
  routePlannerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 177, 251, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(16, 177, 251, 0.2)',
    paddingVertical: Spacing.xs,
    borderRadius: Radii.button,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  routePlannerButtonText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 11,
    color: Colors.blue,
  },
  heroActionButton: {
    marginTop: Spacing.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 12,
    color: Colors.textSecondary,
    letterSpacing: 0.8,
  },
  reelsScrollContent: {
    gap: Spacing.md,
  },
  reelCard: {
    width: 140,
  },
  reelArtwork: {
    width: 140,
    height: 190,
    borderRadius: Radii.md,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  reelBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  reelBadgeText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 9,
    color: Colors.text,
  },
  reelCenterIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 177, 251, 0.3)',
    borderWidth: 1,
    borderColor: Colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reelDbTag: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  reelDbText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 9,
    color: '#F59E0B',
  },
  reelTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: Colors.text,
    marginTop: 6,
  },
  reelAuthor: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  bottomSpacer: {
    height: 90,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  sheetTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: Colors.text,
  },
  sheetSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  sheetCloseButton: {
    padding: Spacing.xs,
  },
  waypointsList: {
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  waypointItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  waypointDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 3,
  },
  dotBlue: {
    backgroundColor: Colors.blue,
  },
  dotViolet: {
    backgroundColor: Colors.violet,
  },
  dotGreen: {
    backgroundColor: Colors.green,
  },
  waypointInfo: {
    flex: 1,
  },
  waypointTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: Colors.text,
  },
  waypointDesc: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  sheetPrimaryButton: {
    width: '100%',
  },
  bikeCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: Radii.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  bikeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  bikeModel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: Colors.text,
  },
  bikeStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.xs,
  },
  bikeStat: {
    alignItems: 'flex-start',
  },
  bikeStatLabel: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 9,
    color: Colors.textMuted,
  },
  bikeStatVal: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 12,
    color: Colors.blue,
    marginTop: 1,
  },
  exhaustSectionHeader: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 10,
    color: Colors.textMuted,
    letterSpacing: 0.8,
    marginBottom: Spacing.xs,
  },
  exhaustList: {
    gap: Spacing.xs,
    marginBottom: Spacing.xl,
  },
  exhaustItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  exhaustItemActive: {
    borderColor: Colors.blueBorder,
    backgroundColor: 'rgba(16, 177, 251, 0.08)',
  },
  exhaustItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  exhaustName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: Colors.textSecondary,
  },
  exhaustNameActive: {
    color: Colors.text,
  },
  previewText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 11,
    color: Colors.blue,
  },
  reelModalContent: {
    alignItems: 'center',
  },
  audioWaveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 80,
    width: '100%',
    marginVertical: Spacing.lg,
  },
  audioWaveBar: {
    width: 6,
    borderRadius: 3,
  },
  reelMetaRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
})
