"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getAuth,
  requestBackendApi,
  resolveBackendBaseUrl,
} from "../lib/auth";

interface MediaItem {
  id: string;
  file: string;
  kind: "audio" | "video";
  startedAt: string;
  updatedAt: string;
  sizeBytes: number;
  url: string;
}

interface UserSosMediaProps {
  userId: string;
  isRecording?: boolean;
  onClose?: () => void;
}

export default function UserSosMedia({
  userId,
  isRecording = false,
  onClose,
}: UserSosMediaProps) {
  const token = getAuth()?.token || "";
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (manual = false) => {
      if (!userId) return;
      if (manual) setRefreshing(true);
      setError(null);
      try {
        const res = await requestBackendApi(
          `/api/media/list/${encodeURIComponent(userId)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          }
        );
        if (res.ok && res.data?.success) {
          setItems(res.data.items || []);
        } else if (res.networkError) {
          setError("Unable to reach the SafeHer server to load recordings.");
        } else {
          setError(res.data?.error || "Could not load recordings.");
        }
      } catch {
        setError("Could not load recordings.");
      } finally {
        setLoaded(true);
        if (manual) setRefreshing(false);
      }
    },
    [userId, token]
  );

  useEffect(() => {
    setItems([]);
    setLoaded(false);
    load();
    const timer = setInterval(() => load(false), isRecording ? 4000 : 10000);
    return () => clearInterval(timer);
  }, [load, isRecording]);

  const base = resolveBackendBaseUrl();

  return (
    <section
      id="my-recordings"
      className="panel"
      style={{ marginTop: 18, marginBottom: 18 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ margin: 0 }}>My Audio &amp; Video Recordings</h2>
          <p style={{ marginTop: 6 }}>
            Saved recordings from your sessions, newest first. Automatically
            deleted after 30 days.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="dark-button sm"
            disabled={refreshing}
            onClick={() => load(true)}
          >
            {refreshing ? "Refreshing..." : "🔄 Refresh"}
          </button>
          {onClose && (
            <button
              type="button"
              className="dark-button sm"
              onClick={onClose}
            >
              ✕ Close
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="auth-alert error" style={{ marginTop: 12 }}>
          <span>⚠️</span> {error}
        </div>
      )}

      {items.length === 0 ? (
        <p style={{ marginTop: 14 }}>
          {loaded
            ? "No recordings yet. Trigger SOS or use the Audio/Video tools to record."
            : "Loading your recordings..."}
        </p>
      ) : (
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 16 }}>
          {items.map((item) => {
            const src = `${base}${item.url}?token=${encodeURIComponent(token)}`;
            const isLive =
              Date.now() - new Date(item.updatedAt).getTime() < 12000;
            return (
              <div
                key={item.id}
                style={{
                  padding: 14,
                  borderRadius: 12,
                  border: "1px solid var(--border, #e6e6ea)",
                  background: "var(--surface, #ffffff)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <strong>
                    {item.kind === "video" ? "🎥 Video" : "🎙️ Audio"} recording
                    {" — "}
                    {new Date(item.startedAt).toLocaleString()}
                    {isLive ? " (LIVE)" : ""}
                  </strong>
                  <small style={{ opacity: 0.75 }}>
                    {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
                  </small>
                </div>

                <div style={{ marginTop: 10 }}>
                  {item.kind === "video" ? (
                    <video
                      controls
                      preload="metadata"
                      src={src}
                      style={{
                        width: "100%",
                        maxHeight: 340,
                        borderRadius: 8,
                        background: "#000",
                      }}
                    />
                  ) : (
                    <audio
                      controls
                      preload="metadata"
                      src={src}
                      style={{ width: "100%" }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
