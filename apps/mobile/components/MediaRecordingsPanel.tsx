import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useVideoPlayer, VideoView } from "expo-video";
import { radius } from "../constants/theme";
import { listMediaRecordings, MediaItem } from "../lib/media";
import { useAppPreferences } from "../lib/preferences";

function AudioClipPlayer({ uri }: { uri: string }) {
  const { colors } = useAppPreferences();
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);

  function toggle() {
    if (status.playing) {
      player.pause();
    } else {
      if (status.duration > 0 && status.currentTime >= status.duration - 0.2) {
        player.seekTo(0);
      }
      player.play();
    }
  }

  const cur = Math.floor(status.currentTime || 0);
  const dur = Math.floor(status.duration || 0);

  return (
    <View style={styles.audioRow}>
      <Pressable
        onPress={toggle}
        style={[styles.playBtn, { backgroundColor: colors.primary }]}
      >
        <Text style={[styles.playBtnText, { color: colors.white }]}>
          {status.playing ? "⏸ Pause" : "▶ Play"}
        </Text>
      </Pressable>
      <Text style={[styles.audioTime, { color: colors.mutedText }]}>
        {cur}s{dur > 0 ? ` / ${dur}s` : ""}
      </Text>
    </View>
  );
}

function VideoClipPlayer({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });

  return (
    <VideoView
      player={player}
      style={styles.video}
      nativeControls
      contentFit="contain"
    />
  );
}

interface Props {
  userId: string;
  title?: string;
  subtitle?: string;
  pollMs?: number;
  refreshSignal?: number;
  onClose?: () => void;
}

export default function MediaRecordingsPanel({
  userId,
  title = "My Audio & Video Recordings",
  subtitle = "Saved recordings, newest first. Automatically deleted after 30 days.",
  pollMs = 8000,
  refreshSignal = 0,
  onClose,
}: Props) {
  const { colors } = useAppPreferences();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const load = useCallback(
    async (manual = false) => {
      if (!userId) return;
      if (manual) setRefreshing(true);
      const res = await listMediaRecordings(userId);
      if (res.success) {
        setItems(res.items);
        setBaseUrl(res.baseUrl);
        setToken(res.token);
        setError(null);
      } else {
        setError(res.error || "Could not load recordings.");
      }
      setLoading(false);
      if (manual) setRefreshing(false);
    },
    [userId]
  );

  useEffect(() => {
    setItems([]);
    setActiveId(null);
    setLoading(true);
    load();
    const timer = setInterval(() => load(false), pollMs);
    return () => clearInterval(timer);
  }, [load, pollMs, refreshSignal]);

  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>
            {subtitle}
          </Text>
        </View>
        <View style={styles.headerBtns}>
          <Pressable
            onPress={() => load(true)}
            disabled={refreshing}
            style={[styles.smallBtn, { backgroundColor: colors.darkSurface }]}
          >
            <Text style={[styles.smallBtnText, { color: colors.white }]}>
              {refreshing ? "..." : "Refresh"}
            </Text>
          </Pressable>
          {onClose && (
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { borderColor: colors.border }]}
            >
              <Text style={[styles.closeBtnText, { color: colors.text }]}>
                Close
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {error && (
        <Text style={[styles.errorText, { color: colors.danger }]}>
          ⚠️ {error}
        </Text>
      )}

      {loading ? (
        <ActivityIndicator style={{ marginVertical: 16 }} color={colors.primary} />
      ) : items.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.mutedText }]}>
          No recordings yet.
        </Text>
      ) : (
        <View style={{ marginTop: 12, gap: 10 }}>
          {items.map((item) => {
            const src = `${baseUrl}${item.url}?token=${encodeURIComponent(token)}`;
            const isLive =
              Date.now() - new Date(item.updatedAt).getTime() < 12000;
            const expanded = activeId === item.id;

            return (
              <View
                key={item.id}
                style={[
                  styles.itemCard,
                  { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
                ]}
              >
                <View style={styles.itemTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>
                      {item.kind === "video" ? "🎥 Video" : "🎙️ Audio"}
                      {isLive ? " (LIVE)" : ""}
                    </Text>
                    <Text style={[styles.itemMeta, { color: colors.mutedText }]}>
                      {new Date(item.startedAt).toLocaleString()} •{" "}
                      {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setActiveId(expanded ? null : item.id)}
                    style={[
                      styles.toggleBtn,
                      {
                        backgroundColor: colors.primaryLight,
                        borderColor: colors.primary,
                      },
                    ]}
                  >
                    <Text style={[styles.toggleBtnText, { color: colors.primary }]}>
                      {expanded ? "Hide" : "Open"}
                    </Text>
                  </Pressable>
                </View>

                {expanded && (
                  <View style={{ marginTop: 10 }}>
                    {item.kind === "video" ? (
                      <VideoClipPlayer uri={src} />
                    ) : (
                      <AudioClipPlayer uri={src} />
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 16,
    marginTop: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: "900" },
  subtitle: { fontSize: 11, marginTop: 3, lineHeight: 16 },
  headerBtns: { flexDirection: "row", gap: 6 },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  smallBtnText: { fontSize: 11, fontWeight: "700" },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  closeBtnText: { fontSize: 11, fontWeight: "700" },
  errorText: { fontSize: 12, marginTop: 10 },
  emptyText: { fontSize: 12, marginTop: 12 },
  itemCard: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
  },
  itemTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  itemTitle: { fontSize: 13, fontWeight: "800" },
  itemMeta: { fontSize: 11, marginTop: 2 },
  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  toggleBtnText: { fontSize: 11, fontWeight: "800" },
  audioRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  playBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  playBtnText: { fontSize: 12, fontWeight: "800" },
  audioTime: { fontSize: 12, fontWeight: "700" },
  video: {
    width: "100%",
    height: 220,
    borderRadius: radius.md,
    backgroundColor: "#000000",
  },
});
