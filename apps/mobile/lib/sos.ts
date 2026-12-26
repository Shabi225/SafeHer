import { requestBackendApi } from "./api";
import { LiveLocationUpdate } from "./auth";

export interface SosAlertRecord {
  alertId: string;
  userId: string;
  userName: string;
  userPhone: string;
  status: "ACTIVE" | "CANCELLED" | "RESOLVED";
  triggeredAt: string;
  resolvedAt?: string;
  helplineDispatched: boolean;
  helplineDispatchedAt?: string;
  helplineNumber: string;
  initialLocation?: {
    latitude: number;
    longitude: number;
    address?: string;
  };
}

export interface NearbySosAlert {
  alertId: string;
  userId: string;
  userName: string;
  userPhone: string;
  userAge: number | null;
  userOccupation: string;
  userAddress: string;
  status: "ACTIVE" | "CANCELLED" | "RESOLVED";
  triggeredAt: string;
  helplineDispatched: boolean;
  helplineDispatchedAt?: string;
  helplineNumber: string;
  location: LiveLocationUpdate | null;
  distanceKm: number | null;
}

export async function triggerSos(params: {
  userId: string;
  userName: string;
  userPhone: string;
  latitude?: number;
  longitude?: number;
  address?: string;
}) {
  return requestBackendApi("/api/sos/trigger", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export async function dispatchHelpline(params: {
  userId: string;
  helplineNumber?: string;
  latitude?: number;
  longitude?: number;
  address?: string;
}) {
  return requestBackendApi("/api/sos/dispatch-helpline", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ helplineNumber: "112", ...params }),
  });
}

export async function cancelSos(userId: string) {
  return requestBackendApi("/api/sos/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId }),
  });
}

export async function resolveSos(userId: string) {
  return requestBackendApi("/api/sos/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId }),
  });
}

export async function getActiveSos(userId: string): Promise<{
  hasActiveSos: boolean;
  alert: SosAlertRecord | null;
}> {
  const res = await requestBackendApi(
    `/api/sos/active/${encodeURIComponent(userId)}`
  );
  if (res.ok && res.data?.success) {
    return {
      hasActiveSos: Boolean(res.data.hasActiveSos),
      alert: res.data.alert || null,
    };
  }
  return { hasActiveSos: false, alert: null };
}

export async function getSosHistory(userId: string): Promise<SosAlertRecord[]> {
  const res = await requestBackendApi(
    `/api/sos/history/${encodeURIComponent(userId)}`
  );
  if (res.ok && res.data?.success && Array.isArray(res.data.alerts)) {
    return res.data.alerts;
  }
  return [];
}

export async function getNearbyActiveSos(coords?: {
  latitude: number;
  longitude: number;
} | null): Promise<NearbySosAlert[]> {
  const query = coords
    ? `?lat=${encodeURIComponent(coords.latitude)}&lng=${encodeURIComponent(
        coords.longitude
      )}`
    : "";
  const res = await requestBackendApi(`/api/sos/nearby${query}`);
  if (res.ok && res.data?.success && Array.isArray(res.data.alerts)) {
    return res.data.alerts;
  }
  return [];
}
