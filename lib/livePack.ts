import { Platform } from "react-native";
import { io, type Socket } from "socket.io-client";
import { apiBase } from "./environment";
import { currentSession } from "./riderAuth";

export type HazardType = "pothole" | "police" | "accident" | "fuel";
export type CaptainCommand = "regroup" | "slow_down" | "rest_stop";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface PackRiderLive {
  id: string;
  name: string;
  avatarUrl: string | null;
  bike: string | null;
  role: string;
  isCaptain: boolean;
  lat: number | null;
  lng: number | null;
  heading: number;
  speedKmh: number;
  battery: number | null;
  lastSeenAt: string;
}

export interface PackHazard {
  id: string;
  rideId: string;
  type: HazardType;
  lat: number | null;
  lng: number | null;
  reporterName: string;
  createdAt: string;
}

export interface PackData {
  id: string;
  title: string;
  status: string;
  meetupLabel: string;
  isCaptain: boolean;
  routePolyline: GeoPoint[];
  riders: PackRiderLive[];
  hazards: PackHazard[];
}

export function liveSocketUrl(): string {
  const origin = apiBase.replace(/\/api\/v1$/i, "");
  return `${origin}/live`;
}

export function createPackSocket(packId: string): Socket | null {
  const token = currentSession()?.accessToken;
  if (!token || !apiBase) return null;

  return io(liveSocketUrl(), {
    transports: ["websocket", "polling"],
    auth: { token },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 8000,
    query: { packId },
  });
}

const EARTH_RADIUS_M = 6371000;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function bearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function formatDistanceBadge(meters: number | null): string {
  if (meters == null || !Number.isFinite(meters)) return "--";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function isRiderStale(lastSeenAt?: string, nowMs = Date.now()): boolean {
  if (!lastSeenAt) return true;
  const ts = Date.parse(lastSeenAt);
  if (!Number.isFinite(ts)) return true;
  return nowMs - ts > 30000;
}

export function formatLastSeen(lastSeenAt?: string, nowMs = Date.now()): string {
  if (!lastSeenAt) return "Offline";
  const ts = Date.parse(lastSeenAt);
  if (!Number.isFinite(ts)) return "Offline";
  const sec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (sec <= 10) return "Live";
  if (sec < 60) return `${sec}s ago`;
  const mins = Math.round(sec / 60);
  return `${mins}m ago`;
}

export function batteryThrottleMs(batteryPct: number | null): {
  timeInterval: number;
  distanceInterval: number;
} {
  if (batteryPct != null && batteryPct <= 20) {
    return { timeInterval: 10000, distanceInterval: 30 };
  }
  return { timeInterval: 3000, distanceInterval: 10 };
}

export async function readBatteryPercent(): Promise<number | null> {
  if (Platform.OS === "web") {
    try {
      const nav = typeof navigator !== "undefined" ? (navigator as any) : null;
      if (nav?.getBattery) {
        const b = await nav.getBattery();
        if (typeof b?.level === "number") return Math.round(b.level * 100);
      }
    } catch {
      return null;
    }
    return null;
  }
  try {
    const Battery = await import("expo-battery");
    const level = await Battery.getBatteryLevelAsync();
    if (level >= 0 && level <= 1) return Math.round(level * 100);
  } catch {
    return null;
  }
  return null;
}
