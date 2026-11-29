/**
 * MotoSync Design System Tokens
 * Strict semantic design system — no hardcoded colors or pixel widths outside tokens.
 */

export const Colors = {
  // Base Backgrounds & Surfaces
  lime: '#d6f66f',
  background: '#101e25',
  surface: '#14262e',         // Deep Surface
  card: '#172c34',            // Elevated Card
  cardHover: '#243b43',

  // Core Brand Accents
  blue: '#7de0e2',            // Electric Blue
  blueGlow: 'rgba(125, 224, 226, 0.35)',
  blueSoft: 'rgba(125, 224, 226, 0.12)',
  blueBorder: 'rgba(125, 224, 226, 0.35)',

  violet: '#ff8a68',          // Neon Violet
  violetGlow: 'rgba(255, 138, 104, 0.35)',
  violetSoft: 'rgba(255, 138, 104, 0.12)',
  violetBorder: 'rgba(255, 138, 104, 0.35)',

  // Alerts only (strictly for hazards / emergencies)
  red: '#EF4444',             // Alert Red
  redGlow: 'rgba(239, 68, 68, 0.40)',
  redSoft: 'rgba(239, 68, 68, 0.15)',
  redBorder: 'rgba(239, 68, 68, 0.40)',

  // Status & Success
  green: '#10B981',           // Success Emerald
  greenGlow: 'rgba(16, 185, 129, 0.30)',
  greenSoft: 'rgba(16, 185, 129, 0.12)',
  greenBorder: 'rgba(16, 185, 129, 0.35)',

  // Typography Palette
  text: '#f7f8ef',            // High-contrast pure white
  textSecondary: '#acbbc0',   // Medium subtext
  textMuted: '#9aafb6',       // Muted helper text
  textDisabled: 'rgba(255, 255, 255, 0.22)',

  // Borders & Glass
  border: '#33464e',
  borderLight: 'rgba(255, 255, 255, 0.14)',
  glassCard: 'rgba(23, 44, 52, 0.85)',
  overlayDark: 'rgba(0, 0, 0, 0.80)',
} as const

export const ColorOverlays = {
  limeSoft: 'rgba(214, 246, 111, 0.14)',
  limeBorder: 'rgba(214, 246, 111, 0.35)',
  limeGlow: 'rgba(214, 246, 111, 0.28)',
  surfaceGlass: 'rgba(20, 38, 46, 0.84)',
  cardGlass: 'rgba(23, 44, 52, 0.90)',
  innerHighlight: 'rgba(255, 255, 255, 0.08)',
  coralSoft: Colors.violetSoft,
  coralBorder: Colors.violetBorder,
} as const

export const Gradients = {
  heroCard: [Colors.cardHover, Colors.card, Colors.surface] as const,
  livePack: [Colors.blueSoft, Colors.card] as const,
  limeAction: [Colors.lime, Colors.lime] as const,
  sosEmergency: [Colors.red, Colors.red] as const,
  glassSheen: [Colors.borderLight, 'rgba(255, 255, 255, 0.02)'] as const,
} as const

export const Spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const

export const Radii = {
  badge: 8,
  sm: 12,
  md: 16,
  button: 18,
  card: 24,
  cardLarge: 28,
  sheet: 28,
  pill: 999,
  full: 9999,
} as const

export const Typography = {
  hero: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800' as const,
    color: Colors.text,
  },
  titleLarge: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  headline: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
    color: Colors.textSecondary,
  },
  bodySmall: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400' as const,
    color: Colors.textMuted,
  },
  caption: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500' as const,
    color: Colors.textMuted,
  },
  telemetryMonoLarge: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700' as const,
    color: Colors.text,
  },
  telemetryMono: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700' as const,
    color: Colors.blue,
  },
  telemetryMonoSmall: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600' as const,
    color: Colors.blue,
  },
} as const

export const TypeScale = {
  display: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.6,
    color: Colors.text,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: Colors.text,
  },
  headline: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 17,
    lineHeight: 23,
    color: Colors.text,
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
  },
  caption: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textMuted,
  },
  label: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.8,
    color: Colors.textMuted,
  },
  metricTabular: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontVariant: ['tabular-nums'] as const,
    color: Colors.text,
  },
} as const

export const TouchTargets = {
  minTouch: 48,               // 48px+ accessibility minimum
  primaryButtonHeight: 56,    // Exactly 56px per spec
  secondaryButtonHeight: 48,
  iconButtonSize: 48,
  tabBarHeight: 68,
} as const

export const Shadows = {
  none: {},
  blueGlow: {
    shadowColor: Colors.blue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.38,
    shadowRadius: 18,
    elevation: 8,
  },
  violetGlow: {
    shadowColor: Colors.violet,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.38,
    shadowRadius: 18,
    elevation: 8,
  },
  redGlow: {
    shadowColor: Colors.red,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.40,
    shadowRadius: 16,
    elevation: 8,
  },
  greenGlow: {
    shadowColor: Colors.green,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 6,
  },
  limeGlow: {
    shadowColor: Colors.lime,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 8,
  },
  floatingBar: {
    shadowColor: Colors.background,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.65,
    shadowRadius: 24,
    elevation: 16,
  },
  cardAmbient: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 10,
  },
} as const

export const Motion = {
  spring: {
    damping: 16,
    stiffness: 180,
    mass: 0.8,
  },
  springBouncy: {
    damping: 12,
    stiffness: 160,
    mass: 0.9,
  },
  springGentle: {
    damping: 24,
    stiffness: 140,
    mass: 1,
  },
  pressScale: 0.97,
  tabPillSpring: {
    damping: 18,
    stiffness: 220,
    mass: 0.75,
  },
  durations: {
    fast: 150,
    normal: 250,
    slow: 400,
    splashDuration: 2500,
    staggerMs: 45,
    pulseMs: 1800,
    shimmerMs: 1200,
    radarSweepMs: 3200,
  },
} as const

export const Intro = {
  logo: 88, glow: 144, illustrationMax: 360, illustrationMin: 116,
  pageMax: 480, line: 1, dot: 8, activeDot: 24, revealMs: 480,
  splashMs: 720, swipeDistance: 36, glowColor: 'rgba(214,246,111,0.06)',
} as const
