# MotoSync Rider App — Application Overview, Architecture & Design Brief

> **Purpose of this document:** A complete technical, architectural, and UI/UX overview of the **MotoSync Rider Mobile Application** (`kixup-rider-app`), structured for mobile UI/UX design review, layout iteration, and feature improvement proposals.

---

## 1. Product Vision & Ecosystem

**MotoSync** is a connected motorcycle riding-pack platform.
**Core Promise:** Riders plan a ride, the pack gets notified, everyone meets and sees each other live on radar, splits fuel/food bills, discovers other riding clubs, chats, and enjoys ride sounds. Everything must feel **simple, fast, and delightful**—usable even with gloves on or during quick pitstops.

### Multi-Repo Platform Architecture
MotoSync operates across four repositories sharing a single Supabase project:

| Repo | Stack | Role |
| :--- | :--- | :--- |
| **`kixup-rider-app`** *(this app)* | Expo SDK 58, React Native 0.88, React 19, Expo Router | Native iOS/Android & PWA mobile client for riders |
| **`kixup-backend`** | NestJS 10, TypeScript, Supabase Admin | Central API write gateway, JWT verification, DTO validation, audit logging |
| **`kixup-admin-erp`** | React 19, Vite 8, Tailwind CSS, TanStack Query | Backoffice control center for plans, feature flags, clubs, announcements, and audit ledger |
| **`motosync-landing`** | TanStack Start, Tailwind CSS, Framer Motion, Three.js, Lenis | Public marketing site & APK/QR distribution portal |

---

## 2. Tech Stack (`kixup-rider-app`)

- **Framework:** Expo `~58.0.25`, React Native `0.88.1`, React `19.3.0`, TypeScript `~6.0.3`
- **Routing:** `expo-router` (`~58.0.31`) with typed routes (`app/` directory)
- **Animations & Gestures:** `react-native-reanimated` (`4.7.1`), `react-native-gesture-handler` (`~3.3.0`), `react-native-worklets`
- **State & Data:**
  - `@tanstack/react-query` (`^5.66.0`) for server/API caching and queries
  - `zustand` (`^5.0.16`) with `AsyncStorage` persistence (`store/useAppStore.ts`) for local UI/demo state
- **Backend & Auth:** `@supabase/supabase-js` (`^2.48.1`) + custom NestJS API client (`lib/riderApi.ts`)
- **Media, Audio & Icons:** `expo-audio`, `expo-haptics`, `expo-linear-gradient`, `expo-blur`, `react-native-svg`, `lucide-react-native`
- **Fonts:** `Inter` (`400`, `500`, `600`, `700`, `800`) and `SpaceGrotesk` (`600`, `700`)

---

## 3. Application Architecture & Data Flow

### Entry & Providers (`app/_layout.tsx`)
1. `GestureHandlerRootView` + `SafeAreaProvider`
2. `QueryClientProvider` (React Query)
3. `RiderSessionProvider` (`context/RiderSession.tsx`) — manages Supabase `Session`, auth state changes, `AppState` token auto-refresh, and guest browsing state (`motosync.guest` in storage)
4. `SoundProvider` (`context/SoundContext.tsx`) — ambient engine-hum/electronic audio loop (`assets/audio/ambient_loop.wav`)
5. Expo Router `<Stack>` with dark background (`#101e25`) and fade transitions

### Security & Data Flow Rules
- **No privileged client writes:** The mobile app never holds a `service_role` key.
- **Reads:** Public/authenticated reads come via Supabase client or backend endpoints (`lib/supabase.ts`, `lib/data.ts`).
- **Writes / Mutations:** All rider actions (`join_ride`, `leave_ride`, `join_club`, `leave_club`, `message`, etc.) go through `riderRequest()` (`lib/riderApi.ts`) using the verified Supabase JWT Bearer token to `kixup-backend`, which executes validated PostgreSQL RPCs (e.g., `public.rider_operate`).
- **Dual Mode (`demoMode` vs Live):**
  - Controlled by `EXPO_PUBLIC_DEMO_MODE` (`lib/environment.ts`).
  - **Live mode** renders `components/LiveRiderScreen.tsx` backed by real auth, real backend APIs, and explicit loading/empty/error/retry states.
  - **Demo mode** renders rich interactive prototype screens (`DemoScreen` inside each tab) using seeded data (`lib/mockData.ts`) and Zustand state, visibly labeled as Demo.

---

## 4. Screen & Feature Inventory

### A. Entry & Onboarding
- **`app/index.tsx` & `app/splash.tsx`**: Currently redirect directly to `/(tabs)/home` for instant launch without blocking splash prompts.
- **`app/onboarding.tsx`**: 3-card swipeable gesture onboarding (`react-native-gesture-handler` + `Reanimated`):
  1. **Find your pack** (`RadarSceneVisual`) — *"Connect with nearby rider crews instantly."*
  2. **Ride in sync** (`RideSyncSceneVisual`) — *"Live pack telemetry and waypoints."*
  3. **Split the tank** (`SplitTankSceneVisual`) — *"Split fuel and food with one tap."*

### B. Main Tab Navigation (`app/(tabs)/_layout.tsx`)
Bottom tab bar (`Colors.surface` `#14262e`, active tint `Colors.lime` `#d6f66f`, inactive `Colors.textSecondary` `#acbbc0`) with 4 primary tabs:

1. **Home (`app/(tabs)/home.tsx`)**
   - **Live mode:** Platform announcements feed, upcoming Ride Calendar with date/meetup/route summary, and one-tap **RSVP to ride** / leave ride actions, plus rider Sign-In / Sign-Out flow.
   - **Demo / Rich UI features:** Upcoming ride cards, weather/route context, rider avatar stacks, quick actions (pitstops, fuel, wrench/service, intercom), reel clips preview, and ambient sound toggle (`EqualizerIcon` + `SoundContext`).

2. **Discover (`app/(tabs)/discover.tsx`)**
   - **Purpose:** Community & riding club discovery.
   - **Features:** Region filter pills (`All`, `Punjab`, `Chandigarh`, `Bengaluru`, `Jaipur`), search, club cards (name, description, city, member count, privacy badge), **Join / Leave group**, and **Club Chat** bottom sheet / messaging.

3. **My Pack (`app/(tabs)/pack.tsx`)**
   - **Purpose:** Live pack formation & ride telemetry.
   - **Features:**
     - SVG live pack radar visualization showing relative rider positions
     - Rider telemetry cards: **Formation Role** (`Road Captain`, `Tail Sweep`, `Scout`, `Pack Member`), motorcycle model, live speed (`km/h`), distance from lead (`m`), phone battery `%`, and status (`active` / `warning` / `idle`)
     - Quick pack alerts / hazard pings & intercom controls

4. **Expenses (`app/(tabs)/splits.tsx`)**
   - **Purpose:** Shared ride expense ledger & bill splitting.
   - **Features:**
     - Per-rider balance summary (`owes_you`, `you_owe`, `settled`) with animated numbers
     - Expense categories (Fuel, Food/Coffee, Tolls/Parking, Repairs/Maintenance)
     - Add expense bottom sheet & one-tap settle-up flow

### C. Shared UI Component Library (`components/ui/`)
Reusable dark-glassmorphic primitives already built in the repo:
- **Containers & Surfaces:** `ScreenContainer`, `GlassCard`, `BottomSheet`
- **Actions:** `PrimaryButton`, `SecondaryButton`, `Button`, `IconButton`, `Pill`, `HapticTab`
- **Feedback & Data Display:** `Avatar`, `AvatarStack`, `Badge`, `AnimatedNumber`, `Skeleton`, `PullToRefreshWheel`, `EqualizerIcon`
- **Showcase Route:** `app/_dev/components.tsx` (internal component preview screen)

---

## 5. Design System & UX Rules (`theme/tokens.ts` & `AGENTS.md`)

### Color Tokens (`Colors`)
| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `background` | `#101e25` | Primary screen canvas (deep night slate) |
| `surface` | `#14262e` | Tab bar, elevated containers |
| `card` | `#172c34` | Elevated cards |
| `cardHover` | `#243b43` | Pressed / active card state |
| `lime` | `#d6f66f` | Primary CTA highlight & active tab accent |
| `blue` | `#7de0e2` | Electric cyan — radar, telemetry, secondary highlights |
| `violet` *(coral)* | `#ff8a68` | Warm coral accent — alerts/highlights/badges |
| `green` | `#10B981` | Success / settled / active status |
| `red` | `#EF4444` | Strictly for road hazards & emergencies |
| `text` | `#f7f8ef` | Primary high-contrast off-white text |
| `textSecondary` | `#acbbc0` | Secondary labels & metadata |
| `textMuted` | `#9aafb6` | Helper captions |
| `border` | `#33464e` | Subtle 1px card/divider borders |

### Strict Product & UX Guidelines
1. **4 Required Screen States:** Every screen must explicitly handle **Loading** (skeleton), **Empty**, **Error** (with Retry), and **Success**.
2. **Clutter-Free Cards:** Maximum **1 primary action per screen**; maximum **2 lines of body text per card**. No long paragraphs in mobile UI.
3. **Design Tokens Only:** No raw hex colors or arbitrary pixel widths outside `theme/tokens.ts`.
4. **Glove-Friendly Ergonomics:** Generous touch targets (`TouchTargets`), haptic feedback (`lib/haptics.ts`), high contrast for outdoor/sunlight readability.
5. **Motion & Audio Discipline:** Respect `useReducedMotion()` (`lib/motion.ts`); ambient audio is **off by default**, never autoplays on `/splash` or `/onboarding`, and fades smoothly at 25% volume.
6. **Target Mobile Widths:** Must look crisp across **360px, 390px, and 430px** viewports (plus native iOS/Android).

---

## 6. Key Design & Improvement Opportunities (Prompt Focus for Claude)

When reviewing or redesigning this app, focus on these high-impact areas:

1. **Unifying Live UI (`LiveRiderScreen.tsx`) with Rich Prototype Polish:**
   - Currently, `LiveRiderScreen.tsx` handles real Supabase/NestJS data with functional cards, while the rich visual layouts (radar SVG, avatar stacks, category pills, bottom sheets) live inside the `DemoScreen` components of each tab. Designing a unified, modular component architecture where live data powers the full rich UI cleanly is a top priority.
2. **Auth, Guest Mode & Profile/Garage Experience:**
   - Improve the Sign-In / Sign-Up / Guest onboarding transition so new riders immediately feel the MotoSync brand before hitting a form, and design a dedicated **Rider Profile & Garage** sheet/screen (bike details, license/helmet badges, ride stats, sound preferences).
3. **Live Pack Radar & Glove-Mode UX (`My Pack`):**
   - Enhance the radar & formation view for quick-glance legibility while stationary or mounted on handlebars (clear distance badges, 1-tap SOS/Hazard ping, Road Captain controls).
4. **Ride Creation & Invite Sharing Flow:**
   - Design an effortless 2-step **Plan a Ride** bottom sheet (route, meetup pin, time, max riders, pack invite link/QR) and **Ride Detail** view.
5. **Expense Splitting Clarity (`Expenses`):**
   - Make "Who owes whom" instantly scannable with clean visual settlement cards, receipt photo attachment hooks, and category chips.
6. **Visual Hierarchy & Micro-interactions:**
   - Refine spacing, card elevation, glassmorphism contrast (`#101e25` + `#172c34` + `#d6f66f` / `#7de0e2`), and Reanimated transitions across 360px–430px mobile screens.
