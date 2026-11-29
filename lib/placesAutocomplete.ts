export interface PlaceSuggestion {
  id: string;
  label: string;
  lat: number | null;
  lng: number | null;
  source: "google" | "photon";
}

export function createPlacesSessionToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const googlePlacesKey = () =>
  (process.env.EXPO_PUBLIC_GOOGLE_PLACES_KEY || "").trim();

export async function searchPlaces(
  query: string,
  sessionToken: string,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const key = googlePlacesKey();
  if (key) {
    const url =
      `https://maps.googleapis.com/maps/api/place/autocomplete/json` +
      `?input=${encodeURIComponent(trimmed)}` +
      `&sessiontoken=${encodeURIComponent(sessionToken)}` +
      `&key=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const preds = Array.isArray(data?.predictions) ? data.predictions : [];
    return preds.slice(0, 5).map((p: any) => ({
      id: String(p.place_id),
      label: String(p.description || "Selected place"),
      lat: null,
      lng: null,
      source: "google" as const,
    }));
  }

  // Fallback: OpenStreetMap Photon geocoder (no key required)
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=5`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  const features = Array.isArray(data?.features) ? data.features : [];
  return features
    .map((f: any, idx: number) => {
      const coords = f?.geometry?.coordinates;
      const props = f?.properties || {};
      const parts = [props.name, props.city || props.state, props.country].filter(Boolean);
      return {
        id: String(props.osm_id || idx),
        label: parts.join(", ") || trimmed,
        lat: Array.isArray(coords) ? Number(coords[1]) : null,
        lng: Array.isArray(coords) ? Number(coords[0]) : null,
        source: "photon" as const,
      };
    })
    .filter((p: PlaceSuggestion) => p.lat != null && p.lng != null);
}

export async function resolvePlaceDetails(
  suggestion: PlaceSuggestion,
  sessionToken: string,
): Promise<{ lat: number; lng: number; label: string }> {
  if (suggestion.lat != null && suggestion.lng != null) {
    return { lat: suggestion.lat, lng: suggestion.lng, label: suggestion.label };
  }
  const key = googlePlacesKey();
  if (key && suggestion.source === "google") {
    const url =
      `https://maps.googleapis.com/maps/api/place/details/json` +
      `?place_id=${encodeURIComponent(suggestion.id)}` +
      `&fields=geometry,name,formatted_address` +
      `&sessiontoken=${encodeURIComponent(sessionToken)}` +
      `&key=${encodeURIComponent(key)}`;
    const res = await fetch(url);
    const data = await res.json().catch(() => null);
    const loc = data?.result?.geometry?.location;
    if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)) {
      return {
        lat: Number(loc.lat),
        lng: Number(loc.lng),
        label: String(data?.result?.name || suggestion.label),
      };
    }
  }
  return { lat: 12.9716, lng: 77.5946, label: suggestion.label };
}
