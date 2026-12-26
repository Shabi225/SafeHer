import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { requestBackendApi } from "./api";
import { LiveLocationUpdate } from "./auth";

export interface LocationRequestEvent {
  requestId: string;
  guardianName: string;
  guardianPhone?: string;
  timestamp: string;
  status: "pending" | "accepted" | "declined";
}

export interface CoordinatesFix {
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number | null;
  heading?: number | null;
  address?: string;
}

export interface DeviceLocationResult {
  fix: CoordinatesFix | null;
  error: string | null;
}

export const DEFAULT_COORDINATES = {
  latitude: 28.6139,
  longitude: 77.209,
  accuracy: 12,
  address: "Connaught Place, New Delhi, Delhi 110001",
};

export const DEMO_SIM_PATH = [
  { lat: 28.6139, lng: 77.209, addr: "Connaught Place Radial Rd 1, New Delhi" },
  { lat: 28.6146, lng: 77.2098, addr: "Inner Circle, Block B, Connaught Place" },
  { lat: 28.6155, lng: 77.2105, addr: "Near Rajiv Chowk Metro Gate 3" },
  { lat: 28.6162, lng: 77.2112, addr: "Barakhamba Road, Connaught Place" },
  { lat: 28.6169, lng: 77.2119, addr: "Near Tolstoy Marg Junction" },
  { lat: 28.616, lng: 77.2125, addr: "Janpath Road, Safe Commercial District" },
  { lat: 28.6148, lng: 77.2114, addr: "Connaught Place Outer Circle" },
  { lat: 28.6139, lng: 77.209, addr: "Connaught Place Central Park" },
];

function locationKeyFor(userId: string): string {
  return `safeher_live_location_${userId}`;
}

function historyKeyFor(userId: string): string {
  return `safeher_location_history_${userId}`;
}

export async function getStoredLocation(
  userId: string
): Promise<LiveLocationUpdate | null> {
  try {
    const raw = await AsyncStorage.getItem(locationKeyFor(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed.latitude === "number" &&
        typeof parsed.longitude === "number"
      ) {
        return parsed as LiveLocationUpdate;
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function saveStoredLocation(
  location: LiveLocationUpdate
): Promise<void> {
  if (!location?.userId) return;
  try {
    await AsyncStorage.setItem(
      locationKeyFor(location.userId),
      JSON.stringify(location)
    );
    if (location.isEmergency) {
      const history = await getStoredLocationHistory(location.userId);
      const next = [location, ...history].slice(0, 50);
      await AsyncStorage.setItem(
        historyKeyFor(location.userId),
        JSON.stringify(next)
      );
    }
  } catch {
    // ignore storage errors
  }
}

export async function getStoredLocationHistory(
  userId: string
): Promise<LiveLocationUpdate[]> {
  try {
    const raw = await AsyncStorage.getItem(historyKeyFor(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as LiveLocationUpdate[];
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

const geocodeCache = new Map<string, string>();

export async function reverseGeocode(lat: number, lon: number): Promise<string> {
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  if (geocodeCache.has(key)) return geocodeCache.get(key)!;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`,
      {
        signal: controller.signal,
        headers: { "Accept-Language": "en" },
      }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      const addr =
        data.display_name ||
        data.name ||
        `${lat.toFixed(5)}°, ${lon.toFixed(5)}°`;
      geocodeCache.set(key, addr);
      return addr;
    }
  } catch {
    // Fallback to Expo native reverse geocode if available
  }

  try {
    const results = await Location.reverseGeocodeAsync({
      latitude: lat,
      longitude: lon,
    });
    if (results.length > 0) {
      const r = results[0];
      const parts = [r.name, r.street, r.district, r.city, r.region, r.postalCode].filter(
        Boolean
      );
      if (parts.length > 0) {
        const addr = parts.join(", ");
        geocodeCache.set(key, addr);
        return addr;
      }
    }
  } catch {
    // ignore
  }

  return `${lat.toFixed(5)}°, ${lon.toFixed(5)}°`;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Location request timed out")),
      ms
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function acquireDeviceLocation(): Promise<DeviceLocationResult> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") {
      return {
        fix: null,
        error:
          "Location permission was denied. Enable GPS permission or use 'Test Movement (Demo Mode)' below.",
      };
    }

    let pos: Location.LocationObject | null = null;
    try {
      pos = await withTimeout(
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        8000
      );
    } catch {
      try {
        pos = await withTimeout(
          Location.getLastKnownPositionAsync({ maxAge: 120000 }),
          3000
        );
      } catch {
        pos = null;
      }
    }

    if (!pos) {
      return {
        fix: null,
        error:
          "Unable to get a GPS lock right now. Turn on device location services or enable 'Test Movement (Demo Mode)' below.",
      };
    }

    const address = await reverseGeocode(
      pos.coords.latitude,
      pos.coords.longitude
    );

    return {
      fix: {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? undefined,
        speed: pos.coords.speed ?? null,
        heading: pos.coords.heading ?? null,
        address,
      },
      error: null,
    };
  } catch (err: any) {
    return {
      fix: null,
      error:
        err?.message ||
        "Location unavailable. You can enable 'Test Movement (Demo Mode)' below to test live tracking.",
    };
  }
}

export async function getCurrentDeviceLocation(): Promise<CoordinatesFix | null> {
  const { fix } = await acquireDeviceLocation();
  return fix;
}

export async function pushLocationUpdate(update: LiveLocationUpdate) {
  await saveStoredLocation(update);
  return requestBackendApi("/api/location/update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(update),
  });
}

export async function toggleLocationSharing(userId: string, isSharing: boolean) {
  return requestBackendApi("/api/location/toggle", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, isSharing }),
  });
}

// Mirrors web locationService.setLocationSharing: always persists and pushes a
// location payload BEFORE calling /toggle so the backend always has coordinates
// and guardians immediately see the live status switch ON.
export async function syncLocationSharing(
  isSharing: boolean,
  user: { id: string; name: string; phoneNumber?: string },
  currentLocation?: LiveLocationUpdate | null,
  isEmergency = false
): Promise<LiveLocationUpdate> {
  const stored = currentLocation || (await getStoredLocation(user.id));
  const payload: LiveLocationUpdate = stored
    ? {
        ...stored,
        userId: user.id,
        userName: user.name,
        userPhone: user.phoneNumber || stored.userPhone || "",
        isSharing: isEmergency ? true : isSharing,
        isEmergency,
        timestamp: new Date().toISOString(),
      }
    : {
        userId: user.id,
        userName: user.name,
        userPhone: user.phoneNumber || "",
        latitude: DEFAULT_COORDINATES.latitude,
        longitude: DEFAULT_COORDINATES.longitude,
        accuracy: DEFAULT_COORDINATES.accuracy,
        address: DEFAULT_COORDINATES.address,
        timestamp: new Date().toISOString(),
        isSharing: isEmergency ? true : isSharing,
        isEmergency,
      };

  await pushLocationUpdate(payload);
  await toggleLocationSharing(user.id, payload.isSharing);
  return payload;
}

export async function fetchUserLocation(userId: string): Promise<{
  isSharing: boolean;
  hasActiveSos: boolean;
  data: LiveLocationUpdate | null;
  lastKnown: LiveLocationUpdate | null;
  history: LiveLocationUpdate[];
} | null> {
  const res = await requestBackendApi(
    `/api/location/${encodeURIComponent(userId)}`
  );
  if (res.ok && res.data?.success) {
    const history = Array.isArray(res.data.history) ? res.data.history : [];
    if (history.length > 0) {
      AsyncStorage.setItem(historyKeyFor(userId), JSON.stringify(history)).catch(
        () => {}
      );
    }
    const loc: LiveLocationUpdate | null =
      res.data.data || res.data.lastKnown || null;
    if (loc) {
      saveStoredLocation({
        ...loc,
        isSharing: Boolean(res.data.isSharing),
        isEmergency: Boolean(res.data.hasActiveSos || loc.isEmergency),
      }).catch(() => {});
    }
    return {
      isSharing: Boolean(res.data.isSharing),
      hasActiveSos: Boolean(res.data.hasActiveSos),
      data: res.data.data || null,
      lastKnown: res.data.lastKnown || null,
      history,
    };
  }
  return null;
}

export async function fetchLocationHistory(
  userId: string
): Promise<LiveLocationUpdate[]> {
  const res = await requestBackendApi(
    `/api/location/history/${encodeURIComponent(userId)}`
  );
  if (res.ok && res.data?.success && Array.isArray(res.data.history)) {
    AsyncStorage.setItem(
      historyKeyFor(userId),
      JSON.stringify(res.data.history)
    ).catch(() => {});
    return res.data.history;
  }
  return getStoredLocationHistory(userId);
}

export async function sendLocationPing(
  userId: string,
  guardianName: string,
  guardianPhone?: string
) {
  return requestBackendApi("/api/location/request-ping", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, guardianName, guardianPhone }),
  });
}

export async function getPendingPing(
  userId: string
): Promise<LocationRequestEvent | null> {
  const res = await requestBackendApi(
    `/api/location/request-ping/${encodeURIComponent(userId)}`
  );
  if (res.ok && res.data?.success && res.data.data) {
    return res.data.data as LocationRequestEvent;
  }
  return null;
}

export async function respondToPing(userId: string, accepted: boolean) {
  return requestBackendApi("/api/location/respond-ping", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, accepted }),
  });
}
