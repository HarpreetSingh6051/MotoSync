# MotoSync UI Redesign — Design Audit

**Date:** 2026-11-29  
**Branch:** `ui-redesign`  
**Scope:** Design-only overhaul across `kixup-rider-app` (no backend, hook, socket, auth, or route changes).

---

## 1. Current State Findings

1. **Palette & Depth:**
   - `theme/tokens.ts` defines a strong night-ride base (`#101e25` background, `#14262e` surface, `#172c34` card, `#d6f66f` lime, `#7de0e2` cyan, `#ff8a68` coral, `#10B981` green, `#EF4444` red), but screens underuse layered depth, directional gradients, and `1px` top inner highlights.
2. **Typography:**
   - `Typography.body` defaulted to `14px` (below the `15px` minimum) and several styles included both `fontFamily: 'Inter_700Bold'` and `fontWeight: '700'`.
   - Tabular numerals (`fontVariant: ['tabular-nums']`) were not consistently applied to speeds, distances, countdowns, and currency totals.
3. **Navigation:**
   - `app/(tabs)/_layout.tsx` uses a flat standard Expo Router `<Tabs>` bar instead of a floating frosted-glass pill with a raised center `My Pack` radar hero button, animated lime label pill, and keyboard/safe-area adaptation.
4. **Shared Components:**
   - Missing reusable `Card` (`flat` / `elevated` / `glass`), `ScreenHeader`, `DistanceBadge`, `StatTile`, `ListRow`, `EmptyState`, `ErrorState`, `SectionHeader`, and `FloatingTabBar`.
   - `app/_dev/components.tsx` lacked a production-exclusion guard (`if (!__DEV__) return <Redirect href="/" />`) and `360px` / `430px` side-by-side width frames.
5. **Screen Consistency:**
   - Some screens still use inline error/empty blocks or hardcoded spacing/radii instead of shared `EmptyState` / `ErrorState` / `SectionHeader` / `TypeScale` tokens.
   - `Red` (`#EF4444`) must be strictly reserved for road hazards and SOS emergencies; non-emergency destructive actions (delete bike, delete account, cancel ride) use coral (`Colors.violet` / `ColorOverlays.coralSoft`).

---

## 2. Step 1 Foundations Applied
- Added `ColorOverlays`, `Gradients`, `TypeScale` (`display`, `title`, `headline`, `body` >= 15px, `caption` >= 12px, `label`, `metricTabular`), `Radii.sheet`, `Shadows.limeGlow`, `Shadows.floatingBar`, and `Motion` timing tokens to `theme/tokens.ts` without introducing any colors outside `Colors.*`.
- Verified `useFonts` + `SplashScreen.preventAutoHideAsync()` font loading in `app/_layout.tsx` for `Inter` + `SpaceGrotesk`.
