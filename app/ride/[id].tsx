import React, { useMemo, useState } from "react";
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
import Svg, { Circle, Line, Polyline, Rect } from "react-native-svg";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  MapPin,
  MoreVertical,
  Navigation,
  Share2,
} from "lucide-react-native";
import {
  Colors,
  Intro,
  Radii,
  Spacing,
  TouchTargets,
  Typography,
} from "@/theme/tokens";
import {
  Avatar,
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
import { triggerHaptic } from "@/lib/haptics";

interface RideDetailData {
  id: string;
  title: string;
  routeSummary: string;
  distanceKm: number;
  distanceLabel: string;
  estDurationMin: number;
  startTime: string;
  meetupLabel: string;
  status: "upcoming" | "ongoing" | "completed" | "cancelled";
  visibility: string;
  maxRiders: number;
  shareToken: string;
  inviteUrl: string;
  isCaptain: boolean;
  myRsvpStatus: "going" | "maybe" | "out" | null;
  routePolyline: { lat: number; lng: number }[];
  riders: {
    id: string;
    name: string;
    avatarUrl: string | null;
    role: string;
    rsvpStatus: string;
  }[];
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

function formatDuration(mins: number) {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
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
        width={TouchTargets.primaryButtonHeight * 2.2}
        height={TouchTargets.primaryButtonHeight * 2.2}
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

export default function RideDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready } = useRiderSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editMeetup, setEditMeetup] = useState("");
  const [editMax, setEditMax] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const rideQuery = useQuery({
    queryKey: ["ride", session?.user.id, id],
    enabled: Boolean(ready && session && id),
    queryFn: () => riderRequest<RideDetailData>(`rides/${id}`),
  });

  if (!ready) {
    return (
      <SafeAreaView style={s.screen}>
        <View style={s.shell}>
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 3} borderRadius={Radii.card} />
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2} borderRadius={Radii.card} />
        </View>
      </SafeAreaView>
    );
  }

  if (!session) return <Redirect href={"/auth" as Href} />;

  const ride = rideQuery.data;

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ride", session.user.id, id] }),
      queryClient.invalidateQueries({ queryKey: ["rides"] }),
      queryClient.invalidateQueries({ queryKey: ["home"] }),
      queryClient.invalidateQueries({ queryKey: ["pack"] }),
    ]);
  };

  const handleStartRide = async () => {
    if (!ride) return;
    setBusy(true);
    setNotice("");
    try {
      await riderRequest(`rides/${ride.id}/start`, {});
      triggerHaptic("success");
      await invalidateAll();
      router.push(`/(tabs)/pack?packId=${ride.id}` as Href);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not start ride.");
    } finally {
      setBusy(false);
    }
  };

  const handleOpenLive = async () => {
    if (!ride || busy) return;
    setBusy(true);
    setNotice("");
    try {
      await riderRequest(`rides/${ride.id}/live/join`, {});
      triggerHaptic("success");
      router.push(`/(tabs)/pack?packId=${ride.id}` as Href);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not join live ride. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleRsvp = async (status: "going" | "maybe" | "out") => {
    if (!ride) return;
    setBusy(true);
    setNotice("");
    try {
      await riderRequest(`rides/${ride.id}/rsvp`, { status });
      triggerHaptic("success");
      setMenuOpen(false);
      setNotice(status === "out" ? "You left this ride." : "You joined the pack.");
      await invalidateAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update RSVP.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!ride) return;
    const cap = Number(editMax);
    if (editTitle.trim().length < 2 || editMeetup.trim().length < 2 || !Number.isInteger(cap) || cap < 2) {
      setNotice("Enter valid title, meetup, and capacity (2–200).");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      await riderRequest(
        `rides/${ride.id}`,
        {
          title: editTitle.trim(),
          meetupLabel: editMeetup.trim(),
          maxRiders: cap,
        },
        "PATCH",
      );
      triggerHaptic("success");
      setEditOpen(false);
      await invalidateAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update ride.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelRide = async () => {
    if (!ride) return;
    setBusy(true);
    setNotice("");
    try {
      await riderRequest(`rides/${ride.id}/cancel`, {});
      triggerHaptic("warning");
      setMenuOpen(false);
      setNotice("Ride closed.");
      await invalidateAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not cancel ride.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (url: string) => {
    triggerHaptic("selection");
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (!ride) return;
    triggerHaptic("light");
    await Share.share({
      message: `Join "${ride.title}" on MotoSync: ${ride.inviteUrl}`,
      url: ride.inviteUrl,
    }).catch(() => {});
  };

  // Determine 1 primary CTA by ride & user state
  const primaryAction = (() => {
    if (!ride) return null;
    if (ride.status === "ongoing") {
      return {
        label: "Open live map",
        onPress: () => void handleOpenLive(),
      };
    }
    if (ride.isCaptain && ride.status === "upcoming") {
      return {
        label: "Start ride",
        onPress: () => void handleStartRide(),
      };
    }
    if (ride.myRsvpStatus !== "going" && ride.status === "upcoming") {
      return {
        label: "Join pack",
        onPress: () => void handleRsvp("going"),
      };
    }
    return {
      label: "Open live map",
      onPress: () => void handleOpenLive(),
    };
  })();

  // Hero map projection
  const mapW = 320;
  const mapH = 140;
  const pts = ride?.routePolyline?.length
    ? ride.routePolyline
    : [
        { lat: 12.9716, lng: 77.5946 },
        { lat: 13.3702, lng: 77.6835 },
      ];
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = Math.max(0.01, maxLat - minLat);
  const spanLng = Math.max(0.01, maxLng - minLng);
  const toXY = (p: { lat: number; lng: number }) => ({
    x: Spacing.xl + ((p.lng - minLng) / spanLng) * (mapW - Spacing.xl * 2),
    y: mapH - Spacing.xl - ((p.lat - minLat) / spanLat) * (mapH - Spacing.xl * 2),
  });
  const polyStr = pts
    .map((p) => {
      const xy = toXY(p);
      return `${xy.x.toFixed(1)},${xy.y.toFixed(1)}`;
    })
    .join(" ");
  const meetupXY = toXY(pts[0]);

  return (
    <SafeAreaView edges={["top", "right", "left", "bottom"]} style={s.screen}>
      <View style={s.pageWrap}>
        {/* Header */}
        <View style={s.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={s.iconBtn}
            onPress={() => router.back()}
          >
            <ArrowLeft size={Spacing.xl} color={Colors.text} />
          </Pressable>
          <Text style={s.headerTitle}>Ride detail</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ride options"
            style={s.iconBtn}
            onPress={() => {
              triggerHaptic("selection");
              setMenuOpen(true);
            }}
          >
            <MoreVertical size={Spacing.xl} color={Colors.text} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={rideQuery.isRefetching}
              onRefresh={() => void rideQuery.refetch()}
              tintColor={Colors.blue}
              colors={[Colors.blue]}
            />
          }
        >
          {rideQuery.isPending && !ride ? (
            <View style={s.stack}>
              <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 3} borderRadius={Radii.card} />
              <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2} borderRadius={Radii.card} />
              <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2} borderRadius={Radii.card} />
            </View>
          ) : rideQuery.isError ? (
            <ErrorState
              title="Couldn’t load ride"
              message={
                rideQuery.error instanceof Error
                  ? rideQuery.error.message
                  : "Check connection and retry."
              }
              onRetry={() => void rideQuery.refetch()}
            />
          ) : !ride ? (
            <EmptyState
              icon={<MapPin size={24} color={Colors.blue} strokeWidth={2} />}
              title="Ride not found"
              description="This ride may have been cancelled or removed."
              actionLabel="Back to Rides"
              onAction={() => router.replace("/rides" as Href)}
            />
          ) : (
            <View style={s.stack}>
              {!!notice && (
                <Text accessibilityLiveRegion="polite" numberOfLines={2} style={s.noticeText}>
                  {notice}
                </Text>
              )}

              {/* Hero Map Preview + Title + Date + Status */}
              <GlassCard glow="blue" style={s.heroCard}>
                <View style={s.heroMapBox}>
                  <Svg width="100%" height={mapH} viewBox={`0 0 ${mapW} ${mapH}`}>
                    <Line x1={0} y1={mapH * 0.5} x2={mapW} y2={mapH * 0.5} stroke={Colors.border} strokeWidth={Intro.line} />
                    <Line x1={mapW * 0.5} y1={0} x2={mapW * 0.5} y2={mapH} stroke={Colors.border} strokeWidth={Intro.line} />
                    <Polyline
                      points={polyStr}
                      fill="none"
                      stroke={Colors.blue}
                      strokeWidth={Spacing.xs}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <Circle cx={meetupXY.x} cy={meetupXY.y} r={Spacing.sm} fill={Colors.lime} />
                  </Svg>
                </View>

                <View style={s.heroMeta}>
                  <View style={s.rowBetween}>
                    <Pill
                      label={ride.status.toUpperCase()}
                      tone={
                        ride.status === "ongoing"
                          ? "green"
                          : ride.status === "completed" || ride.status === "cancelled"
                            ? "neutral"
                            : "blue"
                      }
                      size="sm"
                    />
                    <Text style={s.monoTag}>{ride.distanceLabel}</Text>
                  </View>
                  <Text style={s.heroTitle} numberOfLines={2}>
                    {ride.title}
                  </Text>
                  <View style={s.metaRow}>
                    <Calendar size={Spacing.lg} color={Colors.blue} />
                    <Text style={s.metaText} numberOfLines={1}>
                      {formatRideDate(ride.startTime)}
                    </Text>
                  </View>
                </View>
              </GlassCard>

              {/* Meetup Card */}
              <GlassCard variant="card">
                <View style={s.cardStack}>
                  <Text style={s.sectionLabel}>MEETUP</Text>
                  <View style={s.metaRow}>
                    <MapPin size={Spacing.lg} color={Colors.violet} />
                    <Text style={s.headlineText} numberOfLines={2}>
                      {ride.meetupLabel}
                    </Text>
                  </View>
                </View>
              </GlassCard>

              {/* Route Summary Card */}
              <GlassCard variant="card">
                <View style={s.cardStack}>
                  <Text style={s.sectionLabel}>ROUTE SUMMARY</Text>
                  <View style={s.metaRow}>
                    <Navigation size={Spacing.lg} color={Colors.blue} />
                    <Text style={s.headlineText} numberOfLines={2}>
                      {ride.routeSummary}
                    </Text>
                  </View>
                  <View style={s.rowBetween}>
                    <View style={s.metaRow}>
                      <Clock size={Spacing.lg} color={Colors.textMuted} />
                      <Text style={s.captionText}>
                        Est. {formatDuration(ride.estDurationMin)}
                      </Text>
                    </View>
                    <Text style={s.monoTag}>{ride.distanceKm} km</Text>
                  </View>
                </View>
              </GlassCard>

              {/* Riders Card */}
              <GlassCard variant="card">
                <View style={s.cardStack}>
                  <View style={s.rowBetween}>
                    <Text style={s.sectionLabel}>RIDERS ({ride.riders.length}/{ride.maxRiders})</Text>
                    <AvatarStack users={ride.riders} max={4} size="sm" />
                  </View>
                  {ride.riders.map((r) => (
                    <View key={r.id} style={s.riderRow}>
                      <Avatar name={r.name} uri={r.avatarUrl} size="sm" />
                      <View style={s.flex1}>
                        <Text style={s.headlineText} numberOfLines={1}>
                          {r.name}
                        </Text>
                        <Text style={s.captionText} numberOfLines={1}>
                          {r.role}
                        </Text>
                      </View>
                      <Pill
                        label={r.rsvpStatus.toUpperCase()}
                        tone={r.rsvpStatus === "going" ? "green" : "neutral"}
                        size="sm"
                      />
                    </View>
                  ))}
                </View>
              </GlassCard>

              {/* Invite Card */}
              <GlassCard variant="card">
                <View style={s.cardStack}>
                  <Text style={s.sectionLabel}>INVITE</Text>
                  <QrSvg value={ride.inviteUrl} />
                  <Text style={s.codeBox} numberOfLines={1}>
                    {ride.inviteUrl}
                  </Text>
                  <View style={s.rowGap}>
                    <SecondaryButton
                      title={copied ? "Copied" : "Copy link"}
                      icon={copied ? <Check size={Spacing.lg} color={Colors.lime} /> : <Copy size={Spacing.lg} color={Colors.text} />}
                      onPress={() => void handleCopy(ride.inviteUrl)}
                      style={s.flex1}
                    />
                    <SecondaryButton
                      title="Share"
                      icon={<Share2 size={Spacing.lg} color={Colors.blue} />}
                      onPress={() => void handleShare()}
                      style={s.flex1}
                    />
                  </View>
                </View>
              </GlassCard>

              {/* Single Primary CTA */}
              {primaryAction && (
                <PrimaryButton
                  title={primaryAction.label}
                  loading={busy}
                  onPress={primaryAction.onPress}
                />
              )}
            </View>
          )}
        </ScrollView>
      </View>

      {/* Secondary Menu Bottom Sheet */}
      <BottomSheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <View style={s.sheetStack}>
          <Text style={s.cardTitle}>Ride options</Text>
          {ride?.isCaptain &&
            ride.status !== "completed" &&
            ride.status !== "cancelled" && (
            <>
              <SecondaryButton
                title="Edit ride"
                onPress={() => {
                  setEditTitle(ride.title);
                  setEditMeetup(ride.meetupLabel);
                  setEditMax(String(ride.maxRiders));
                  setMenuOpen(false);
                  setEditOpen(true);
                }}
              />
              <SecondaryButton
                title="Cancel ride"
                variant="danger"
                loading={busy}
                onPress={() => void handleCancelRide()}
              />
            </>
          )}
          {ride && !ride.isCaptain && ride.myRsvpStatus === "going" && (
            <SecondaryButton
              title="Leave ride"
              variant="danger"
              loading={busy}
              onPress={() => void handleRsvp("out")}
            />
          )}
          <SecondaryButton title="Close" variant="ghost" onPress={() => setMenuOpen(false)} />
        </View>
      </BottomSheet>

      {/* Edit Ride Sheet */}
      <BottomSheet visible={editOpen} onClose={() => setEditOpen(false)}>
        <View style={s.sheetStack}>
          <Text style={s.cardTitle}>Edit ride</Text>
          <TextInput
            accessibilityLabel="Ride title"
            value={editTitle}
            onChangeText={setEditTitle}
            placeholder="Ride title"
            placeholderTextColor={Colors.textMuted}
            style={s.input}
          />
          <TextInput
            accessibilityLabel="Meetup location"
            value={editMeetup}
            onChangeText={setEditMeetup}
            placeholder="Meetup location"
            placeholderTextColor={Colors.textMuted}
            style={s.input}
          />
          <TextInput
            accessibilityLabel="Max riders"
            value={editMax}
            onChangeText={setEditMax}
            keyboardType="number-pad"
            placeholder="Max riders"
            placeholderTextColor={Colors.textMuted}
            style={s.input}
          />
          <PrimaryButton title="Save changes" loading={busy} onPress={() => void handleSaveEdit()} />
        </View>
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
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  iconBtn: {
    minWidth: TouchTargets.minTouch,
    minHeight: TouchTargets.minTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { ...Typography.title, color: Colors.text },
  scrollContent: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
  stack: { gap: Spacing.md },
  cardStack: { gap: Spacing.sm },
  sheetStack: { gap: Spacing.md, paddingBottom: Spacing.xl },
  heroCard: { padding: Spacing.none },
  heroMapBox: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.md,
    overflow: "hidden",
    marginBottom: Spacing.md,
  },
  heroMeta: { gap: Spacing.xs },
  heroTitle: { ...Typography.titleLarge, color: Colors.text },
  cardTitle: { ...Typography.title, color: Colors.text },
  headlineText: { ...Typography.headline, color: Colors.text, flex: 1 },
  sectionLabel: { ...Typography.caption, color: Colors.textMuted },
  captionText: { ...Typography.caption, color: Colors.textMuted },
  monoTag: { ...Typography.telemetryMonoSmall, color: Colors.blue },
  errorText: { ...Typography.bodySmall, color: Colors.violet },
  noticeText: { ...Typography.bodySmall, color: Colors.blue },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  rowGap: { flexDirection: "row", gap: Spacing.sm },
  flex1: { flex: 1, minWidth: 0 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  metaText: { ...Typography.bodySmall, color: Colors.textSecondary, flex: 1 },
  riderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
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
});
