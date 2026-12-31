import { createElement, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import { radius } from "../constants/theme";
import { useAppPreferences } from "../lib/preferences";

interface LiveLocationMapProps {
  latitude: number;
  longitude: number;
  accuracy?: number;
  userName?: string;
  isSharing?: boolean;
  isEmergency?: boolean;
  height?: number;
  showControls?: boolean;
}

export default function LiveLocationMap({
  latitude,
  longitude,
  accuracy = 10,
  userName = "You",
  isSharing = true,
  isEmergency = false,
  height = 280,
  showControls = true,
}: LiveLocationMapProps) {
  const { colors } = useAppPreferences();
  const [zoomLevel, setZoomLevel] = useState(16);
  const [mapError, setMapError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copied, setCopied] = useState(false);

  const osmUrl = useMemo(() => {
    const delta = 0.004 * Math.pow(1.8, 16 - zoomLevel);
    const minLon = longitude - delta * 1.4;
    const minLat = latitude - delta;
    const maxLon = longitude + delta * 1.4;
    const maxLat = latitude + delta;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${minLon.toFixed(
      6
    )}%2C${minLat.toFixed(6)}%2C${maxLon.toFixed(6)}%2C${maxLat.toFixed(
      6
    )}&layer=mapnik&marker=${latitude.toFixed(6)}%2C${longitude.toFixed(6)}`;
  }, [latitude, longitude, zoomLevel]);

  const googleMapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;

  const pillBg = isEmergency
    ? "#D92D3F"
    : isSharing
    ? "#2E9B62"
    : "#52525B";

  async function handleCopyCoords() {
    const text = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
    if (Platform.OS === "web" && typeof navigator !== "undefined") {
      try {
        await navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      } catch {
        // fallback to Share below
      }
    }
    try {
      await Share.share({
        message: `${userName}'s location: ${text} (${googleMapsUrl})`,
      });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore cancel
    }
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.mapBox,
          { height, borderColor: isEmergency ? colors.danger : colors.border },
        ]}
      >
        {Platform.OS === "web" ? (
          createElement("iframe", {
            key: `${osmUrl}_${reloadNonce}`,
            title: "Live Location Map",
            src: osmUrl,
            loading: "lazy",
            style: {
              width: "100%",
              height: "100%",
              border: 0,
              display: "block",
            },
          })
        ) : mapError ? (
          <View style={[styles.fallbackBox, { backgroundColor: colors.surfaceAlt }]}>
            <Text style={styles.fallbackIcon}>🗺️</Text>
            <Text style={[styles.fallbackTitle, { color: colors.text }]}>
              Map Preview Unavailable
            </Text>
            <Text style={[styles.fallbackCoords, { color: colors.mutedText }]}>
              {latitude.toFixed(5)}°, {longitude.toFixed(5)}°
              {accuracy ? ` (±${Math.round(accuracy)}m)` : ""}
            </Text>
            <View style={styles.fallbackActions}>
              <Pressable
                onPress={() => {
                  setMapError(false);
                  setReloadNonce((n) => n + 1);
                }}
                style={[styles.fallbackBtn, { backgroundColor: colors.darkSurface }]}
              >
                <Text style={styles.fallbackBtnText}>Retry Map</Text>
              </Pressable>
              <Pressable
                onPress={() => Linking.openURL(googleMapsUrl)}
                style={[styles.fallbackBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.fallbackBtnText}>Open Maps ↗</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <WebView
            key={`${osmUrl}_${reloadNonce}`}
            source={{
              uri: osmUrl,
              headers: {
                Referer: "https://www.openstreetmap.org/",
              },
            }}
            style={styles.webview}
            javaScriptEnabled
            domStorageEnabled
            mixedContentMode="always"
            startInLoadingState
            nestedScrollEnabled
            scrollEnabled
            originWhitelist={["*"]}
            userAgent="Mozilla/5.0 (Linux; Android 13; SafeHer Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
            onError={() => setMapError(true)}
            onHttpError={(e) => {
              if (e.nativeEvent.statusCode >= 400) {
                setMapError(true);
              }
            }}
            renderLoading={() => (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingText}>Loading live map...</Text>
              </View>
            )}
          />
        )}

        {/* Top status & accuracy overlay */}
        <View style={styles.topOverlay} pointerEvents="none">
          <View style={[styles.statusPill, { backgroundColor: pillBg }]}>
            <Text style={styles.statusPillText}>
              {isEmergency
                ? "🚨 SOS Emergency Broadcast"
                : isSharing
                ? "● Live GPS Tracking"
                : "⏸ Sharing Paused"}
            </Text>
          </View>
          {accuracy ? (
            <View style={styles.accuracyPill}>
              <Text style={styles.accuracyText}>±{Math.round(accuracy)}m precision</Text>
            </View>
          ) : null}
        </View>

        {/* Floating name beacon tag */}
        <View style={styles.nameTag} pointerEvents="none">
          <Text style={styles.nameTagText}>
            📍 {userName}
          </Text>
          <View style={[styles.liveChip, { backgroundColor: isEmergency ? "#D92D3F" : isSharing ? "#2E9B62" : "#71717A" }]}>
            <Text style={styles.liveChipText}>
              {isEmergency ? "SOS" : isSharing ? "Live" : "Paused"}
            </Text>
          </View>
        </View>

        {/* Zoom / Recenter controls */}
        {showControls && !mapError && (
          <View style={styles.zoomOverlay}>
            <Pressable
              onPress={() => setZoomLevel((z) => Math.min(z + 1, 19))}
              style={styles.zoomBtn}
            >
              <Text style={styles.zoomText}>+</Text>
            </Pressable>
            <Pressable
              onPress={() => setZoomLevel((z) => Math.max(z - 1, 12))}
              style={styles.zoomBtn}
            >
              <Text style={styles.zoomText}>−</Text>
            </Pressable>
            <Pressable
              onPress={() => setZoomLevel(16)}
              style={styles.zoomBtn}
            >
              <Text style={styles.zoomText}>🎯</Text>
            </Pressable>
          </View>
        )}
      </View>

      {showControls && (
        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => void handleCopyCoords()}
            style={[
              styles.actionBtn,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.actionBtnText, { color: colors.text }]}>
              {copied ? "✓ Shared" : Platform.OS === "web" ? "📋 Copy" : "📤 Share"}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => Linking.openURL(googleMapsUrl)}
            style={[
              styles.actionBtn,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.actionBtnText, { color: colors.text }]}>
              🗺️ Maps ↗
            </Text>
          </Pressable>
          <Pressable
            onPress={() => Linking.openURL(directionsUrl)}
            style={[
              styles.actionBtn,
              { backgroundColor: colors.primary, borderColor: colors.primary },
            ]}
          >
            <Text style={[styles.actionBtnText, { color: colors.white }]}>
              🧭 Navigate ↗
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 12 },
  mapBox: {
    width: "100%",
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: "hidden",
    backgroundColor: "#E6E9EF",
    position: "relative",
  },
  webview: {
    flex: 1,
    backgroundColor: "#E6E9EF",
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF0F4",
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#52525B",
  },
  fallbackBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 6,
  },
  fallbackIcon: { fontSize: 28 },
  fallbackTitle: { fontSize: 14, fontWeight: "800" },
  fallbackCoords: { fontSize: 12, fontWeight: "600" },
  fallbackActions: { flexDirection: "row", gap: 8, marginTop: 8 },
  fallbackBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  fallbackBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  topOverlay: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusPillText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  accuracyPill: {
    backgroundColor: "rgba(23,23,28,0.8)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  accuracyText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  nameTag: {
    position: "absolute",
    bottom: 10,
    left: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(23,23,28,0.86)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  nameTagText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  liveChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  liveChipText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "900",
  },
  zoomOverlay: {
    position: "absolute",
    right: 10,
    bottom: 10,
    gap: 6,
  },
  zoomBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderWidth: 1,
    borderColor: "#D8D8DF",
    alignItems: "center",
    justifyContent: "center",
  },
  zoomText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#17171C",
  },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: "800",
  },
});
