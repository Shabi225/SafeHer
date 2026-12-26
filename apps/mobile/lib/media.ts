import * as FileSystem from "expo-file-system/legacy";
import { requestBackendApi, resolveBackendBaseUrl } from "./api";
import { getAuth } from "./auth";

export type RecordKind = "audio" | "video";

export interface MediaItem {
  id: string;
  file: string;
  kind: RecordKind;
  startedAt: string;
  updatedAt: string;
  sizeBytes: number;
  url: string;
}

export function createRecordingId(kind: RecordKind): string {
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, "0");
  return `${kind}_${Date.now()}_${rand}`;
}

export async function uploadMediaFile(params: {
  userId: string;
  kind: RecordKind;
  fileUri: string;
  recordingId?: string;
}): Promise<{ success: boolean; bytes?: number; error?: string }> {
  const auth = await getAuth();
  const baseUrl = await resolveBackendBaseUrl();
  const recordingId = params.recordingId || createRecordingId(params.kind);
  const contentType = params.kind === "video" ? "video/mp4" : "audio/mp4";
  const uploadUrl = `${baseUrl}/api/media/upload/${encodeURIComponent(
    params.userId
  )}/${recordingId}`;

  try {
    const res = await FileSystem.uploadAsync(uploadUrl, params.fileUri, {
      httpMethod: "POST",
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: {
        "Content-Type": contentType,
        ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}),
      },
    });

    if (res.status >= 200 && res.status < 300) {
      let parsed: any = {};
      try {
        parsed = JSON.parse(res.body);
      } catch {
        // ignore
      }
      return { success: true, bytes: parsed.bytes };
    }

    let errMsg = `Upload failed (HTTP ${res.status})`;
    try {
      const parsed = JSON.parse(res.body);
      if (parsed?.error) errMsg = parsed.error;
    } catch {
      // ignore
    }
    return { success: false, error: errMsg };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Network error while uploading recording.",
    };
  }
}

export async function listMediaRecordings(userId: string): Promise<{
  success: boolean;
  items: MediaItem[];
  baseUrl: string;
  token: string;
  error?: string;
}> {
  const auth = await getAuth();
  const token = auth?.token || "";
  const baseUrl = await resolveBackendBaseUrl();

  const res = await requestBackendApi(
    `/api/media/list/${encodeURIComponent(userId)}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    }
  );

  if (res.ok && res.data?.success) {
    return {
      success: true,
      items: Array.isArray(res.data.items) ? res.data.items : [],
      baseUrl: res.baseUrl || baseUrl,
      token,
    };
  }

  return {
    success: false,
    items: [],
    baseUrl,
    token,
    error: res.networkError
      ? "Cannot reach backend server to load recordings."
      : res.data?.error || "Could not load recordings.",
  };
}
