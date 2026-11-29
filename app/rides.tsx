import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Redirect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Svg, { Circle, Polyline, Rect } from "react-native-svg";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  MapPin,
  Plus,
  Search,
  Share2,
  X,
} from "lucide-react-native";
import {
  Colors,
  Intro,
  Radii,
  Spacing,
  TouchTargets,
  Typography,
  TypeScale,
} from "@/theme/tokens";
import {
  AvatarStack,
  BottomSheet,
  Card,
  EmptyState,
  ErrorState,
  GlassCard,
  Pill,
  PrimaryButton,
  SecondaryButton,
  Skeleton,
} from "@/components/ui";
import { useRiderSession } from "@/context/RiderSession";
import { riderRequest } from "@/lib/riderApi";
import { sessionStorage } from "@/lib/sessionStorage";
import {
  createPlacesSessionToken,
  resolvePlaceDetails,
  searchPlaces,
  type PlaceSuggestion,
} from "@/lib/placesAutocomplete";
import { triggerHaptic } from "@/lib/haptics";

interface RideListItem {
  id: string;
  title: string;
  routeSummary: string;
  distanceLabel: string;
  startTime: string;
  meetupLabel: string;
  status: string;
  visibility: string;
  maxRiders: number;
  shareToken: string;
  riders: { id: string; name: string; avatarUrl: string | null }[];
  totalRiders: number;
}

interface GeoPin {
  lat: number;
  lng: number;
  label: string;
}

interface PlanDraft {
  step: 1 | 2;
  title: string;
  startPoint: GeoPin;
  destinationPoint: GeoPin;
  waypoints: GeoPin[];
  meetupLabel: string;
  dateText: string;
  timeText: string;
  maxRiders: string;
  privacy: "invite_only" | "link";
}

const DRAFT_KEY = "motosync.plan_ride_draft";
const DEFAULT_START: GeoPin = { lat: 12.9716, lng: 77.5946, label: "Bengaluru" };
const DEFAULT_DEST: GeoPin = { lat: 13.3702, lng: 77.6835, label: "Nandi Hills" };

function defaultDateText() {
  const d = new Date(Date.now() + 86400000);
  return d.toISOString().slice(0, 10);
}

function initialDraft(): PlanDraft {
  return {
    step: 1,
    title: "",
    startPoint: DEFAULT_START,
    destinationPoint: DEFAULT_DEST,
    waypoints: [],
    meetupLabel: "",
    dateText: defaultDateText(),
    timeText: "06:00",
    maxRiders: "15",
    privacy: "link",
  };
}

function formatRideDate(value?: string) {
  if (!value) return "Date TBA";
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return "Date TBA";
  return new Date(ts).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function QrSvg({ value }: { value: string }) {
  const { size, matrix } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    const rows: number[][] = [];
    for (let y = 0; y < n; y += 1) {
      const row: number[] = [];
      for (let x = 0; x < n; x += 1) {
        row.push(qr.modules.data[y * n + x] ? 1 : 0);
      }
      rows.push(row);
    }
    return { size: n, matrix: rows };
  }, [value]);

  const quiet = 2;
  const total = size + quiet * 2;
  return (
    <View style={s.qrWrap}>
      <Svg
        width={TouchTargets.primaryButtonHeight * 2.5}
        height={TouchTargets.primaryButtonHeight * 2.5}
        viewBox={`0 0 ${total} ${total}`}
      >
        <Rect width={total} height={total} fill={Colors.text} />
        {matrix.map((row, y) =>
          row.map((on, x) =>
            on ? (
              <Rect
                key={`${x}-${y}`}
                x={x + quiet}
                y={y + quiet}
                width={1}
                height={1}
                fill={Colors.background}
              />
            ) : null,
          ),
        )}
      </Svg>
    </View>
  );
}

export default function RidesScreen() {
  const { session, ready } = useRiderSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ plan?: string; code?: string }>();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [planOpen, setPlanOpen] = useState(params.plan === "1");
  const [draft, setDraft] = useState<PlanDraft>(initialDraft);
  const [stepError, setStepError] = useState("");
  const [publishing, setPublishing] = useState(false);

  // Place search + map picker state
  const [activePinTarget, setActivePinTarget] = useState<"start" | "destination" | "waypoint">("start");
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const sessionTokenRef = useRef(createPlacesSessionToken());

  // Published or inspected ride invite state
  const [inviteInfo, setInviteInfo] = useState<{
    rideId: string;
    title: string;
    code: string;
    inviteUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Restore saved draft locally
  useEffect(() => {
    sessionStorage
      .getItem(DRAFT_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<PlanDraft>;
        setDraft((prev) => ({ ...prev, ...parsed }));
      })
      .catch(() => {});
  }, []);

  // Persist draft locally whenever it changes
  useEffect(() => {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)).catch(() => {});
  }, [draft]);

  // Debounced Places Autocomplete (350ms, session token)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      searchPlaces(trimmed, sessionTokenRef.current, controller.signal)
        .then((res) => setSuggestions(res))
        .catch(() => setSuggestions([]))
        .finally(() => setSearching(false));
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const ridesQuery = useQuery({
    queryKey: ["rides", session?.user.id, tab],
    enabled: Boolean(ready && session),
    queryFn: () => riderRequest<RideListItem[]>(`rides?status=${tab}`),
  });

  if (!ready) {
    return (
      <SafeAreaView style={s.screen}>
        <View style={s.shell}>
          <Skeleton width="50%" height={Spacing.xxl} />
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2.5} borderRadius={Radii.card} />
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2.5} borderRadius={Radii.card} />
        </View>
      </SafeAreaView>
    );
  }

  if (!session) return <Redirect href={"/auth" as Href} />;

  const selectSuggestion = async (item: PlaceSuggestion) => {
    triggerHaptic("selection");
    const resolved = await resolvePlaceDetails(item, sessionTokenRef.current);
    sessionTokenRef.current = createPlacesSessionToken();
    setSearchQuery("");
    setSuggestions([]);
    setDraft((prev) => {
      if (activePinTarget === "start") {
        return {
          ...prev,
          startPoint: resolved,
          meetupLabel: prev.meetupLabel || resolved.label,
        };
      }
      if (activePinTarget === "destination") {
        return { ...prev, destinationPoint: resolved };
      }
      return { ...prev, waypoints: [...prev.waypoints.slice(0, 3), resolved] };
    });
  };

  const handleMapTap = (x: number, y: number, w: number, h: number) => {
    triggerHaptic("selection");
    const centerLat = (draft.startPoint.lat + draft.destinationPoint.lat) / 2;
    const centerLng = (draft.startPoint.lng + draft.destinationPoint.lng) / 2;
    const span = 0.6;
    const lat = Number((centerLat + (0.5 - y / h) * span).toFixed(4));
    const lng = Number((centerLng + (x / w - 0.5) * span).toFixed(4));
    const pin: GeoPin = {
      lat,
      lng,
      label:
        activePinTarget === "start"
          ? `Start (${lat}, ${lng})`
          : activePinTarget === "destination"
            ? `Dest (${lat}, ${lng})`
            : `Stop ${draft.waypoints.length + 1}`,
    };
    setDraft((prev) => {
      if (activePinTarget === "start") return { ...prev, startPoint: pin };
      if (activePinTarget === "destination") return { ...prev, destinationPoint: pin };
      return { ...prev, waypoints: [...prev.waypoints.slice(0, 3), pin] };
    });
  };

  const validateStep1 = () => {
    if (draft.title.trim().length < 2) {
      setStepError("Enter a ride name.");
      return false;
    }
    if (draft.meetupLabel.trim().length < 2) {
      setStepError("Enter a meetup point.");
      return false;
    }
    const iso = `${draft.dateText.trim()}T${draft.timeText.trim()}:00`;
    if (!Number.isFinite(Date.parse(iso))) {
      setStepError("Enter a valid date (YYYY-MM-DD) and time (HH:MM).");
      return false;
    }
    setStepError("");
    return true;
  };

  const publishRide = async () => {
    const cap = Number(draft.maxRiders);
    if (!Number.isInteger(cap) || cap < 2 || cap > 200) {
      setStepError("Max riders must be between 2 and 200.");
      return;
    }
    setStepError("");
    setPublishing(true);
    try {
      const startTime = new Date(
        `${draft.dateText.trim()}T${draft.timeText.trim()}:00`,
      ).toISOString();
      const res = await riderRequest<{
        ride: RideListItem;
        code: string;
        inviteUrl: string;
      }>("rides", {
        title: draft.title.trim(),
        meetupLabel: draft.meetupLabel.trim(),
        startTime,
        startPoint: draft.startPoint,
        destinationPoint: draft.destinationPoint,
        waypoints: draft.waypoints,
        maxRiders: cap,
        privacy: draft.privacy,
      });
      triggerHaptic("success");
      await sessionStorage.removeItem(DRAFT_KEY).catch(() => {});
      setDraft(initialDraft());
      setInviteInfo({
        rideId: res.ride.id,
        title: res.ride.title,
        code: res.code,
        inviteUrl: res.inviteUrl,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rides"] }),
        queryClient.invalidateQueries({ queryKey: ["home"] }),
        queryClient.invalidateQueries({ queryKey: ["pack"] }),
      ]);
    } catch (err) {
      setStepError(err instanceof Error ? err.message : "Could not publish ride.");
    } finally {
      setPublishing(false);
    }
  };

  const openRideInvite = async (ride: RideListItem) => {
    triggerHaptic("selection");
    try {
      const res = await riderRequest<{
        rideId: string;
        title: string;
        code: string;
        inviteUrl: string;
      }>(`rides/${ride.id}/invite`, {});
      setInviteInfo(res);
    } catch {
      setInviteInfo({
        rideId: ride.id,
        title: ride.title,
        code: ride.shareToken,
        inviteUrl: `https://motosync-rider.vercel.app/rides?code=${ride.shareToken}`,
      });
    }
  };

  const copyInvite = async (text: string) => {
    triggerHaptic("selection");
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareInvite = async (info: NonNullable<typeof inviteInfo>) => {
    triggerHaptic("light");
    await Share.share({
      message: `Join my MotoSync ride "${info.title}": ${info.inviteUrl}`,
      url: info.inviteUrl,
    }).catch(() => {});
  };

  // Map picker SVG projection
  const pickerW = 300;
  const pickerH = 130;
  const centerLat = (draft.startPoint.lat + draft.destinationPoint.lat) / 2;
  const centerLng = (draft.startPoint.lng + draft.destinationPoint.lng) / 2;
  const toXY = (p: GeoPin) => ({
    x: Math.max(Spacing.md, Math.min(pickerW - Spacing.md, ((p.lng - centerLng) / 0.6 + 0.5) * pickerW)),
    y: Math.max(Spacing.md, Math.min(pickerH - Spacing.md, (0.5 - (p.lat - centerLat) / 0.6) * pickerH)),
  });
  const routePts = [draft.startPoint, ...draft.waypoints, draft.destinationPoint]
    .map((p) => {
      const pt = toXY(p);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(" ");

  const rides = ridesQuery.data ?? [];

  return (
    <SafeAreaView edges={["top", "right", "left", "bottom"]} style={s.screen}>
      <View style={s.pageWrap}>
        {/* Header */}
        <View style={s.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={s.backBtn}
            onPress={() => router.back()}
          >
            <ArrowLeft size={Spacing.xl} color={Colors.text} />
          </Pressable>
          <Text style={s.pageTitle}>Rides</Text>
          <View style={s.backBtn} />
        </View>

        {/* Upcoming | Past Segmented Tabs */}
        <View style={s.segments} accessibilityRole="tablist">
          {(["upcoming", "past"] as const).map((key) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[s.segment, active && s.segmentActive]}
                onPress={() => {
                  triggerHaptic("selection");
                  setTab(key);
                }}
              >
                <Text style={[s.segmentText, active && s.segmentTextActive]}>
                  {key === "upcoming" ? "Upcoming" : "Past"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Rides List */}
        <ScrollView
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={ridesQuery.isRefetching}
              onRefresh={() => void ridesQuery.refetch()}
              tintColor={Colors.blue}
              colors={[Colors.blue]}
            />
          }
        >
          {ridesQuery.isPending && !ridesQuery.data ? (
            <View style={s.stack}>
              <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2.4} borderRadius={Radii.card} />
              <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2.4} borderRadius={Radii.card} />
            </View>
          ) : ridesQuery.isError ? (
            <ErrorState
              title="Couldn’t load rides"
              message={
                ridesQuery.error instanceof Error
                  ? ridesQuery.error.message
                  : "Check connection and retry."
              }
              onRetry={() => void ridesQuery.refetch()}
            />
          ) : rides.length === 0 ? (
            <EmptyState
              icon={<Calendar size={24} color={Colors.lime} strokeWidth={2} />}
              title={tab === "upcoming" ? "No upcoming rides" : "No past rides"}
              description={
                tab === "upcoming"
                  ? "Schedule a pack run with route waypoints and an invite QR."
                  : "Completed rides will appear here."
              }
              actionLabel={tab === "upcoming" ? "Plan a ride" : undefined}
              onAction={
                tab === "upcoming"
                  ? () => {
                      triggerHaptic("selection");
                      setPlanOpen(true);
                    }
                  : undefined
              }
            />
          ) : (
            <View style={s.stack}>
              {rides.map((ride) => (
                <Pressable key={ride.id} onPress={() => router.push(`/ride/${ride.id}` as Href)}>
                  <Card variant="elevated">
                    <View style={s.cardStack}>
                      <View style={s.rowBetween}>
                        <Pill
                          label={ride.status.toUpperCase()}
                          tone={
                            ride.status === "ongoing"
                              ? "green"
                              : ride.status === "completed"
                                ? "neutral"
                                : "blue"
                          }
                          size="sm"
                        />
                        <Text style={s.monoTag}>{ride.distanceLabel}</Text>
                      </View>
                      <Text style={s.cardTitle} numberOfLines={2}>
                        {ride.title}
                      </Text>
                      <View style={s.metaRow}>
                        <Calendar size={Spacing.lg} color={Colors.blue} />
                        <Text style={s.metaText} numberOfLines={1}>
                          {formatRideDate(ride.startTime)}
                        </Text>
                      </View>
                      <View style={s.metaRow}>
                        <MapPin size={Spacing.lg} color={Colors.violet} />
                        <Text style={s.metaText} numberOfLines={1}>
                          {ride.meetupLabel}
                        </Text>
                      </View>
                      <View style={s.rowBetween}>
                        <AvatarStack users={ride.riders || []} max={4} size="sm" />
                        <Text style={s.captionText}>
                          {ride.totalRiders}/{ride.maxRiders} riders
                        </Text>
                      </View>
                    </View>
                  </Card>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>

        {/* Single FAB-style Primary CTA */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Plan a ride"
          style={s.fabPrimary}
          onPress={() => {
            triggerHaptic("light");
            setInviteInfo(null);
            setStepError("");
            setPlanOpen(true);
          }}
        >
          <Plus size={Spacing.xl} color={Colors.background} />
          <Text style={s.fabText}>Plan a ride</Text>
        </Pressable>
      </View>

      {/* 2-Step Plan a Ride Bottom Sheet */}
      <BottomSheet
        visible={planOpen}
        onClose={() => setPlanOpen(false)}
      >
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {inviteInfo ? (
            <View style={s.sheetStack}>
              <Pill label="RIDE PUBLISHED" tone="green" size="sm" />
              <Text style={s.cardTitle}>{inviteInfo.title}</Text>
              <Text numberOfLines={2} style={s.bodyText}>
                Share this QR code or invite link with your pack.
              </Text>
              <QrSvg value={inviteInfo.inviteUrl} />
              <Text style={s.codeBox} numberOfLines={1}>
                {inviteInfo.inviteUrl}
              </Text>
              <View style={s.rowGap}>
                <SecondaryButton
                  title={copied ? "Copied" : "Copy link"}
                  icon={copied ? <Check size={Spacing.lg} color={Colors.lime} /> : <Copy size={Spacing.lg} color={Colors.text} />}
                  onPress={() => void copyInvite(inviteInfo.inviteUrl)}
                  style={s.flex1}
                />
                <SecondaryButton
                  title="Share"
                  icon={<Share2 size={Spacing.lg} color={Colors.blue} />}
                  onPress={() => void shareInvite(inviteInfo)}
                  style={s.flex1}
                />
              </View>
              <PrimaryButton
                title="Done"
                onPress={() => {
                  setInviteInfo(null);
                  setPlanOpen(false);
                }}
              />
            </View>
          ) : (
            <View style={s.sheetStack}>
              {/* Progress Indicator */}
              <View style={s.rowBetween}>
                <Text style={s.cardTitle}>Plan a ride</Text>
                <Text style={s.captionText}>Step {draft.step} of 2</Text>
              </View>
              <View style={s.progressTrack}>
                <View style={[s.progressBar, s.progressFilled]} />
                <View style={[s.progressBar, draft.step === 2 && s.progressFilled]} />
              </View>

              {draft.step === 1 ? (
                <>
                  <TextInput
                    accessibilityLabel="Ride name"
                    value={draft.title}
                    onChangeText={(title) => setDraft((d) => ({ ...d, title }))}
                    placeholder="Ride name (e.g. Nandi Dawn Run)"
                    placeholderTextColor={Colors.textMuted}
                    style={s.input}
                  />

                  {/* Pin target selector */}
                  <View style={s.pinTabs}>
                    {(["start", "destination", "waypoint"] as const).map((t) => (
                      <Pressable
                        key={t}
                        onPress={() => setActivePinTarget(t)}
                        style={[s.pinTab, activePinTarget === t && s.pinTabActive]}
                      >
                        <Text style={[s.captionText, activePinTarget === t && s.pinTabTextActive]}>
                          {t === "start" ? "Start" : t === "destination" ? "Dest" : `+ Stop (${draft.waypoints.length})`}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {/* Debounced Place Search */}
                  <View style={s.searchBox}>
                    <Search size={Spacing.lg} color={Colors.textMuted} />
                    <TextInput
                      accessibilityLabel="Search place"
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder={`Search ${activePinTarget} place...`}
                      placeholderTextColor={Colors.textMuted}
                      style={s.searchInput}
                    />
                    {searching && <Text style={s.captionText}>...</Text>}
                  </View>
                  {suggestions.length > 0 && (
                    <View style={s.suggestionsBox}>
                      {suggestions.map((item) => (
                        <Pressable
                          key={item.id}
                          style={s.suggestionRow}
                          onPress={() => void selectSuggestion(item)}
                        >
                          <Text numberOfLines={1} style={s.bodyText}>
                            {item.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {/* Interactive Map Picker */}
                  <Pressable
                    style={s.mapPicker}
                    onPress={(e) => {
                      const { locationX, locationY } = e.nativeEvent;
                      handleMapTap(locationX, locationY, pickerW, pickerH);
                    }}
                  >
                    <Svg width="100%" height={pickerH} viewBox={`0 0 ${pickerW} ${pickerH}`}>
                      <Polyline
                        points={routePts}
                        fill="none"
                        stroke={Colors.blue}
                        strokeWidth={Spacing.xs}
                      />
                      <Circle cx={toXY(draft.startPoint).x} cy={toXY(draft.startPoint).y} r={Spacing.sm} fill={Colors.lime} />
                      {draft.waypoints.map((w, i) => (
                        <Circle key={i} cx={toXY(w).x} cy={toXY(w).y} r={Spacing.xs + 1} fill={Colors.blue} />
                      ))}
                      <Circle cx={toXY(draft.destinationPoint).x} cy={toXY(draft.destinationPoint).y} r={Spacing.sm} fill={Colors.violet} />
                    </Svg>
                    <Text style={s.mapHint} numberOfLines={1}>
                      {draft.startPoint.label} → {draft.destinationPoint.label} (tap map to adjust)
                    </Text>
                  </Pressable>

                  <TextInput
                    accessibilityLabel="Meetup pin"
                    value={draft.meetupLabel}
                    onChangeText={(meetupLabel) => setDraft((d) => ({ ...d, meetupLabel }))}
                    placeholder="Meetup point (e.g. Hebbal Flyover Shell)"
                    placeholderTextColor={Colors.textMuted}
                    style={s.input}
                  />

                  <View style={s.rowGap}>
                    <TextInput
                      accessibilityLabel="Date"
                      value={draft.dateText}
                      onChangeText={(dateText) => setDraft((d) => ({ ...d, dateText }))}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={Colors.textMuted}
                      style={[s.input, s.flex1]}
                    />
                    <TextInput
                      accessibilityLabel="Time"
                      value={draft.timeText}
                      onChangeText={(timeText) => setDraft((d) => ({ ...d, timeText }))}
                      placeholder="HH:MM"
                      placeholderTextColor={Colors.textMuted}
                      style={[s.input, s.flex1]}
                    />
                  </View>

                  {!!stepError && <Text style={s.errorText}>{stepError}</Text>}
                  <PrimaryButton
                    title="Next"
                    onPress={() => {
                      if (validateStep1()) setDraft((d) => ({ ...d, step: 2 }));
                    }}
                  />
                </>
              ) : (
                <>
                  <Text style={s.captionText}>Max riders (2–200)</Text>
                  <TextInput
                    accessibilityLabel="Max riders"
                    keyboardType="number-pad"
                    value={draft.maxRiders}
                    onChangeText={(maxRiders) => setDraft((d) => ({ ...d, maxRiders }))}
                    style={s.input}
                  />

                  <Text style={s.captionText}>Privacy</Text>
                  <View style={s.segments}>
                    {(
                      [
                        { id: "link", label: "Shareable link" },
                        { id: "invite_only", label: "Invite only" },
                      ] as const
                    ).map((opt) => (
                      <Pressable
                        key={opt.id}
                        style={[s.segment, draft.privacy === opt.id && s.segmentActive]}
                        onPress={() => setDraft((d) => ({ ...d, privacy: opt.id }))}
                      >
                        <Text
                          style={[
                            s.segmentText,
                            draft.privacy === opt.id && s.segmentTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {!!stepError && <Text style={s.errorText}>{stepError}</Text>}

                  <View style={s.rowGap}>
                    <SecondaryButton
                      title="Back"
                      onPress={() => setDraft((d) => ({ ...d, step: 1 }))}
                      style={s.flex1}
                    />
                    <PrimaryButton
                      title="Publish"
                      loading={publishing}
                      onPress={() => void publishRide()}
                      style={s.flex1}
                    />
                  </View>
                </>
              )}
            </View>
          )}
        </ScrollView>
      </BottomSheet>

      {/* Existing Ride Invite Sheet */}
      <BottomSheet
        visible={Boolean(inviteInfo) && !planOpen}
        onClose={() => setInviteInfo(null)}
      >
        {inviteInfo && (
          <View style={s.sheetStack}>
            <Text style={s.cardTitle}>{inviteInfo.title}</Text>
            <QrSvg value={inviteInfo.inviteUrl} />
            <Text style={s.codeBox} numberOfLines={1}>
              {inviteInfo.inviteUrl}
            </Text>
            <View style={s.rowGap}>
              <SecondaryButton
                title={copied ? "Copied" : "Copy"}
                onPress={() => void copyInvite(inviteInfo.inviteUrl)}
                style={s.flex1}
              />
              <SecondaryButton
                title="Share"
                onPress={() => void shareInvite(inviteInfo)}
                style={s.flex1}
              />
            </View>
            <PrimaryButton
              title="Open My Pack"
              onPress={() => {
                const id = inviteInfo.rideId;
                setInviteInfo(null);
                router.push(`/(tabs)/pack?packId=${id}` as Href);
              }}
            />
          </View>
        )}
      </BottomSheet>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  shell: {
    flex: 1,
    width: "100%",
    maxWidth: Intro.pageMax,
    alignSelf: "center",
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  pageWrap: {
    flex: 1,
    width: "100%",
    maxWidth: Intro.pageMax,
    alignSelf: "center",
    paddingHorizontal: Spacing.lg,
    position: "relative",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
  },
  backBtn: {
    minWidth: TouchTargets.minTouch,
    minHeight: TouchTargets.minTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  pageTitle: { ...Typography.title, color: Colors.text },
  segments: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderRadius: Radii.sm,
    padding: Spacing.xs,
    borderWidth: Intro.line,
    borderColor: Colors.border,
  },
  segment: {
    flex: 1,
    minHeight: TouchTargets.minTouch,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radii.badge,
  },
  segmentActive: { backgroundColor: Colors.cardHover },
  segmentText: { ...Typography.headline, color: Colors.textSecondary },
  segmentTextActive: { color: Colors.lime },
  listContent: {
    paddingTop: Spacing.md,
    paddingBottom: TouchTargets.primaryButtonHeight + Spacing.xxxl * 2,
  },
  stack: { gap: Spacing.md },
  cardStack: { gap: Spacing.sm },
  sheetStack: { gap: Spacing.md, paddingBottom: Spacing.xl, width: "100%" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  rowGap: { flexDirection: "row", gap: Spacing.sm, width: "100%" },
  flex1: { flex: 1, minWidth: 0 },
  cardTitle: { ...Typography.title, color: Colors.text },
  bodyText: { ...Typography.body, color: Colors.textSecondary },
  captionText: { ...Typography.caption, color: Colors.textMuted },
  errorText: { ...Typography.bodySmall, color: Colors.violet },
  monoTag: { ...Typography.telemetryMonoSmall, color: Colors.blue },
  metaRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  metaText: { ...Typography.bodySmall, color: Colors.textSecondary, flex: 1 },
  fabPrimary: {
    position: "absolute",
    right: Spacing.lg,
    bottom: Spacing.lg,
    height: TouchTargets.primaryButtonHeight,
    borderRadius: Radii.pill,
    backgroundColor: Colors.lime,
    paddingHorizontal: Spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  fabText: { ...Typography.headline, color: Colors.background },
  progressTrack: { flexDirection: "row", gap: Spacing.xs },
  progressBar: {
    flex: 1,
    height: Spacing.xs,
    borderRadius: Radii.pill,
    backgroundColor: Colors.border,
  },
  progressFilled: { backgroundColor: Colors.lime },
  input: {
    ...Typography.body,
    color: Colors.text,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    minHeight: TouchTargets.minTouch,
    minWidth: 0,
    paddingHorizontal: Spacing.md,
  },
  pinTabs: { flexDirection: "row", gap: Spacing.xs },
  pinTab: {
    flex: 1,
    minHeight: TouchTargets.minTouch - Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  pinTabActive: { borderColor: Colors.lime },
  pinTabTextActive: { color: Colors.lime },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    minHeight: TouchTargets.minTouch,
    paddingHorizontal: Spacing.md,
  },
  searchInput: { ...Typography.body, color: Colors.text, flex: 1 },
  suggestionsBox: {
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
  },
  suggestionRow: {
    padding: Spacing.md,
    borderBottomWidth: Intro.line,
    borderBottomColor: Colors.border,
  },
  mapPicker: {
    backgroundColor: Colors.background,
    borderWidth: Intro.line,
    borderColor: Colors.blueBorder,
    borderRadius: Radii.md,
    overflow: "hidden",
  },
  mapHint: {
    ...Typography.caption,
    color: Colors.blue,
    padding: Spacing.sm,
    backgroundColor: Colors.surface,
  },
  qrWrap: {
    alignSelf: "center",
    padding: Spacing.sm,
    backgroundColor: Colors.text,
    borderRadius: Radii.md,
  },
  codeBox: {
    ...Typography.caption,
    color: Colors.blue,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderRadius: Radii.sm,
    borderWidth: Intro.line,
    borderColor: Colors.border,
  },
});
