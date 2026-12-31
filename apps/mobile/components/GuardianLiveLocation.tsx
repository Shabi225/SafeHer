import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import LiveLocationMap from "./LiveLocationMap";
import { radius } from "../constants/theme";
import {
  AuthUser,
  LinkedProtectedUser,
  LiveLocationUpdate,
} from "../lib/auth";
import {
  fetchLocationHistory,
  fetchUserLocation,
  getPendingPing,
  getStoredLocation,
  getStoredLocationHistory,
  sendLocationPing,
} from "../lib/location";
import { useAppPreferences } from "../lib/preferences";

export interface WardStatusPatch {
  isSharing: boolean;
  isEmergency: boolean;
  lastAddress?: string;
  lastUpdatedAt?: string;
  lastLocation?: LiveLocationUpdate | null;
}

interface GuardianLiveLocationProps {
  targetUser?: LinkedProtectedUser | null;
  guardianUser?: AuthUser | null;
  autoRefresh?: boolean;
  onWardStatusChange?: (userId: string, status: WardStatusPatch) => void;
}

export default function GuardianLiveLocation({
  targetUser,
  guardianUser,
  autoRefresh = true,
  onWardStatusChange,
}: GuardianLiveLocationProps) {
  const { colors, isDark } = useAppPreferences();
  const targetUserId = targetUser?.userId;
  const targetUserName = targetUser?.userName || "Protected User";
  const targetFirstName = targetUserName.split(" ")[0] || targetUserName;

  const [location, setLocation] = useState<LiveLocationUpdate | null>(
    targetUser?.lastLocation || null
  );
  const [isSharingActive, setIsSharingActive] = useState<boolean>(
    Boolean(targetUser?.isSharing)
  );
  const [isEmergency, setIsEmergency] = useState<boolean>(
    Boolean(targetUser?.isEmergency)
  );
  const [history, setHistory] = useState<LiveLocationUpdate[]>([]);
  const [secondsAgo, setSecondsAgo] = useState(0);
  const [pingState, setPingState] = useState<
    "idle" | "sent" | "accepted" | "declined"
  >("idle");
  const [showHistory, setShowHistory] = useState(false);

  const onWardStatusChangeRef = useRef(onWardStatusChange);
  useEffect(() => {
    onWardStatusChangeRef.current = onWardStatusChange;
  }, [onWardStatusChange]);

  const targetLastLocationRef = useRef(targetUser?.lastLocation || null);
  useEffect(() => {
    targetLastLocationRef.current = targetUser?.lastLocation || null;
  }, [targetUser?.lastLocation]);

  const pingStateRef = useRef(pingState);
  const pingSentAtRef = useRef(0);
  useEffect(() => {
    pingStateRef.current = pingState;
  }, [pingState]);

  const refreshLocation = useCallback(async () => {
    if (!targetUserId) {
      setLocation(null);
      setHistory([]);
      setIsSharingActive(false);
      setIsEmergency(false);
      return;
    }

    const res = await fetchUserLocation(targetUserId);
    if (!res) return;

    const nextSharing = Boolean(res.isSharing);
    const nextEmergency = Boolean(res.hasActiveSos);
    const activeData = res.data || res.lastKnown || null;

    setIsSharingActive(nextSharing);
    setIsEmergency(nextEmergency);

    if (activeData) {
      const normalized: LiveLocationUpdate = {
        ...activeData,
        isSharing: nextSharing,
        isEmergency: nextEmergency || Boolean(activeData.isEmergency),
      };
      setLocation(normalized);
      onWardStatusChangeRef.current?.(targetUserId, {
        isSharing: nextSharing,
        isEmergency: nextEmergency || Boolean(activeData.isEmergency),
        lastAddress: normalized.address,
        lastUpdatedAt: normalized.timestamp,
        lastLocation: normalized,
      });
    } else {
      onWardStatusChangeRef.current?.(targetUserId, {
        isSharing: nextSharing,
        isEmergency: nextEmergency,
      });
    }

    if (Array.isArray(res.history)) {
      setHistory(res.history);
    }

    if (pingStateRef.current === "sent") {
      if (nextSharing || nextEmergency) {
        setPingState("accepted");
        setTimeout(() => setPingState("idle"), 3500);
      } else if (Date.now() - pingSentAtRef.current > 2500) {
        const pending = await getPendingPing(targetUserId);
        if (!pending && !nextSharing) {
          setPingState("declined");
          setTimeout(() => setPingState("idle"), 4000);
        }
      }
    }
  }, [targetUserId]);

  useEffect(() => {
    let cancelled = false;
    setLocation(targetLastLocationRef.current || null);
    setIsSharingActive(Boolean(targetUser?.isSharing));
    setIsEmergency(Boolean(targetUser?.isEmergency));
    setHistory([]);
    setShowHistory(false);
    setPingState("idle");
    setSecondsAgo(0);

    if (!targetUserId) return;

    (async () => {
      const [stored, storedHist] = await Promise.all([
        getStoredLocation(targetUserId),
        getStoredLocationHistory(targetUserId),
      ]);
      if (cancelled) return;
      if (stored && !targetLastLocationRef.current) {
        setLocation(stored);
      }
      if (storedHist.length > 0) {
        setHistory(storedHist);
      }
      await refreshLocation();
      const remoteHist = await fetchLocationHistory(targetUserId);
      if (!cancelled && remoteHist.length > 0) {
        setHistory(remoteHist);
      }
    })();

    if (!autoRefresh) {
      return () => {
        cancelled = true;
      };
    }

    const timer = setInterval(() => {
      void refreshLocation();
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [targetUserId, autoRefresh, refreshLocation]);

  useEffect(() => {
    const tick = () => {
      if (location?.timestamp) {
        const diff = Math.floor(
          (Date.now() - new Date(location.timestamp).getTime()) / 1000
        );
        setSecondsAgo(Math.max(0, diff));
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [location?.timestamp]);

  async function handleRequestPing() {
    if (!targetUserId) return;
    pingSentAtRef.current = Date.now();
    setPingState("sent");
    const res = await sendLocationPing(
      targetUserId,
      guardianUser?.name || "Guardian",
      guardianUser?.phoneNumber || ""
    );
    if (!res.ok) {
      setPingState("idle");
    }
  }

  if (!targetUser) {
    return (
      <View
        style={[
          styles.panel,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.emptyBox}>
          <Text style={styles.emptyIcon}>👥</Text>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            No Family Network Linked Yet
          </Text>
          <Text style={[styles.emptySub, { color: colors.mutedText }]}>
            Your mobile number ({guardianUser?.phoneNumber}) is not listed as a
            trusted guardian for any user yet. Ask your family member to add
            your mobile number in their &ldquo;Manage Contacts (Max 5)&rdquo;
            window.
          </Text>
        </View>
      </View>
    );
  }

  const googleMapsUrl = location
    ? `https://www.google.com/maps?q=${location.latitude},${location.longitude}`
    : "";
  const directionsUrl = location
    ? `https://www.google.com/maps/dir/?api=1&destination=${location.latitude},${location.longitude}`
    : "";
  const userPhoneRaw = location?.userPhone || targetUser.userPhone;
  const callUserUrl = userPhoneRaw
    ? `tel:${userPhoneRaw.replace(/[^0-9+]/g, "")}`
    : "";

  const tagBg = isEmergency
    ? isDark
      ? "#4A1820"
      : "#FFE5E9"
    : isSharingActive
    ? isDark
      ? "#143525"
      : "#E6F7EE"
    : colors.surfaceMuted;
  const tagText = isEmergency
    ? "#D92D3F"
    : isSharingActive
    ? isDark
      ? "#5EE19B"
      : "#1F7A4C"
    : colors.mutedText;

  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: colors.surface,
          borderColor: isEmergency ? colors.danger : colors.border,
        },
      ]}
    >
      {isEmergency && (
        <View style={styles.emergencyBanner}>
          <View style={styles.emergencyBadge}>
            <Text style={styles.emergencyBadgeText}>🚨 EMERGENCY ALERT</Text>
          </View>
          <Text style={styles.emergencyTitle}>
            SOS TRIGGERED BY {targetUserName.toUpperCase()}!
          </Text>
          <Text style={styles.emergencySub}>
            Emergency alert sent at{" "}
            {location?.timestamp
              ? new Date(location.timestamp).toLocaleTimeString()
              : "Just now"}
            . SOS route breadcrumbs are archived for 30 days.
          </Text>
          <View style={styles.emergencyActions}>
            {callUserUrl ? (
              <Pressable
                onPress={() => void Linking.openURL(callUserUrl)}
                style={[styles.emBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.emBtnText}>
                  📞 Call {targetFirstName}
                </Text>
              </Pressable>
            ) : null}
            {directionsUrl ? (
              <Pressable
                onPress={() => void Linking.openURL(directionsUrl)}
                style={[styles.emBtn, { backgroundColor: colors.darkSurface }]}
              >
                <Text style={styles.emBtnText}>🧭 Navigate</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => void Linking.openURL("tel:112")}
              style={[styles.emBtn, { backgroundColor: colors.danger }]}
            >
              <Text style={styles.emBtnText}>🛡️ 112</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Header (matching web GuardianLiveLocation) */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.text }]}>
              Live Location Monitor
            </Text>
            <View style={[styles.liveTag, { backgroundColor: tagBg }]}>
              <View style={[styles.liveTagDot, { backgroundColor: tagText }]} />
              <Text style={[styles.liveTagText, { color: tagText }]}>
                {isEmergency
                  ? "EMERGENCY BROADCAST"
                  : isSharingActive
                  ? "USER LIVE"
                  : "SHARING PAUSED"}
              </Text>
            </View>
          </View>
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>
            {isSharingActive || isEmergency
              ? `Receiving continuous real-time coordinates from ${targetUserName}.`
              : `Location will appear here in real time when ${targetUserName} enables sharing or triggers an SOS.`}
          </Text>
        </View>
      </View>

      {(isSharingActive || isEmergency) && (
        <View
          style={[
            styles.freshnessPill,
            { backgroundColor: isDark ? "#122B1E" : "#EDF9F2" },
          ]}
        >
          <View style={styles.pingDot} />
          <Text
            style={[
              styles.freshnessText,
              { color: isDark ? "#5EE19B" : "#1F7A4C" },
            ]}
          >
            {secondsAgo === 0 ? "Live ping" : `Updated ${secondsAgo}s ago`}
          </Text>
        </View>
      )}

      {(isSharingActive || isEmergency) && location ? (
        <View style={{ marginTop: 12 }}>
          {/* 4-Card Telemetry Strip (matching web) */}
          <View style={styles.telemetryGrid}>
            <View
              style={[
                styles.stripItem,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.stripLabel, { color: colors.mutedText }]}>
                CURRENT ADDRESS
              </Text>
              <Text
                style={[styles.stripVal, { color: colors.text }]}
                numberOfLines={2}
              >
                {location.address ||
                  `${location.latitude.toFixed(5)}°, ${location.longitude.toFixed(5)}°`}
              </Text>
            </View>

            <View
              style={[
                styles.stripItem,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.stripLabel, { color: colors.mutedText }]}>
                GPS PRECISION
              </Text>
              <Text style={[styles.stripVal, { color: colors.text }]}>
                ±{Math.round(location.accuracy || 10)} meters
              </Text>
            </View>

            <View
              style={[
                styles.stripItem,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.stripLabel, { color: colors.mutedText }]}>
                MOVEMENT / SPEED
              </Text>
              <Text style={[styles.stripVal, { color: colors.text }]}>
                {location.speed && location.speed > 0.5
                  ? `Moving (${(location.speed * 3.6).toFixed(1)} km/h)`
                  : "Stationary / Paused"}
              </Text>
            </View>

            <View
              style={[
                styles.stripItem,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.stripLabel, { color: colors.mutedText }]}>
                COORDINATES
              </Text>
              <Text
                style={[styles.stripVal, { color: colors.text }]}
                numberOfLines={1}
              >
                {location.latitude.toFixed(5)}°, {location.longitude.toFixed(5)}°
              </Text>
            </View>
          </View>

          <LiveLocationMap
            latitude={location.latitude}
            longitude={location.longitude}
            accuracy={location.accuracy}
            userName={targetUserName}
            isSharing={isSharingActive}
            isEmergency={isEmergency}
            height={270}
          />

          <View style={styles.actionRow}>
            {directionsUrl ? (
              <Pressable
                onPress={() => void Linking.openURL(directionsUrl)}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.btnText, { color: colors.white }]}>
                  🧭 Get Directions
                </Text>
              </Pressable>
            ) : null}
            {callUserUrl ? (
              <Pressable
                onPress={() => void Linking.openURL(callUserUrl)}
                style={[styles.darkBtn, { backgroundColor: colors.darkSurface }]}
              >
                <Text style={[styles.btnText, { color: colors.white }]}>
                  📞 Call {targetFirstName}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => void refreshLocation()}
              style={[
                styles.outlineBtn,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.outlineText, { color: colors.text }]}>
                🔄 Refresh Status
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setShowHistory((prev) => !prev)}
              style={[
                styles.outlineBtn,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.outlineText, { color: colors.text }]}>
                {showHistory
                  ? "Hide SOS History"
                  : `📜 SOS History (${history.length})`}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyIcon}>📡</Text>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Location Sharing is Currently Paused
          </Text>
          <Text style={[styles.emptySub, { color: colors.mutedText }]}>
            {targetUserName} has not enabled live location sharing or has
            temporarily paused it. Live location tracking will automatically turn
            on if an SOS emergency is triggered.
          </Text>

          <View style={styles.emptyActions}>
            <Pressable
              disabled={pingState === "sent"}
              onPress={() => void handleRequestPing()}
              style={[
                styles.pingBtn,
                {
                  backgroundColor:
                    pingState === "sent" ? colors.darkSurface : colors.primary,
                },
              ]}
            >
              <Text style={styles.btnTextWhite}>
                {pingState === "sent"
                  ? `⏳ Request Sent! Waiting for ${targetFirstName}...`
                  : pingState === "accepted"
                  ? `✓ ${targetFirstName} Accepted! Loading...`
                  : pingState === "declined"
                  ? `✕ Declined by ${targetFirstName}`
                  : `🔔 Ping ${targetFirstName} to Request Location`}
              </Text>
            </Pressable>

            <View style={styles.actionRow}>
              <Pressable
                onPress={() => void refreshLocation()}
                style={[
                  styles.outlineBtn,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.outlineText, { color: colors.text }]}>
                  🔄 Refresh Status
                </Text>
              </Pressable>

              {history.length > 0 && (
                <Pressable
                  onPress={() => setShowHistory((prev) => !prev)}
                  style={[
                    styles.outlineBtn,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.outlineText, { color: colors.text }]}>
                    {showHistory
                      ? "Hide SOS History"
                      : `📜 History (${history.length})`}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {pingState === "sent" && (
            <View
              style={[
                styles.feedbackBox,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.feedbackText, { color: colors.mutedText }]}>
                ⏳ A location request prompt has been delivered to{" "}
                {targetUserName}&apos;s dashboard. Waiting for confirmation...
              </Text>
            </View>
          )}

          {pingState === "declined" && (
            <View style={styles.feedbackErrorBox}>
              <Text style={styles.feedbackErrorText}>
                ⚠️ {targetUserName} declined the location request at this time.
              </Text>
            </View>
          )}

          {location && (
            <View
              style={[
                styles.lastKnownBox,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text
                style={[styles.lastKnownLabel, { color: colors.mutedText }]}
              >
                LAST KNOWN POSITION
              </Text>
              <Text style={[styles.lastKnownAddr, { color: colors.text }]}>
                {location.address || "Recorded location"}
              </Text>
              <Text style={[styles.lastKnownMeta, { color: colors.mutedText }]}>
                {new Date(location.timestamp).toLocaleString()} (±
                {Math.round(location.accuracy || 10)}m)
              </Text>
              {googleMapsUrl ? (
                <Pressable
                  onPress={() => void Linking.openURL(googleMapsUrl)}
                  style={styles.lastKnownLinkBtn}
                >
                  <Text
                    style={[styles.lastKnownLink, { color: colors.primary }]}
                  >
                    View Last Known Position on Google Maps ↗
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      )}

      {showHistory && history.length > 0 && (
        <View style={styles.historyPanel}>
          <Text style={[styles.historyTitle, { color: colors.text }]}>
            SOS Route Breadcrumbs — Last 30 Days ({history.length} pings)
          </Text>
          {history.slice(0, 15).map((pt, idx) => (
            <View
              key={`${pt.timestamp}_${idx}`}
              style={[
                styles.historyRow,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Text
                style={[styles.historyAddr, { color: colors.text }]}
                numberOfLines={1}
              >
                {pt.address ||
                  `${pt.latitude.toFixed(4)}°, ${pt.longitude.toFixed(4)}°`}
              </Text>
              <Text style={[styles.historyTime, { color: colors.mutedText }]}>
                {new Date(pt.timestamp).toLocaleString()} • ±
                {Math.round(pt.accuracy || 10)}m
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginTop: 14,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  emergencyBanner: {
    marginBottom: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#D92D3F",
    gap: 6,
  },
  emergencyBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#D92D3F",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  emergencyBadgeText: { fontSize: 9, fontWeight: "900", color: "#FFFFFF" },
  emergencyTitle: { fontSize: 14, fontWeight: "900", color: "#991B1B" },
  emergencySub: { fontSize: 11, color: "#7F1D1D", lineHeight: 16 },
  emergencyActions: { flexDirection: "row", gap: 6, marginTop: 4 },
  emBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.md,
    alignItems: "center",
  },
  emBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  title: { fontSize: 17, fontWeight: "900" },
  subtitle: { fontSize: 12, marginTop: 4, lineHeight: 17 },
  liveTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  liveTagDot: { width: 6, height: 6, borderRadius: 3 },
  liveTagText: { fontSize: 9, fontWeight: "900", letterSpacing: 0.4 },
  freshnessPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#2E9B62",
  },
  freshnessText: { fontSize: 11, fontWeight: "800" },
  telemetryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  stripItem: {
    width: "48.5%",
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  stripLabel: { fontSize: 9, fontWeight: "900", letterSpacing: 0.6 },
  stripVal: { fontSize: 12, fontWeight: "800", marginTop: 2 },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  primaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.md,
    alignItems: "center",
  },
  darkBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.md,
    alignItems: "center",
  },
  btnText: { fontWeight: "800", fontSize: 12 },
  btnTextWhite: { color: "#FFFFFF", fontWeight: "800", fontSize: 12 },
  outlineBtn: {
    flex: 1,
    borderWidth: 1,
    paddingVertical: 10,
    borderRadius: radius.md,
    alignItems: "center",
  },
  outlineText: { fontWeight: "800", fontSize: 12 },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 16,
    gap: 8,
  },
  emptyIcon: { fontSize: 32 },
  emptyTitle: { fontSize: 15, fontWeight: "900", textAlign: "center" },
  emptySub: {
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
    paddingHorizontal: 6,
  },
  emptyActions: { width: "100%", marginTop: 6 },
  pingBtn: {
    width: "100%",
    paddingVertical: 12,
    borderRadius: radius.md,
    alignItems: "center",
  },
  feedbackBox: {
    width: "100%",
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    marginTop: 4,
  },
  feedbackText: { fontSize: 11, lineHeight: 16, textAlign: "center" },
  feedbackErrorBox: {
    width: "100%",
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#E63950",
    marginTop: 4,
  },
  feedbackErrorText: {
    fontSize: 11,
    color: "#991B1B",
    fontWeight: "700",
    textAlign: "center",
  },
  lastKnownBox: {
    width: "100%",
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    marginTop: 8,
    gap: 3,
  },
  lastKnownLabel: { fontSize: 9, fontWeight: "900", letterSpacing: 0.7 },
  lastKnownAddr: { fontSize: 12, fontWeight: "800" },
  lastKnownMeta: { fontSize: 10 },
  lastKnownLinkBtn: { marginTop: 6 },
  lastKnownLink: { fontSize: 12, fontWeight: "800" },
  historyPanel: { marginTop: 14, gap: 6 },
  historyTitle: { fontSize: 12, fontWeight: "900", marginBottom: 2 },
  historyRow: { padding: 9, borderRadius: radius.sm },
  historyAddr: { fontSize: 12, fontWeight: "700" },
  historyTime: { fontSize: 10, marginTop: 2 },
});
