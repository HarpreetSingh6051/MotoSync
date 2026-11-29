import React, { useEffect, useState } from 'react'
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { BlurView } from 'expo-blur'
import { useRouter, type Href } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { Compass, Home, Radar, Receipt, User } from 'lucide-react-native'
import {
  ColorOverlays,
  Colors,
  Motion,
  Radii,
  Shadows,
  Spacing,
  TouchTargets,
  TypeScale,
} from '@/theme/tokens'
import { triggerHaptic } from '@/lib/haptics'
import { useReducedMotion } from '@/lib/motion'

export interface FloatingTabBarProps {
  state: {
    index: number
    routes: { key: string; name: string }[]
  }
  navigation?: {
    emit: (event: { type: string; target?: string; canPreventDefault?: boolean }) => {
      defaultPrevented?: boolean
    }
    navigate: (name: never) => void
  }
  navigateToTab?: (routeKey: string) => void
  emitter?: {
    emit: (options: {
      type: 'tabPress'
      target: string
      canPreventDefault: true
    }) => { defaultPrevented?: boolean }
  }
  isRideLive?: boolean
  liveRiderCount?: number
  homeHasAlert?: boolean
  expensesHasAlert?: boolean
  enableBlur?: boolean
}

interface TabConfig {
  key: string
  label: string
  routeMatches: string[]
  isHero?: boolean
  renderIcon: (color: string, size: number) => React.ReactNode
}

const TAB_CONFIGS: TabConfig[] = [
  {
    key: 'home',
    label: 'Home',
    routeMatches: ['home', 'index'],
    renderIcon: (color, size) => <Home size={size} color={color} strokeWidth={2} />,
  },
  {
    key: 'rides',
    label: 'Rides',
    routeMatches: ['rides', 'discover'],
    renderIcon: (color, size) => <Compass size={size} color={color} strokeWidth={2} />,
  },
  {
    key: 'pack',
    label: 'My Pack',
    routeMatches: ['pack'],
    isHero: true,
    renderIcon: (color, size) => <Radar size={size} color={color} strokeWidth={2} />,
  },
  {
    key: 'splits',
    label: 'Expenses',
    routeMatches: ['splits', 'expenses'],
    renderIcon: (color, size) => <Receipt size={size} color={color} strokeWidth={2} />,
  },
  {
    key: 'profile',
    label: 'Profile',
    routeMatches: ['profile'],
    renderIcon: (color, size) => <User size={size} color={color} strokeWidth={2} />,
  },
]

function TabPillItem({
  config,
  active,
  hasAlert,
  reduced,
  onPress,
}: {
  config: TabConfig
  active: boolean
  hasAlert?: boolean
  reduced: boolean
  onPress: () => void
}) {
  const expand = useSharedValue(active ? 1 : 0)

  useEffect(() => {
    expand.value = reduced
      ? active
        ? 1
        : 0
      : withSpring(active ? 1 : 0, Motion.tabPillSpring)
  }, [active, reduced, expand])

  const pillStyle = useAnimatedStyle(() => ({
    backgroundColor: active ? ColorOverlays.limeSoft : 'transparent',
    paddingHorizontal: Spacing.sm + expand.value * Spacing.xs,
  }))

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={config.label}
      onPress={onPress}
      hitSlop={Spacing.xs}
      style={styles.tabHitArea}
    >
      <Animated.View style={[styles.tabPill, pillStyle]}>
        <View style={styles.iconWrap}>
          {config.renderIcon(active ? Colors.lime : Colors.textSecondary, 22)}
          {hasAlert && !active && <View style={styles.alertDot} />}
        </View>
        {active && (
          <Text style={styles.activeLabel} numberOfLines={1}>
            {config.label}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  )
}

export const FloatingTabBar: React.FC<FloatingTabBarProps> = ({
  state,
  navigation,
  navigateToTab,
  emitter,
  isRideLive = false,
  liveRiderCount = 0,
  homeHasAlert = false,
  expensesHasAlert = false,
  enableBlur = true,
}) => {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const reduced = useReducedMotion()
  const [keyboardOpen, setKeyboardOpen] = useState(false)

  const pulseScale = useSharedValue(1)
  const pulseOpacity = useSharedValue(0.6)

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const s1 = Keyboard.addListener(showEvent, () => setKeyboardOpen(true))
    const s2 = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false))
    return () => {
      s1.remove()
      s2.remove()
    }
  }, [])

  useEffect(() => {
    if (!isRideLive || reduced) {
      pulseScale.value = 1
      pulseOpacity.value = isRideLive ? 0.75 : 0
      return
    }
    pulseScale.value = withRepeat(
      withTiming(1.26, {
        duration: Motion.durations.pulseMs,
        easing: Easing.out(Easing.ease),
      }),
      -1,
      false,
    )
    pulseOpacity.value = withRepeat(
      withTiming(0, {
        duration: Motion.durations.pulseMs,
        easing: Easing.out(Easing.ease),
      }),
      -1,
      false,
    )
  }, [isRideLive, reduced, pulseScale, pulseOpacity])

  const pulseRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }))

  if (keyboardOpen) return null

  const activeRouteName = state.routes[state.index]?.name?.toLowerCase() ?? 'home'
  const bottomOffset = Math.max(insets.bottom, Spacing.sm)

  const resolveRoute = (config: TabConfig) =>
    state.routes.find((r) => config.routeMatches.includes(r.name.toLowerCase()))

  const handlePress = (config: TabConfig) => {
    triggerHaptic('selection')
    const route = resolveRoute(config)
    if (route) {
      if (emitter && navigateToTab) {
        const event = emitter.emit({
          type: 'tabPress',
          target: route.key,
          canPreventDefault: true,
        })
        if (!event.defaultPrevented) {
          navigateToTab(route.key)
        }
        return
      }
      if (navigation) {
        const event = navigation.emit({
          type: 'tabPress',
          target: route.key,
          canPreventDefault: true,
        })
        if (!event.defaultPrevented) {
          navigation.navigate(route.name as never)
        }
        return
      }
    }
    if (config.key === 'profile') {
      router.push('/profile' as Href)
      return
    }
    navigation?.navigate(config.key as never)
  }

  const useBlurSurface = enableBlur && Platform.OS !== 'web'

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: bottomOffset }]}
    >
      <View style={styles.barShadow}>
        <View style={styles.barContainer}>
          {useBlurSurface ? (
            <BlurView
              intensity={42}
              tint="dark"
              experimentalBlurMethod="dimezisBlurView"
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View style={styles.barTint} />

          <View style={styles.row}>
            {TAB_CONFIGS.map((config) => {
              const active = config.routeMatches.includes(activeRouteName)
              if (config.isHero) {
                return (
                  <View key={config.key} style={styles.heroSlot}>
                    <Pressable
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`My Pack${liveRiderCount > 0 ? `, ${liveRiderCount} riders live` : ''}`}
                      onPress={() => handlePress(config)}
                      style={[
                        styles.heroButton,
                        active && styles.heroButtonActive,
                      ]}
                    >
                      {(isRideLive || active) && (
                        <Animated.View
                          pointerEvents="none"
                          style={[styles.pulseRing, pulseRingStyle]}
                        />
                      )}
                      {config.renderIcon(
                        active ? Colors.background : Colors.blue,
                        24,
                      )}
                      {liveRiderCount > 0 && (
                        <View style={styles.countBadge}>
                          <Text style={styles.countBadgeText}>
                            {liveRiderCount > 99 ? '99+' : liveRiderCount}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  </View>
                )
              }

              const hasAlert =
                (config.key === 'home' && homeHasAlert) ||
                (config.key === 'splits' && expensesHasAlert)

              return (
                <TabPillItem
                  key={config.key}
                  config={config}
                  active={active}
                  hasAlert={hasAlert}
                  reduced={reduced}
                  onPress={() => handlePress(config)}
                />
              )
            })}
          </View>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    alignItems: 'center',
    zIndex: 50,
  },
  barShadow: {
    width: '100%',
    maxWidth: 460,
    borderRadius: Radii.pill,
    ...Shadows.floatingBar,
  },
  barContainer: {
    height: TouchTargets.tabBarHeight,
    borderRadius: Radii.pill,
    overflow: 'visible',
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
  },
  barTint: {
    ...StyleSheet.absoluteFill,
    borderRadius: Radii.pill,
    backgroundColor: ColorOverlays.surfaceGlass,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
  },
  tabHitArea: {
    minWidth: TouchTargets.minTouch,
    minHeight: TouchTargets.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    height: 40,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
  },
  iconWrap: {
    position: 'relative',
  },
  alertDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 8,
    height: 8,
    borderRadius: Radii.full,
    backgroundColor: Colors.violet,
    borderWidth: 1,
    borderColor: Colors.surface,
  },
  activeLabel: {
    ...TypeScale.caption,
    color: Colors.lime,
  },
  heroSlot: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroButton: {
    width: 58,
    height: 58,
    borderRadius: Radii.full,
    backgroundColor: Colors.card,
    borderWidth: 2,
    borderColor: Colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    ...Shadows.blueGlow,
  },
  heroButtonActive: {
    backgroundColor: Colors.lime,
    borderColor: Colors.lime,
    ...Shadows.limeGlow,
  },
  pulseRing: {
    position: 'absolute',
    width: 66,
    height: 66,
    borderRadius: Radii.full,
    borderWidth: 2,
    borderColor: Colors.blue,
  },
  countBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: Radii.full,
    paddingHorizontal: 5,
    backgroundColor: Colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  countBadgeText: {
    ...TypeScale.caption,
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 10,
    lineHeight: 12,
    color: Colors.background,
  },
})
