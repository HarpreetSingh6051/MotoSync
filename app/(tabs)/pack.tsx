import { randomUUID } from 'expo-crypto'
import { demoMode } from '@/lib/environment'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useQuery } from '@tanstack/react-query'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Polyline,
  Stop,
  Text as SvgText,
} from 'react-native-svg'
import { emitSosAlert } from '@/lib/notifications'
import {
  AlertTriangle,
  BatteryCharging,
  Compass,
  Crosshair,
  Crown,
  Fuel,
  Gauge,
  LocateFixed,
  Map as MapIcon,
  Navigation,
  Navigation2,
  PauseCircle,
  Phone,
  Radio,
  ShieldAlert,
  Siren,
  Users,
  Check,
  X,
} from 'lucide-react-native'
import {
  Colors,
  Intro,
  Motion,
  Radii,
  Shadows,
  Spacing,
  TouchTargets,
  Typography,
} from '@/theme/tokens'
import {
  AnimatedNumber,
  Avatar,
  BottomSheet,
  DistanceBadge,
  GlassCard,
  Pill,
  PrimaryButton,
  SecondaryButton,
  Skeleton,
} from '@/components/ui'
import { useRiderSession } from '@/context/RiderSession'
import { riderRequest } from '@/lib/riderApi'
import {
  batteryThrottleMs,
  bearingDegrees,
  createPackSocket,
  distanceMeters,
  formatDistanceBadge,
  formatLastSeen,
  isRiderStale,
  readBatteryPercent,
  type CaptainCommand,
  type GeoPoint,
  type HazardType,
  type PackData,
  type PackHazard,
  type PackRiderLive,
} from '@/lib/livePack'
import { triggerHaptic } from '@/lib/haptics'
import { useReducedMotion } from '@/lib/motion'
import { useAppStore } from '@/store/useAppStore'

interface PackRider {
  id: string
  name: string
  role: 'Road Captain' | 'Tail Sweep' | 'Scout' | 'Pack Member'
  bike: string
  battery: number
  speedKmh: number
  distanceFromLeadM: number
  color: string
  coords: { x: number; y: number }
  status: 'active' | 'warning' | 'idle'
}

const MOCK_RIDERS: PackRider[] = [
  {
    id: 'u_kabir',
    name: 'Kabir Mehta',
    role: 'Scout',
    bike: 'Triumph Scrambler 900',
    battery: 92,
    speedKmh: 86,
    distanceFromLeadM: 0,
    color: Colors.blue,
    coords: { x: 230, y: 140 },
    status: 'active',
  },
  {
    id: 'u_arjun',
    name: 'Arjun Singh (You)',
    role: 'Road Captain',
    bike: 'Harley-Davidson Fat Bob 114',
    battery: 88,
    speedKmh: 84,
    distanceFromLeadM: 85,
    color: Colors.blue,
    coords: { x: 175, y: 220 },
    status: 'active',
  },
  {
    id: 'u_simran',
    name: 'Simran Kaur',
    role: 'Pack Member',
    bike: 'Royal Enfield Himalayan 450',
    battery: 79,
    speedKmh: 82,
    distanceFromLeadM: 190,
    color: Colors.violet,
    coords: { x: 130, y: 310 },
    status: 'active',
  },
  {
    id: 'u_dev',
    name: 'Devansh Chauhan',
    role: 'Tail Sweep',
    bike: 'RE Continental GT 650',
    battery: 64,
    speedKmh: 80,
    distanceFromLeadM: 340,
    color: Colors.green,
    coords: { x: 75, y: 400 },
    status: 'active',
  },
]

export default function PackScreen() {
  return demoMode ? (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <Text style={{ color: Colors.blue, padding: Spacing.md }}>
        DEMO · sample data and simulated actions
      </Text>
      <DemoScreen />
    </View>
  ) : (
    <LivePackScreen />
  )
}

const HAZARD_OPTIONS: { type: HazardType; label: string; hint: string }[] = [
  { type: 'pothole', label: 'Pothole', hint: 'Rough patch or crater ahead' },
  { type: 'police', label: 'Police', hint: 'Checkpoint or speed trap' },
  { type: 'accident', label: 'Accident', hint: 'Lane blocked or crash' },
  { type: 'fuel', label: 'Fuel', hint: 'Fuel station or low tank stop' },
]

function projectToCanvas(
  point: GeoPoint,
  center: GeoPoint,
  width: number,
  height: number,
  zoomScale: number,
) {
  const latScale = 111320
  const lngScale = 111320 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180))
  const dxMeters = (point.lng - center.lng) * lngScale
  const dyMeters = (point.lat - center.lat) * latScale
  const pxPerMeter = (Math.min(width, height) / 2200) * zoomScale
  return {
    x: width / 2 + dxMeters * pxPerMeter,
    y: height / 2 - dyMeters * pxPerMeter,
  }
}

function LivePackScreen() {
  const { session, ready } = useRiderSession()
  const router = useRouter()
  const params = useLocalSearchParams<{ packId?: string }>()
  const { width, height } = useWindowDimensions()
  const reduced = useReducedMotion()
  const radarSweep = useSharedValue(0)
  const radarSweepStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${radarSweep.value}deg` }],
  }))

  const targetPackId = params.packId || 'active'

  const packQuery = useQuery({
    queryKey: ['pack', session?.user.id, targetPackId],
    enabled: Boolean(ready && session),
    queryFn: () => riderRequest<{ pack: PackData | null }>(`packs/${targetPackId}`),
  })

  const [viewMode, setViewMode] = useState<'map' | 'radar'>('map')

  useEffect(() => {
    if (viewMode === 'radar' && !reduced) {
      radarSweep.value = 0
      radarSweep.value = withRepeat(
        withTiming(360, {
          duration: Motion.durations.radarSweepMs,
          easing: Easing.linear,
        }),
        -1,
        false,
      )
    } else {
      radarSweep.value = 0
    }
  }, [viewMode, reduced, radarSweep])
  const [liveRiders, setLiveRiders] = useState<Record<string, PackRiderLive>>({})
  const [liveHazards, setLiveHazards] = useState<PackHazard[]>([])
  const [focusedRiderId, setFocusedRiderId] = useState<string | null>(null)
  const [zoomScale, setZoomScale] = useState(1)
  const [socketState, setSocketState] = useState<'connected' | 'reconnecting' | 'disconnected'>('reconnecting')
  const [permissionDenied, setPermissionDenied] = useState(false)
  const [gpsOff, setGpsOff] = useState(false)
  const [selfCoords, setSelfCoords] = useState<GeoPoint | null>(null)
  const [selfHeading, setSelfHeading] = useState(0)
  const [batteryPct, setBatteryPct] = useState<number | null>(null)
  const [hazardSheetOpen, setHazardSheetOpen] = useState(false)
  const [hazardBusy, setHazardBusy] = useState(false)
  const [sosCountdown, setSosCountdown] = useState<number | null>(null)
  const [bannerAlert, setBannerAlert] = useState<string>('')
  const [nowMs, setNowMs] = useState(() => Date.now())

  const socketRef = useRef<ReturnType<typeof createPackSocket>>(null)
  const sosTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const sosOperationRef = useRef<string | null>(null)
  const sosStartRef = useRef<number>(0)

  const pack = packQuery.data?.pack ?? null
  const packId = pack?.id ?? null

  // Snap points: 0 = collapsed, 1 = half, 2 = expanded
  const snapHeights = useMemo(
    () => [
      TouchTargets.primaryButtonHeight + Spacing.xxxl * 2,
      Math.round(height * 0.44),
      Math.round(height * 0.76),
    ],
    [height],
  )
  const [snapIndex, setSnapIndex] = useState(1)
  const sheetHeight = useSharedValue(snapHeights[1])

  const snapTo = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(2, idx))
      setSnapIndex(clamped)
      const target = snapHeights[clamped]
      sheetHeight.value = reduced ? target : withSpring(target, Motion.spring)
    },
    [reduced, sheetHeight, snapHeights],
  )

  useEffect(() => {
    sheetHeight.value = snapHeights[snapIndex]
  }, [snapHeights, snapIndex, sheetHeight])

  // Refresh stale-rider clock every 5s
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 5000)
    return () => clearInterval(id)
  }, [])

  // Merge initial pack riders/hazards
  useEffect(() => {
    if (!pack) return
    setLiveRiders((prev) => {
      const next = { ...prev }
      for (const r of pack.riders) {
        if (!next[r.id]) next[r.id] = r
      }
      return next
    })
    setLiveHazards(pack.hazards)
  }, [pack])

  // Socket lifecycle & auto-reconnect
  const connectSocket = useCallback(() => {
    if (!packId) return
    if (socketRef.current) {
      socketRef.current.disconnect()
      socketRef.current = null
    }
    const socket = createPackSocket(packId)
    if (!socket) {
      setSocketState('disconnected')
      return
    }
    socketRef.current = socket
    setSocketState('reconnecting')

    socket.on('connect', () => {
      setSocketState('connected')
      socket.emit('join_pack', { packId })
    })
    socket.on('disconnect', () => {
      setSocketState('reconnecting')
    })
    socket.on('connect_error', () => {
      setSocketState('disconnected')
    })
    socket.on('pack_snapshot', (payload: { riders?: PackRiderLive[] }) => {
      if (!Array.isArray(payload?.riders)) return
      setLiveRiders((prev) => {
        const next = { ...prev }
        for (const r of payload.riders!) next[r.id] = { ...next[r.id], ...r }
        return next
      })
    })
    socket.on('rider_location', (payload: { rider?: PackRiderLive }) => {
      const r = payload?.rider
      if (!r?.id) return
      setLiveRiders((prev) => ({
        ...prev,
        [r.id]: { ...prev[r.id], ...r },
      }))
    })
    socket.on('hazard_reported', (hazard: PackHazard) => {
      if (!hazard?.id) return
      setLiveHazards((prev) => [hazard, ...prev.filter((h) => h.id !== hazard.id)].slice(0, 12))
      triggerHaptic('warning')
    })
    socket.on('sos_triggered', (payload: { riderName?: string; lat?: number; lng?: number; rideId?: string }) => {
      triggerHaptic('heavy')
      setBannerAlert(`SOS triggered by ${payload?.riderName || 'a rider'}!`)
      emitSosAlert({
        id: `sos-${Date.now()}`,
        riderName: payload?.riderName || 'Pack Rider',
        lat: payload?.lat ?? null,
        lng: payload?.lng ?? null,
        rideId: payload?.rideId ?? null,
      })
    })
    socket.on(
      'captain_signal',
      (payload: { command?: CaptainCommand; senderName?: string }) => {
        triggerHaptic('warning')
        const labels: Record<CaptainCommand, string> = {
          regroup: 'Regroup call',
          slow_down: 'Slow down',
          rest_stop: 'Rest stop ahead',
        }
        const label = payload?.command ? labels[payload.command] : 'Pack signal'
        setBannerAlert(`${payload?.senderName || 'Captain'}: ${label}`)
      },
    )
  }, [packId])

  useEffect(() => {
    if (!packId) return
    connectSocket()
    return () => {
      const socket = socketRef.current
      if (socket) {
        socket.emit('leave_pack', { packId })
        socket.disconnect()
        socketRef.current = null
      }
    }
  }, [packId, connectSocket])

  // Battery-aware location tracking + cleanup
  const startLocationWatch = useCallback(async (signal: AbortSignal) => {
    if (!packId) return () => {}
    let batterySub: { remove: () => void } | null = null
    let locationSub: { remove: () => void } | null = null
    let webWatchId: number | null = null
    let active = true

    const currentBat = await readBatteryPercent()
    if (active) setBatteryPct(currentBat)
    const throttle = batteryThrottleMs(currentBat)

    const emitPosition = (lat: number, lng: number, heading: number, speedMps: number | null, bat: number | null) => {
      if (!active || signal.aborted) return
      setSelfCoords({ lat, lng })
      setSelfHeading(Number.isFinite(heading) ? heading : 0)
      const speedKmh = speedMps != null && speedMps >= 0 ? Math.round(speedMps * 3.6) : 0
      socketRef.current?.emit('location_update', {
        packId,
        lat,
        lng,
        heading: Number.isFinite(heading) ? heading : 0,
        speedKmh,
        battery: bat,
      })
    }

    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        setPermissionDenied(false)
        setGpsOff(false)
        webWatchId = navigator.geolocation.watchPosition(
          (pos) => {
            emitPosition(
              pos.coords.latitude,
              pos.coords.longitude,
              pos.coords.heading ?? 0,
              pos.coords.speed,
              currentBat,
            )
          },
          (err) => {
            if (err.code === 1) setPermissionDenied(true)
            else setGpsOff(true)
          },
          {
            enableHighAccuracy: (currentBat ?? 100) > 20,
            maximumAge: throttle.timeInterval,
            timeout: 10000,
          },
        )
      } else {
        setGpsOff(true)
      }
    } else {
      try {
        const Location = await import('expo-location')
        const Battery = await import('expo-battery')
        const servicesOn = await Location.hasServicesEnabledAsync()
        if (!servicesOn && active) {
          setGpsOff(true)
          return () => {}
        }
        const { status } = await Location.requestForegroundPermissionsAsync()
        if (status !== 'granted') {
          if (active) setPermissionDenied(true)
          return () => {}
        }
        if (active) {
          setPermissionDenied(false)
          setGpsOff(false)
        }
        batterySub = Battery.addBatteryLevelListener(({ batteryLevel }) => {
          if (active && batteryLevel >= 0) setBatteryPct(Math.round(batteryLevel * 100))
        })
        locationSub = await Location.watchPositionAsync(
          {
            accuracy:
              (currentBat ?? 100) > 20
                ? Location.Accuracy.High
                : Location.Accuracy.Balanced,
            timeInterval: throttle.timeInterval,
            distanceInterval: throttle.distanceInterval,
          },
          (loc) => {
            emitPosition(
              loc.coords.latitude,
              loc.coords.longitude,
              loc.coords.heading ?? 0,
              loc.coords.speed,
              currentBat,
            )
          },
        )
      } catch {
        if (active) setGpsOff(true)
      }
    }

    return () => {
      active = false
      locationSub?.remove()
      batterySub?.remove()
      if (webWatchId != null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(webWatchId)
      }
    }
  }, [packId])

  useEffect(() => {
    const controller = new AbortController()
    let cleanup: (() => void) | undefined
    startLocationWatch(controller.signal).then((fn) => {
      if (controller.signal.aborted) fn()
      else cleanup = fn
    })
    return () => {
      controller.abort()
      cleanup?.()
    }
  }, [startLocationWatch])

  useEffect(() => {
    return () => {
      if (sosTimerRef.current) clearInterval(sosTimerRef.current)
    }
  }, [])

  const ridersList = useMemo(() => {
    const list = Object.values(liveRiders)
    return list.sort((a, b) => {
      if (a.isCaptain && !b.isCaptain) return -1
      if (!a.isCaptain && b.isCaptain) return 1
      return a.name.localeCompare(b.name)
    })
  }, [liveRiders])

  const liveCount = useMemo(
    () => ridersList.filter((r) => !isRiderStale(r.lastSeenAt, nowMs)).length,
    [ridersList, nowMs],
  )

  const defaultCenter: GeoPoint = useMemo(() => {
    const focused = ridersList.find((r) => r.id === focusedRiderId)
    if (focused?.lat != null && focused?.lng != null) {
      return { lat: focused.lat, lng: focused.lng }
    }
    if (selfCoords) return selfCoords
    const firstWithCoords = ridersList.find((r) => r.lat != null && r.lng != null)
    if (firstWithCoords) return { lat: firstWithCoords.lat!, lng: firstWithCoords.lng! }
    if (pack?.routePolyline.length) return pack.routePolyline[0]
    return { lat: 12.9716, lng: 77.5946 }
  }, [focusedRiderId, pack, ridersList, selfCoords])

  const handleHazardSelect = async (type: HazardType) => {
    if (!packId) return
    setHazardBusy(true)
    try {
      const created = await riderRequest<PackHazard>('hazards', {
        rideId: packId,
        type,
        lat: selfCoords?.lat,
        lng: selfCoords?.lng,
      })
      socketRef.current?.emit('hazard_ping', {
        packId,
        type,
        lat: selfCoords?.lat,
        lng: selfCoords?.lng,
      })
      setLiveHazards((prev) => [created, ...prev.filter((h) => h.id !== created.id)].slice(0, 12))
      triggerHaptic('warning')
      setHazardSheetOpen(false)
      setBannerAlert(`Hazard pinged: ${type}`)
    } catch (err) {
      setBannerAlert(err instanceof Error ? err.message : 'Could not send hazard.')
    } finally {
      setHazardBusy(false)
    }
  }

  const startSosHold = () => {
    if (!packId) return
    sosStartRef.current = Date.now()
    setSosCountdown(3)
    triggerHaptic('medium')
    if (sosTimerRef.current) clearInterval(sosTimerRef.current)
    sosTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - sosStartRef.current
      if (elapsed >= 1000) {
        if (sosTimerRef.current) {
          clearInterval(sosTimerRef.current)
          sosTimerRef.current = null
        }
        setSosCountdown(null)
        triggerHaptic('heavy')
        sosOperationRef.current ??= randomUUID()
        setBannerAlert('Sending SOS…')
        void riderRequest('sos', {
          id: sosOperationRef.current, rideId: packId,
          lat: selfCoords?.lat, lng: selfCoords?.lng,
        }).then(() => {
          setBannerAlert('SOS received by the server.')
          sosOperationRef.current = null
        }).catch(() => setBannerAlert('SOS not delivered. Hold SOS to retry.'))
      } else {
        const nextStep = elapsed < 350 ? 3 : elapsed < 700 ? 2 : 1
        setSosCountdown(nextStep)
        triggerHaptic('light')
      }
    }, 250)
  }

  const cancelSosHold = () => {
    if (sosTimerRef.current) {
      clearInterval(sosTimerRef.current)
      sosTimerRef.current = null
    }
    setSosCountdown(null)
  }

  const sendCaptainCommand = (command: CaptainCommand, label: string) => {
    if (!packId) return
    triggerHaptic('success')
    socketRef.current?.emit('captain_command', { packId, command })
    setBannerAlert(`Captain command sent: ${label}`)
  }

  const sheetDrag = Gesture.Pan()
    .runOnJS(true)
    .onEnd(({ translationY }) => {
      if (translationY < -Spacing.xxxl) snapTo(snapIndex + 1)
      else if (translationY > Spacing.xxxl) snapTo(snapIndex - 1)
    })

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    height: sheetHeight.value,
  }))

  const fabAnimatedStyle = useAnimatedStyle(() => ({
    bottom: sheetHeight.value + Spacing.md,
    opacity: snapIndex === 2 ? 0 : 1,
  }))

  if (!ready) {
    return (
      <SafeAreaView style={packStyles.screen}>
        <View style={packStyles.stateShell}>
          <Skeleton width="60%" height={Spacing.xxl} />
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 4} borderRadius={Radii.card} />
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2} borderRadius={Radii.card} />
        </View>
      </SafeAreaView>
    )
  }

  if (!session) return <Redirect href={'/auth' as Href} />

  if (packQuery.isPending && !packQuery.data) {
    return (
      <SafeAreaView style={packStyles.screen}>
        <View style={packStyles.stateShell}>
          <Skeleton width="55%" height={Spacing.xxl} />
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 5} borderRadius={Radii.card} />
        </View>
      </SafeAreaView>
    )
  }

  if (packQuery.isError) {
    return (
      <SafeAreaView style={packStyles.screen}>
        <View style={packStyles.stateShell}>
          <GlassCard glow="violet">
            <View style={packStyles.stateStack}>
              <Text style={packStyles.title}>Pack unavailable</Text>
              <Text accessibilityRole="alert" numberOfLines={2} style={packStyles.errorText}>
                {packQuery.error instanceof Error
                  ? packQuery.error.message
                  : 'Could not load your active pack.'}
              </Text>
              <SecondaryButton title="Retry" onPress={() => void packQuery.refetch()} />
            </View>
          </GlassCard>
        </View>
      </SafeAreaView>
    )
  }

  if (!pack) {
    return (
      <SafeAreaView style={packStyles.screen}>
        <View style={packStyles.stateShell}>
          <GlassCard glow="blue">
            <View style={packStyles.stateStack}>
              <Pill label="STANDBY" tone="neutral" size="sm" />
              <Text style={packStyles.title}>No active pack</Text>
              <Text numberOfLines={2} style={packStyles.bodyText}>
                Join an upcoming ride in Discover or enter a ride code on Home to see your pack live.
              </Text>
              <PrimaryButton
                title="Explore rides"
                onPress={() => router.push('/(tabs)/discover' as Href)}
              />
            </View>
          </GlassCard>
        </View>
      </SafeAreaView>
    )
  }

  const mapWidth = Math.min(width, Intro.pageMax)
  const mapHeight = height
  const polylinePoints = pack.routePolyline
    .map((pt) => {
      const p = projectToCanvas(pt, defaultCenter, mapWidth, mapHeight, zoomScale)
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
    })
    .join(' ')

  const radarSize = Math.min(mapWidth - Spacing.xxxl, Spacing.huge * 6)
  const radarCenter = radarSize / 2
  const radarMaxRadius = radarCenter - Spacing.lg

  const statusTone =
    socketState === 'connected'
      ? 'green'
      : socketState === 'reconnecting'
        ? 'violet'
        : 'red'
  const statusLabel =
    socketState === 'connected'
      ? 'LIVE'
      : socketState === 'reconnecting'
        ? 'RECONNECTING'
        : 'OFFLINE'

  return (
    <SafeAreaView edges={['top', 'right', 'left']} style={packStyles.screen}>
      {/* Full-Screen Viewport */}
      <View style={packStyles.viewport}>
        {viewMode === 'map' ? (
          <View style={packStyles.mapLayer}>
            <Svg width={mapWidth} height={mapHeight} style={StyleSheet.absoluteFill}>
              {/* Google-style dark map grid & road contours */}
              {[0.2, 0.4, 0.6, 0.8].map((f) => (
                <G key={f}>
                  <Line
                    x1={0}
                    y1={mapHeight * f}
                    x2={mapWidth}
                    y2={mapHeight * f}
                    stroke={Colors.surface}
                    strokeWidth={Intro.line}
                  />
                  <Line
                    x1={mapWidth * f}
                    y1={0}
                    x2={mapWidth * f}
                    y2={mapHeight}
                    stroke={Colors.surface}
                    strokeWidth={Intro.line}
                  />
                </G>
              ))}
              {polylinePoints ? (
                <Polyline
                  points={polylinePoints}
                  fill="none"
                  stroke={Colors.blue}
                  strokeWidth={Spacing.xs}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
            </Svg>

            {/* Red Hazard Pins */}
            {liveHazards.map((hazard, idx) => {
              const coord =
                hazard.lat != null && hazard.lng != null
                  ? { lat: hazard.lat, lng: hazard.lng }
                  : {
                      lat: defaultCenter.lat + (idx + 1) * 0.002,
                      lng: defaultCenter.lng - (idx + 1) * 0.0015,
                    }
              const pos = projectToCanvas(coord, defaultCenter, mapWidth, mapHeight, zoomScale)
              return (
                <View
                  key={hazard.id}
                  style={[
                    packStyles.hazardPin,
                    {
                      left: Math.max(Spacing.lg, Math.min(mapWidth - Spacing.xxxl, pos.x - Spacing.md)),
                      top: Math.max(Spacing.huge * 2, Math.min(mapHeight - snapHeights[0] - Spacing.xxxl, pos.y - Spacing.md)),
                    },
                  ]}
                  accessibilityLabel={`Hazard: ${hazard.type}`}
                >
                  <AlertTriangle size={Spacing.lg} color={Colors.text} />
                </View>
              )
            })}

            {/* Rider Markers */}
            {ridersList.map((rider, idx) => {
              const coord =
                rider.lat != null && rider.lng != null
                  ? { lat: rider.lat, lng: rider.lng }
                  : {
                      lat: defaultCenter.lat + (idx - 1) * 0.0018,
                      lng: defaultCenter.lng + (idx - 1) * 0.0014,
                    }
              const pos = projectToCanvas(coord, defaultCenter, mapWidth, mapHeight, zoomScale)
              const stale = isRiderStale(rider.lastSeenAt, nowMs)
              const focused = focusedRiderId === rider.id
              return (
                <Pressable
                  key={rider.id}
                  onPress={() => {
                    triggerHaptic('selection')
                    setFocusedRiderId(rider.id)
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${rider.name}, ${rider.role}`}
                  style={[
                    packStyles.mapMarkerWrap,
                    stale && packStyles.staleMarker,
                    {
                      left: Math.max(Spacing.lg, Math.min(mapWidth - Spacing.huge, pos.x - Spacing.lg)),
                      top: Math.max(Spacing.huge * 2, Math.min(mapHeight - snapHeights[0] - Spacing.huge, pos.y - Spacing.lg)),
                    },
                  ]}
                >
                  {rider.isCaptain && (
                    <View style={packStyles.crownBadge}>
                      <Crown size={Spacing.md} color={Colors.background} />
                    </View>
                  )}
                  <View
                    style={[
                      packStyles.markerCore,
                      focused && packStyles.markerFocused,
                      stale && packStyles.markerStaleBorder,
                    ]}
                  >
                    <Avatar
                      name={rider.name}
                      uri={rider.avatarUrl}
                      size="sm"
                      borderColor={stale ? Colors.textDisabled : Colors.blue}
                    />
                  </View>
                  <View
                    style={[
                      packStyles.headingBadge,
                      { transform: [{ rotate: `${rider.heading}deg` }] },
                    ]}
                  >
                    <Navigation2
                      size={Spacing.md}
                      color={stale ? Colors.textMuted : Colors.lime}
                      fill={stale ? Colors.textMuted : Colors.lime}
                    />
                  </View>
                  <Text style={packStyles.markerInitial} numberOfLines={1}>
                    {rider.name.split(' ')[0]}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        ) : (
          /* Handlebar-readable SVG Radar View */
          <View style={packStyles.radarLayer}>
            <View style={{ width: radarSize, height: radarSize, position: 'relative' }}>
              {!reduced && (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    { alignItems: 'center', justifyContent: 'center' },
                    radarSweepStyle,
                  ]}
                >
                  <Svg width={radarSize} height={radarSize}>
                    <Line
                      x1={radarCenter}
                      y1={radarCenter}
                      x2={radarCenter}
                      y2={Spacing.lg}
                      stroke={Colors.blue}
                      strokeWidth={2}
                      strokeOpacity={0.65}
                    />
                  </Svg>
                </Animated.View>
              )}
              <Svg width={radarSize} height={radarSize}>
              {[0.33, 0.66, 1].map((ring, idx) => (
                <G key={ring}>
                  <Circle
                    cx={radarCenter}
                    cy={radarCenter}
                    r={radarMaxRadius * ring}
                    fill="none"
                    stroke={Colors.border}
                    strokeWidth={Intro.line}
                    strokeDasharray={idx < 2 ? '4 4' : undefined}
                  />
                  <SvgText
                    x={radarCenter + Spacing.xs}
                    y={radarCenter - radarMaxRadius * ring + Spacing.md}
                    fill={Colors.textMuted}
                    fontSize={Spacing.sm + Spacing.xxs}
                  >
                    {idx === 0 ? '250m' : idx === 1 ? '500m' : '1km'}
                  </SvgText>
                </G>
              ))}
              <Line
                x1={radarCenter}
                y1={Spacing.lg}
                x2={radarCenter}
                y2={radarSize - Spacing.lg}
                stroke={Colors.border}
                strokeWidth={Intro.line}
              />
              <Line
                x1={Spacing.lg}
                y1={radarCenter}
                x2={radarSize - Spacing.lg}
                y2={radarCenter}
                stroke={Colors.border}
                strokeWidth={Intro.line}
              />
              {/* Center self beacon */}
              <Circle cx={radarCenter} cy={radarCenter} r={Spacing.sm} fill={Colors.lime} />
              {/* Riders by relative bearing & distance (real coordinates only) */}
              {ridersList.map((rider) => {
                if (rider.lat == null || rider.lng == null) return null
                const target = { lat: rider.lat, lng: rider.lng }
                const dist = distanceMeters(defaultCenter, target)
                const relBearing = ((bearingDegrees(defaultCenter, target) - selfHeading) * Math.PI) / 180
                const scaledR = Math.min(radarMaxRadius, (dist / 1000) * radarMaxRadius)
                const rx = radarCenter + Math.sin(relBearing) * scaledR
                const ry = radarCenter - Math.cos(relBearing) * scaledR
                const stale = isRiderStale(rider.lastSeenAt, nowMs)
                return (
                  <G key={rider.id}>
                    <Circle
                      cx={rx}
                      cy={ry}
                      r={Spacing.md}
                      fill={stale ? Colors.surface : Colors.card}
                      stroke={stale ? Colors.textDisabled : rider.isCaptain ? Colors.lime : Colors.blue}
                      strokeWidth={Spacing.xxs}
                    />
                    <SvgText
                      x={rx}
                      y={ry + Spacing.xs}
                      fill={stale ? Colors.textMuted : Colors.text}
                      fontSize={Spacing.sm + Spacing.xxs}
                      fontWeight="700"
                      textAnchor="middle"
                    >
                      {rider.name[0]?.toUpperCase() || 'R'}
                    </SvgText>
                  </G>
                )
              })}
              {/* Red hazard blips */}
              {liveHazards.map((h, idx) => {
                const target =
                  h.lat != null && h.lng != null
                    ? { lat: h.lat, lng: h.lng }
                    : { lat: defaultCenter.lat + 0.0025 * (idx + 1), lng: defaultCenter.lng }
                const dist = distanceMeters(defaultCenter, target)
                const relBearing = ((bearingDegrees(defaultCenter, target) - selfHeading) * Math.PI) / 180
                const scaledR = Math.min(radarMaxRadius, (dist / 1000) * radarMaxRadius)
                const hx = radarCenter + Math.sin(relBearing) * scaledR
                const hy = radarCenter - Math.cos(relBearing) * scaledR
                return (
                  <Circle
                    key={h.id}
                    cx={hx}
                    cy={hy}
                    r={Spacing.sm - Spacing.xxs}
                    fill={Colors.red}
                  />
                )
              })}
            </Svg>
            </View>
          </View>
        )}

        {/* Top Bar Overlay */}
        <View style={packStyles.topOverlay}>
          <GlassCard style={packStyles.topCard}>
            <View style={packStyles.topRow}>
              <View style={packStyles.topMeta}>
                <Text style={packStyles.packTitle} numberOfLines={1}>
                  {pack.title}
                </Text>
                <View style={packStyles.topChips}>
                  <Pill label={`${liveCount} live`} tone="blue" size="sm" />
                  <Pill label={statusLabel} tone={statusTone} size="sm" />
                </View>
              </View>

              <View style={packStyles.toggleGroup}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Map view"
                  onPress={() => {
                    triggerHaptic('selection')
                    setViewMode('map')
                  }}
                  style={[packStyles.toggleBtn, viewMode === 'map' && packStyles.toggleBtnActive]}
                >
                  <MapIcon
                    size={Spacing.lg}
                    color={viewMode === 'map' ? Colors.background : Colors.textSecondary}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Radar view"
                  onPress={() => {
                    triggerHaptic('selection')
                    setViewMode('radar')
                  }}
                  style={[packStyles.toggleBtn, viewMode === 'radar' && packStyles.toggleBtnActive]}
                >
                  <Compass
                    size={Spacing.lg}
                    color={viewMode === 'radar' ? Colors.background : Colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>
          </GlassCard>

          {/* Status & Error Banners */}
          {permissionDenied && (
            <View style={packStyles.bannerWarn}>
              <Text style={packStyles.bannerText} numberOfLines={1}>
                Location permission denied
              </Text>
              <Pressable onPress={() => void startLocationWatch()}>
                <Text style={packStyles.bannerAction}>Allow</Text>
              </Pressable>
            </View>
          )}
          {gpsOff && !permissionDenied && (
            <View style={packStyles.bannerWarn}>
              <Text style={packStyles.bannerText} numberOfLines={1}>
                GPS is off · Turn on location services
              </Text>
            </View>
          )}
          {socketState !== 'connected' && (
            <View style={packStyles.bannerWarn}>
              <Text style={packStyles.bannerText} numberOfLines={1}>
                Socket disconnected · Auto-reconnecting
              </Text>
              <Pressable onPress={connectSocket}>
                <Text style={packStyles.bannerAction}>Retry</Text>
              </Pressable>
            </View>
          )}
          {!!bannerAlert && (
            <View style={packStyles.bannerAlert}>
              <Text style={packStyles.bannerText} numberOfLines={1}>
                {bannerAlert}
              </Text>
              <Pressable onPress={() => setBannerAlert('')}>
                <X size={Spacing.lg} color={Colors.text} />
              </Pressable>
            </View>
          )}
        </View>

        {/* Floating Action Buttons (large touch targets, always above sheet) */}
        <Animated.View
          pointerEvents={snapIndex === 2 ? 'none' : 'box-none'}
          style={[packStyles.fabColumn, fabAnimatedStyle]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Recenter map"
            onPress={() => {
              triggerHaptic('selection')
              setFocusedRiderId(null)
              setZoomScale(1)
            }}
            style={packStyles.fabNeutral}
          >
            <LocateFixed size={Spacing.xl} color={Colors.text} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ping hazard"
            onPress={() => {
              triggerHaptic('light')
              setHazardSheetOpen(true)
            }}
            style={packStyles.fabCoral}
          >
            <AlertTriangle size={Spacing.xl} color={Colors.background} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hold 1 second to send SOS"
            onPressIn={startSosHold}
            onPressOut={cancelSosHold}
            style={packStyles.fabSos}
          >
            {sosCountdown != null ? (
              <Text style={packStyles.sosCountdown}>{sosCountdown}</Text>
            ) : (
              <Siren size={Spacing.xl} color={Colors.text} />
            )}
          </Pressable>
        </Animated.View>

        {/* 3-Snap-Point Bottom Sheet */}
        <Animated.View style={[packStyles.bottomSheet, sheetAnimatedStyle]}>
          <GestureDetector gesture={sheetDrag}>
            <Pressable
              style={packStyles.sheetHandleArea}
              onPress={() => snapTo((snapIndex + 1) % 3)}
              accessibilityRole="button"
              accessibilityLabel="Resize pack sheet"
            >
              <View style={packStyles.sheetHandle} />
              <View style={packStyles.sheetHeaderRow}>
                <Text style={packStyles.sheetTitle}>Pack riders ({ridersList.length})</Text>
                {batteryPct != null && (
                  <Text style={packStyles.captionText}>
                    {batteryPct <= 20 ? `Battery saver ${batteryPct}%` : `Battery ${batteryPct}%`}
                  </Text>
                )}
              </View>
            </Pressable>
          </GestureDetector>

          <ScrollView
            contentContainerStyle={packStyles.sheetScroll}
            showsVerticalScrollIndicator={false}
          >
            {/* Road Captain Controls */}
            {pack.isCaptain && (
              <View style={packStyles.captainRow}>
                <Pressable
                  accessibilityRole="button"
                  style={packStyles.captainChip}
                  onPress={() => sendCaptainCommand('regroup', 'Regroup call')}
                >
                  <Users size={Spacing.lg} color={Colors.lime} />
                  <Text style={packStyles.captainText} numberOfLines={1}>
                    Regroup call
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={packStyles.captainChip}
                  onPress={() => sendCaptainCommand('slow_down', 'Slow down')}
                >
                  <Gauge size={Spacing.lg} color={Colors.violet} />
                  <Text style={packStyles.captainText} numberOfLines={1}>
                    Slow down
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={packStyles.captainChip}
                  onPress={() => sendCaptainCommand('rest_stop', 'Rest stop')}
                >
                  <PauseCircle size={Spacing.lg} color={Colors.blue} />
                  <Text style={packStyles.captainText} numberOfLines={1}>
                    Rest stop
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Rider List */}
            {ridersList.map((rider) => {
              const stale = isRiderStale(rider.lastSeenAt, nowMs)
              const dist =
                rider.lat != null && rider.lng != null
                  ? distanceMeters(defaultCenter, { lat: rider.lat, lng: rider.lng })
                  : null
              const focused = focusedRiderId === rider.id
              return (
                <Pressable
                  key={rider.id}
                  onPress={() => {
                    triggerHaptic('selection')
                    setFocusedRiderId(rider.id)
                  }}
                  accessibilityRole="button"
                  style={[
                    packStyles.riderRow,
                    focused && packStyles.riderRowFocused,
                    stale && packStyles.staleMarker,
                  ]}
                >
                  <Avatar name={rider.name} uri={rider.avatarUrl} size="md" isLive={!stale} />
                  <View style={packStyles.riderInfo}>
                    <View style={packStyles.riderNameRow}>
                      <Text style={packStyles.riderName} numberOfLines={1}>
                        {rider.name}
                      </Text>
                      {rider.isCaptain && <Crown size={Spacing.md} color={Colors.lime} />}
                    </View>
                    <Text style={packStyles.captionText} numberOfLines={1}>
                      {rider.speedKmh} km/h ·{' '}
                      {rider.battery != null ? `${rider.battery}% · ` : ''}
                      {formatLastSeen(rider.lastSeenAt, nowMs)}
                    </Text>
                  </View>
                  {dist != null ? (
                    <DistanceBadge distanceMeters={dist} />
                  ) : (
                    <View style={packStyles.distanceBadge}>
                      <Text style={packStyles.distanceText}>--</Text>
                    </View>
                  )}
                </Pressable>
              )
            })}
          </ScrollView>
        </Animated.View>
      </View>

      {/* Hazard Ping 4-Type Sheet */}
      <BottomSheet visible={hazardSheetOpen} onClose={() => setHazardSheetOpen(false)}>
        <View style={packStyles.hazardSheetStack}>
          <Text style={packStyles.title}>Ping road hazard</Text>
          <Text numberOfLines={2} style={packStyles.bodyText}>
            Broadcasts an alert pin to everyone in your pack.
          </Text>
          <View style={packStyles.hazardGrid}>
            {HAZARD_OPTIONS.map((opt) => (
              <Pressable
                key={opt.type}
                disabled={hazardBusy}
                onPress={() => void handleHazardSelect(opt.type)}
                style={packStyles.hazardOption}
                accessibilityRole="button"
              >
                {opt.type === 'fuel' ? (
                  <Fuel size={Spacing.xl} color={Colors.violet} />
                ) : (
                  <AlertTriangle size={Spacing.xl} color={Colors.red} />
                )}
                <Text style={packStyles.riderName}>{opt.label}</Text>
                <Text numberOfLines={1} style={packStyles.captionText}>
                  {opt.hint}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </BottomSheet>
    </SafeAreaView>
  )
}

const packStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  stateShell: {
    flex: 1,
    width: '100%',
    maxWidth: Intro.pageMax,
    alignSelf: 'center',
    padding: Spacing.lg,
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  stateStack: {
    gap: Spacing.md,
  },
  title: {
    ...Typography.title,
    color: Colors.text,
  },
  bodyText: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  captionText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  errorText: {
    ...Typography.bodySmall,
    color: Colors.violet,
  },
  viewport: {
    flex: 1,
    width: '100%',
    maxWidth: Intro.pageMax,
    alignSelf: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  mapLayer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  radarLayer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  topOverlay: {
    position: 'absolute',
    top: Spacing.md,
    left: Spacing.md,
    right: Spacing.md,
    gap: Spacing.xs,
  },
  topCard: {
    padding: Spacing.none,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  topMeta: {
    flex: 1,
    gap: Spacing.xs,
  },
  packTitle: {
    ...Typography.headline,
    color: Colors.text,
  },
  topChips: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  toggleGroup: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: Radii.sm,
    padding: Spacing.xxs,
    borderWidth: Intro.line,
    borderColor: Colors.border,
  },
  toggleBtn: {
    minWidth: TouchTargets.minTouch,
    minHeight: TouchTargets.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.badge,
  },
  toggleBtnActive: {
    backgroundColor: Colors.lime,
  },
  bannerWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.violetSoft,
    borderWidth: Intro.line,
    borderColor: Colors.violetBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  bannerAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.redSoft,
    borderWidth: Intro.line,
    borderColor: Colors.redBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  bannerText: {
    ...Typography.bodySmall,
    color: Colors.text,
    flex: 1,
  },
  bannerAction: {
    ...Typography.caption,
    color: Colors.lime,
    paddingLeft: Spacing.sm,
  },
  hazardPin: {
    position: 'absolute',
    width: TouchTargets.minTouch - Spacing.md,
    height: TouchTargets.minTouch - Spacing.md,
    borderRadius: Radii.full,
    backgroundColor: Colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: Intro.line,
    borderColor: Colors.text,
  },
  mapMarkerWrap: {
    position: 'absolute',
    alignItems: 'center',
  },
  staleMarker: {
    opacity: 0.45,
  },
  crownBadge: {
    position: 'absolute',
    top: -Spacing.sm,
    right: -Spacing.xs,
    zIndex: 2,
    width: Spacing.lg,
    height: Spacing.lg,
    borderRadius: Radii.full,
    backgroundColor: Colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerCore: {
    borderRadius: Radii.full,
    padding: Spacing.xxs,
  },
  markerFocused: {
    backgroundColor: Colors.lime,
  },
  markerStaleBorder: {
    backgroundColor: Colors.surface,
  },
  headingBadge: {
    marginTop: Spacing.xxs,
  },
  markerInitial: {
    ...Typography.caption,
    color: Colors.text,
  },
  fabColumn: {
    position: 'absolute',
    right: Spacing.md,
    gap: Spacing.sm,
    zIndex: 10,
  },
  fabNeutral: {
    width: TouchTargets.primaryButtonHeight,
    height: TouchTargets.primaryButtonHeight,
    borderRadius: Radii.full,
    backgroundColor: Colors.card,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabCoral: {
    width: TouchTargets.primaryButtonHeight,
    height: TouchTargets.primaryButtonHeight,
    borderRadius: Radii.full,
    backgroundColor: Colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabSos: {
    width: TouchTargets.primaryButtonHeight,
    height: TouchTargets.primaryButtonHeight,
    borderRadius: Radii.full,
    backgroundColor: Colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosCountdown: {
    ...Typography.title,
    color: Colors.text,
  },
  bottomSheet: {
    position: 'absolute',
    left: Spacing.none,
    right: Spacing.none,
    bottom: Spacing.none,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.cardLarge,
    borderTopRightRadius: Radii.cardLarge,
    borderTopWidth: Intro.line,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  sheetHandleArea: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  sheetHandle: {
    width: Spacing.xxxl,
    height: Spacing.xs,
    borderRadius: Radii.pill,
    backgroundColor: Colors.borderLight,
    alignSelf: 'center',
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    ...Typography.headline,
    color: Colors.text,
  },
  sheetScroll: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.sm,
  },
  captainRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  captainChip: {
    flex: 1,
    minHeight: TouchTargets.minTouch,
    backgroundColor: Colors.card,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xs,
  },
  captainText: {
    ...Typography.caption,
    color: Colors.text,
  },
  riderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.card,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  riderRowFocused: {
    borderColor: Colors.lime,
  },
  riderInfo: {
    flex: 1,
    gap: Spacing.xxs,
  },
  riderNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  riderName: {
    ...Typography.headline,
    color: Colors.text,
  },
  distanceBadge: {
    backgroundColor: Colors.blueSoft,
    borderWidth: Intro.line,
    borderColor: Colors.blueBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  distanceText: {
    ...Typography.telemetryMono,
    color: Colors.lime,
  },
  hazardSheetStack: {
    gap: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  hazardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  hazardOption: {
    width: '48%',
    minHeight: TouchTargets.primaryButtonHeight + Spacing.lg,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
})
function DemoScreen() {
  const { width } = useWindowDimensions()
  const params = useLocalSearchParams<{ rider?: string }>()
  const pushToast = useAppStore((state) => state.pushToast)

  const [hasLocationPermission, setHasLocationPermission] = useState(true)
  const [selectedRider, setSelectedRider] = useState<PackRider | null>(
    params.rider === 'true' || params.rider === '1' ? MOCK_RIDERS[0] : null
  )
  const [hazardSent, setHazardSent] = useState(false)

  const handleGrantPermission = () => {
    triggerHaptic('success')
    setHasLocationPermission(true)
    pushToast('GPS Telemetry Connected', 'Live pack radar active', 'success')
  }

  const handleCallRider = (rider: PackRider) => {
    triggerHaptic('selection')
    pushToast('Calling Rider', `Connecting helmet intercom to ${rider.name}...`, 'default')
  }

  const handleHazardPing = (rider: PackRider) => {
    triggerHaptic('warning')
    setHazardSent(true)
    pushToast('Hazard Broadcasted', 'Gravel on Apex sent to pack radar', 'danger')
    setTimeout(() => setHazardSent(false), 3000)
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Header Bar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>PACK RADAR</Text>
          <Pill label="MOCK TELEMETRY" tone="neutral" size="sm" />
        </View>

        <Pill
          label="4 IN FORMATION"
          tone="blue"
          size="sm"
          icon={<Radio size={10} color={Colors.blue} />}
        />
      </View>

      {/* Main Map / Radar Viewport */}
      <View style={styles.mapCanvas}>
        {/* Dark Topographic Vector Route Line */}
        <Svg style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="radarRouteGrad" x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor={Colors.blue} stopOpacity="0.8" />
              <Stop offset="0.5" stopColor={Colors.violet} stopOpacity="0.8" />
              <Stop offset="1" stopColor={Colors.blue} stopOpacity="1" />
            </LinearGradient>
          </Defs>

          {/* Grid lines */}
          <Path
            d="M 20 80 Q 180 60 360 80"
            stroke="rgba(255, 255, 255, 0.05)"
            strokeWidth="1"
            fill="none"
          />
          <Path
            d="M 20 180 Q 180 160 360 180"
            stroke="rgba(255, 255, 255, 0.05)"
            strokeWidth="1"
            fill="none"
          />
          <Path
            d="M 20 280 Q 180 260 360 280"
            stroke="rgba(255, 255, 255, 0.05)"
            strokeWidth="1"
            fill="none"
          />
          <Path
            d="M 20 380 Q 180 360 360 380"
            stroke="rgba(255, 255, 255, 0.05)"
            strokeWidth="1"
            fill="none"
          />

          {/* Route Road (Wide Asphalt) */}
          <Path
            d="M 60 440 Q 140 290 240 120"
            stroke="#111827"
            strokeWidth="32"
            strokeLinecap="round"
            fill="none"
          />

          {/* Center Glowing Route Line */}
          <Path
            d="M 60 440 Q 140 290 240 120"
            stroke="url(#radarRouteGrad)"
            strokeWidth="4"
            strokeDasharray="6 4"
            fill="none"
          />
        </Svg>

        {/* Location Permission Flow Prompt (if disabled) */}
        {!hasLocationPermission && (
          <View style={styles.permissionPrompt}>
            <ShieldAlert size={28} color={Colors.blue} />
            <Text style={styles.permissionTitle}>Enable Pack GPS</Text>
            <Text style={styles.permissionSubtitle}>
              Broadcast telemetry and view live rider formation
            </Text>
            <PrimaryButton
              title="Connect GPS"
              onPress={handleGrantPermission}
              style={styles.permissionButton}
            />
          </View>
        )}

        {/* Pulsing Interactive Rider Dots */}
        {hasLocationPermission &&
          MOCK_RIDERS.map((rider) => (
            <Pressable
              key={rider.id}
              style={[
                styles.riderMarker,
                { left: rider.coords.x, top: rider.coords.y },
              ]}
              onPress={() => {
                triggerHaptic('selection')
                setSelectedRider(rider)
              }}
              accessibilityRole="button"
              accessibilityLabel={`Rider: ${rider.name}, ${rider.role}`}
            >
              {/* Outer Pulsing Halo */}
              <View
                style={[
                  styles.riderHalo,
                  { borderColor: rider.color, shadowColor: rider.color },
                ]}
              />

              {/* Rider Dot Core */}
              <View style={[styles.riderDot, { backgroundColor: rider.color }]}>
                <Text style={styles.riderInitials}>
                  {rider.name[0]}
                </Text>
              </View>

              {/* Mini Role Tag */}
              <View style={styles.riderMarkerTag}>
                <Text style={styles.riderMarkerTagText}>
                  {rider.role.replace('Road ', '')}
                </Text>
              </View>
            </Pressable>
          ))}

        {/* Floating Telemetry HUD Overlay (Top & Bottom) */}
        <View style={styles.hudOverlay}>
          <GlassCard style={styles.hudCard}>
            <View style={styles.hudStat}>
              <Gauge size={13} color={Colors.blue} />
              <View style={styles.hudStatValues}>
                <AnimatedNumber value={84} style={styles.hudValue} />
                <Text style={styles.hudUnit}>km/h</Text>
              </View>
            </View>

            <View style={styles.hudDivider} />

            <View style={styles.hudStat}>
              <Navigation size={13} color={Colors.violet} />
              <View>
                <Text style={styles.hudSubLabel}>SPREAD</Text>
                <Text style={styles.hudValueText}>1.4 km</Text>
              </View>
            </View>

            <View style={styles.hudDivider} />

            <View style={styles.hudStat}>
              <Compass size={13} color={Colors.green} />
              <View>
                <Text style={styles.hudSubLabel}>STYLE</Text>
                <Text style={styles.hudValueText}>STAGGERED</Text>
              </View>
            </View>
          </GlassCard>
        </View>
      </View>

      {/* Rider Detail BottomSheet */}
      <BottomSheet
        visible={Boolean(selectedRider)}
        onClose={() => setSelectedRider(null)}
        maxHeight={480}
      >
        {selectedRider && (
          <View style={styles.sheetContent}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetRiderHeader}>
                <Avatar
                  name={selectedRider.name}
                  size={46}
                />
                <View style={styles.sheetRiderNameCol}>
                  <Text style={styles.sheetRiderName}>
                    {selectedRider.name}
                  </Text>
                  <Pill label={selectedRider.role} tone="blue" size="sm" />
                </View>
              </View>

              <Pressable
                onPress={() => setSelectedRider(null)}
                style={styles.sheetCloseButton}
              >
                <X size={18} color={Colors.textSecondary} />
              </Pressable>
            </View>

            {/* Rider Telemetry Card */}
            <View style={styles.telemetryCard}>
              <View style={styles.telemetryRow}>
                <Text style={styles.telemetryLabel}>PRIMARY BIKE</Text>
                <Text style={styles.telemetryVal}>{selectedRider.bike}</Text>
              </View>
              <View style={styles.telemetryRow}>
                <Text style={styles.telemetryLabel}>GAP TO LEAD</Text>
                <Text style={styles.telemetryVal}>
                  +{selectedRider.distanceFromLeadM}m
                </Text>
              </View>
              <View style={styles.telemetryRow}>
                <Text style={styles.telemetryLabel}>DEVICE BATTERY</Text>
                <View style={styles.batteryRow}>
                  <BatteryCharging size={13} color={Colors.green} />
                  <Text style={styles.telemetryVal}>{selectedRider.battery}%</Text>
                </View>
              </View>
            </View>

            {/* Action Buttons: Call & Hazard Ping */}
            <View style={styles.sheetActionRow}>
              <SecondaryButton
                title="Call Rider"
                icon={<Phone size={16} color={Colors.blue} />}
                onPress={() => handleCallRider(selectedRider)}
                style={styles.sheetActionButton}
              />

              <SecondaryButton
                title={hazardSent ? 'Ping Broadcasted' : 'Hazard Ping'}
                icon={
                  hazardSent ? (
                    <Check size={16} color={Colors.green} />
                  ) : (
                    <AlertTriangle size={16} color={Colors.red} />
                  )
                }
                variant="danger"
                onPress={() => handleHazardPing(selectedRider)}
                style={styles.sheetActionButton}
              />
            </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    zIndex: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headerTitle: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 16,
    color: Colors.text,
    letterSpacing: -0.4,
  },
  mapCanvas: {
    flex: 1,
    backgroundColor: '#04070D',
    position: 'relative',
    overflow: 'hidden',
  },
  permissionPrompt: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    zIndex: 30,
  },
  permissionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: Colors.text,
    marginTop: Spacing.md,
  },
  permissionSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: Spacing.lg,
    maxWidth: 280,
  },
  permissionButton: {
    width: 200,
  },
  riderMarker: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    width: 60,
    height: 60,
    transform: [{ translateX: -30 }, { translateY: -30 }],
  },
  riderHalo: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    opacity: 0.7,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },
  riderDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#000000',
  },
  riderInitials: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 9,
    color: '#000000',
  },
  riderMarkerTag: {
    backgroundColor: 'rgba(10, 14, 24, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: Radii.pill,
    marginTop: 3,
  },
  riderMarkerTagText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 8,
    color: Colors.text,
  },
  hudOverlay: {
    position: 'absolute',
    top: Spacing.md,
    left: Spacing.lg,
    right: Spacing.lg,
    zIndex: 25,
  },
  hudCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  hudStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hudStatValues: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  hudValue: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 18,
    color: Colors.text,
  },
  hudUnit: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 10,
    color: Colors.textSecondary,
  },
  hudDivider: {
    width: 1,
    height: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  hudSubLabel: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 8,
    color: Colors.textMuted,
  },
  hudValueText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 11,
    color: Colors.text,
  },
  sheetContent: {
    paddingBottom: Spacing.lg,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  sheetRiderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  sheetRiderNameCol: {
    gap: 4,
  },
  sheetRiderName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: Colors.text,
  },
  sheetCloseButton: {
    padding: Spacing.xs,
  },
  telemetryCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  telemetryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  telemetryLabel: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 10,
    color: Colors.textMuted,
  },
  telemetryVal: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 12,
    color: Colors.text,
  },
  batteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sheetActionRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  sheetActionButton: {
    flex: 1,
  },
})
