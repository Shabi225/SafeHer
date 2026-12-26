import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

const CUSTOM_API_URL_KEY = "safeher_custom_api_url";

const ENV_API_URL = (process.env.EXPO_PUBLIC_API_URL || "")
  .trim()
  .replace(/\/+$/, "");

let cachedCustomUrl: string | null = null;
let customUrlLoaded = false;

export interface ApiCallResult {
  ok: boolean;
  status: number;
  data: any;
  networkError: boolean;
  baseUrl?: string;
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export async function loadCustomApiUrl(): Promise<string> {
  if (customUrlLoaded) return cachedCustomUrl || "";
  try {
    const saved = await AsyncStorage.getItem(CUSTOM_API_URL_KEY);
    cachedCustomUrl = saved ? normalizeBaseUrl(saved) : "";
  } catch {
    cachedCustomUrl = "";
  }
  customUrlLoaded = true;
  return cachedCustomUrl;
}

export async function saveCustomApiUrl(url: string): Promise<string> {
  const normalized = normalizeBaseUrl(url);
  cachedCustomUrl = normalized;
  customUrlLoaded = true;
  try {
    if (normalized) {
      await AsyncStorage.setItem(CUSTOM_API_URL_KEY, normalized);
    } else {
      await AsyncStorage.removeItem(CUSTOM_API_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

function getExpoHostCandidate(): string | null {
  try {
    const hostUri =
      Constants.expoConfig?.hostUri ||
      (Constants as any).manifest2?.extra?.expoGo?.debuggerHost ||
      (Constants as any).manifest?.debuggerHost ||
      "";
    if (typeof hostUri === "string" && hostUri.length > 0) {
      const host = hostUri.split(":")[0]?.trim();
      if (host && host !== "localhost" && host !== "127.0.0.1") {
        return `http://${host}:4000`;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function getCandidateBaseUrlsSync(): string[] {
  const candidates: string[] = [];
  if (cachedCustomUrl) candidates.push(cachedCustomUrl);
  if (ENV_API_URL) candidates.push(ENV_API_URL);
  const expoHost = getExpoHostCandidate();
  if (expoHost) candidates.push(expoHost);
  candidates.push("http://localhost:4000", "http://127.0.0.1:4000");
  return Array.from(new Set(candidates.filter(Boolean)));
}

let cachedWorkingBaseUrl: string | null = null;

export async function resolveBackendBaseUrl(): Promise<string> {
  await loadCustomApiUrl();
  if (cachedCustomUrl) return cachedCustomUrl;
  if (ENV_API_URL) return ENV_API_URL;
  if (cachedWorkingBaseUrl) return cachedWorkingBaseUrl;
  const candidates = getCandidateBaseUrlsSync();
  return candidates[0] || "http://localhost:4000";
}

export async function requestBackendApi(
  path: string,
  init: RequestInit = {},
  timeoutMs = 7000
): Promise<ApiCallResult> {
  await loadCustomApiUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const rawCandidates = getCandidateBaseUrlsSync();

  // If the user explicitly set a custom URL, only try that one first, then fall back
  const ordered =
    cachedWorkingBaseUrl && rawCandidates.includes(cachedWorkingBaseUrl)
      ? [
          cachedWorkingBaseUrl,
          ...rawCandidates.filter((u) => u !== cachedWorkingBaseUrl),
        ]
      : rawCandidates;

  const candidates = cachedCustomUrl
    ? [cachedCustomUrl]
    : ordered;

  for (const base of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}${normalizedPath}`, {
        ...init,
        signal: controller.signal,
      });
      clearTimeout(timer);

      const rawText = await res.text();
      let parsed: any = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = null;
        }
      }

      if (parsed === null && (res.status >= 502 || res.status === 404)) {
        continue;
      }

      cachedWorkingBaseUrl = base;
      return {
        ok: res.ok,
        status: res.status,
        data: parsed ?? {},
        networkError: false,
        baseUrl: base,
      };
    } catch {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    status: 0,
    data: null,
    networkError: true,
    baseUrl: candidates[0],
  };
}

export async function checkServerHealth(): Promise<{
  online: boolean;
  mode?: string;
  baseUrl?: string;
  message?: string;
}> {
  const result = await requestBackendApi("/api/health", { method: "GET" }, 4500);
  if (result.ok && result.data?.success) {
    return {
      online: true,
      mode: result.data?.database?.mode,
      baseUrl: result.baseUrl,
    };
  }
  const activeUrl = await resolveBackendBaseUrl();
  return {
    online: false,
    baseUrl: activeUrl,
    message: `Cannot reach SafeHer backend at ${activeUrl}. Tap "Server URL" to set your PC's IP or tunnel URL.`,
  };
}
