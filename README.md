# MotoSync Rider Mobile App

Official mobile application for MotoSync (**Pack Connected. Ride in Sync**). Built natively with Expo SDK 58, React Native 0.88, React 19, and Expo Router.

## Tech Stack & Architecture
- **Framework**: Expo SDK 58 (React Native 0.88 + React 19 + TypeScript)
- **Routing**: Expo Router (`app/` file-based routes + `motosync://` deep links)
- **Animation & Physics**: `react-native-reanimated` 4 + `react-native-gesture-handler` (respects `useReducedMotion`)
- **Audio Engine**: `expo-audio` (off by default, smooth 500ms fade to 25% volume)
- **Design System**: Strict semantic tokens in `theme/tokens.ts` (`Colors`, `Spacing`, `Radii`, `Typography`, `TouchTargets`, `Shadows`, `Motion`)
- **Data Layer**: TanStack Query 5 + NestJS API gateway (`lib/riderApi.ts` -> `riderRequest`) + Socket.IO `/live`

---

## Environment Variables
Copy `.env.example` to `.env.local`:
```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:4000/api
EXPO_PUBLIC_SUPABASE_URL=https://your-supabase-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=AIzaSy...
```

### Google Maps API Key Restrictions (Production)
Create separate restricted keys in Google Cloud Console:
- **Android Key**: Restrict by Android app (`com.motosync.app` + release/debug SHA-1 fingerprint); enable **Maps SDK for Android** & **Places API**.
- **iOS Key**: Restrict by iOS bundle ID (`com.motosync.app`); enable **Maps SDK for iOS** & **Places API**.
- **Web Key (if previewing)**: Restrict by HTTP referrer (`https://*.motosync.app/*`).

---

## Navigation Map (`expo-router`) & Auth Guard
- `app/index.tsx` -> Redirects based on `RiderSessionProvider` (`ready`, `session`, `sessionCheckFailed`)
- `app/splash.tsx` -> Screen 1A: Logo reveal with subtle lime glow, no audio
- `app/onboarding.tsx` -> Screen 1B: 3 swipeable slides, Skip/Next/Get started
- `app/auth.tsx` -> Screen 2: Sign In | Sign Up | Continue as guest
- `app/(tabs)/_layout.tsx` -> Authenticated tab shell (`home`, `discover`, `pack`, `splits`)
  - `app/(tabs)/home.tsx` -> Screen 3: Home dashboard (next ride, active pack, hazards, quick actions)
  - `app/(tabs)/pack.tsx` -> Screen 4: My Pack live map + SVG radar + SOS hold + Road Captain controls
  - `app/(tabs)/splits.tsx` -> Screen 7 & 8: Expenses, minimal-transaction settlements, Add Expense sheet + offline queue
  - `app/(tabs)/discover.tsx` -> Club & pack discovery
- `app/rides.tsx` -> Screen 5: Rides list (Upcoming | Past) + 2-step Plan a Ride bottom sheet
- `app/ride/[id].tsx` -> Screen 6: Ride Detail (map preview, meetup, route, riders, invite QR, state-aware CTA)
- `app/profile.tsx` -> Screen 9: Rider Profile, Garage bikes CRUD, Badges, Preferences, Account
- `app/join.tsx` & `app/join/[code].tsx` -> Screen 10: 6-char code input, QR scanner, deep link `motosync://join/CODE`
- `app/notifications.tsx` -> Screen 11: Notifications feed + read/unread state
- `components/SosAlertOverlay.tsx` -> Screen 11: Global full-screen red emergency SOS overlay

### Deep Links
- Scheme: `motosync` (`app.json`)
- Join Pack: `motosync://join/ABC123` -> `app/join/[code].tsx`

---

## Shared UI Components (`components/ui/`)
- `GlassCard` (`Card`), `Pill` (`Chip`), `PrimaryButton` / `SecondaryButton` / `IconButton` (`Button`)
- `BottomSheet` (`Sheet`), `Skeleton`, `Avatar`, `AvatarStack`, `ScreenContainer`, `AnimatedNumber`, `PullToRefreshWheel`, `EqualizerIcon`

---

## Backend Structure (`kixup-backend`)
```text
src/
├── app.module.ts
├── auth/                  # AdminGuard, JWT & feature availability
├── rider-auth/            # RiderAuthService, RiderReads, /auth/*
├── home.controller.ts     # GET /home
├── packs.controller.ts    # GET /packs/preview, /packs/:id, POST /packs/join, /hazards
├── live.gateway.ts        # Socket.IO /live (location, hazard, sos, captain signals)
├── modules/
│   ├── rides/             # RidesController (GET/POST/PATCH /rides, start, rsvp, invite)
│   ├── expenses/          # ExpensesController, debt-simplifier.ts, /uploads/receipt
│   ├── profile/           # RiderProfileController (/users/me*, /garage/bikes*)
│   ├── notifications/     # NotificationsController (/notifications*, Expo push)
│   └── admin/             # Admin ERP endpoints
└── prisma/schema.prisma   # Core entities (profiles, rides, ride_participants, ride_expenses, ride_pings, etc.)
```

---

## Verification & QA Checklist (360 / 390 / 430 px)
```bash
# Rider app
npm run typecheck
npm test
node scripts/check-encoding.mjs
node scripts/scan-mojibake.mjs
npm run build:web

# Backend
cd ../kixup-backend
npx tsc --noEmit
npx nest build
npx jest --runInBand
```
- [x] Zero raw hex colors in app screens; all styling via `theme/tokens.ts`
- [x] Every screen handles loading (`Skeleton`), empty, error (with Retry), and success states
- [x] Reduced motion (`useReducedMotion`) respected; audio never autoplays
- [x] Responsive at `360px`, `390px`, and `430px` widths without horizontal overflow
- [x] UTF-8 clean (`check-encoding.mjs` and `scan-mojibake.mjs` pass)
