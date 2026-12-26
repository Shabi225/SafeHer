import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import LiveLocationMap from "../components/LiveLocationMap";
import ProfileModal from "../components/ProfileModal";
import { radius } from "../constants/theme";
import { useAppPreferences } from "../lib/preferences";
import {
  AuthUser,
  fetchUserProfile,
  getAuth,
  isProfileComplete,
  LiveLocationUpdate,
  logout,
  Role,
  updateVolunteerAvailability,
} from "../lib/auth";
import {
  fetchLocationHistory,
  getCurrentDeviceLocation,
} from "../lib/location";
import { getNearbyActiveSos, NearbySosAlert } from "../lib/sos";

export default function VolunteerDashboardScreen() {
  const { colors } = useAppPreferences();
  const [loading, setLoading] = useState(true);
  const [volunteer, setVolunteer] = useState<AuthUser | null>(null);
  const [availableRoles, setAvailableRoles] = useState<Role[]>(["volunteer"]);
  const [isAvailable, setIsAvailable] = useState(true);
  const [availSaving, setAvailSaving] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);

  const [alerts, setAlerts] = useState<NearbySosAlert[]>([]);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [routeHistory, setRouteHistory] = useState<LiveLocationUpdate[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const [showProfile, setShowProfile] = useState(false);
  const coordsRef = useRef<{ latitude: number; longitude: number } | null>(null);

  const loadNearby = useCallback(async () => {
    setRefreshing(true);
    try {
      const list = await getNearbyActiveSos(coordsRef.current);
      setAlerts(list);
      setSelectedAlertId((prev) =>
        prev && list.some((a) => a.alertId === prev)
          ? prev
          : list[0]?.alertId || null
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const auth = await getAuth();
      if (!auth || auth.role !== "volunteer") {
        router.replace("/login");
        return;
      }
      if (!mounted) return;
      setVolunteer(auth.user);
      setAvailableRoles(auth.availableRoles || ["volunteer"]);
      setIsAvailable(auth.user.isAvailable !== false);
      setLoading(false);

      const fresh = await fetchUserProfile(auth.user.id);
      if (mounted && fresh) {
        setVolunteer(fresh.user);
        setAvailableRoles(fresh.availableRoles || ["volunteer"]);
        if (typeof fresh.user.isAvailable === "boolean") {
          setIsAvailable(fresh.user.isAvailable);
        }
        if (!isProfileComplete(fresh.user)) setShowProfile(true);
      }

      const fix = await getCurrentDeviceLocation();
      if (mounted && fix) {
        coordsRef.current = { latitude: fix.latitude, longitude: fix.longitude };
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!volunteer || !isAvailable) {
      setAlerts([]);
      setSelectedAlertId(null);
      return;
    }
    void loadNearby();
    const timer = setInterval(() => {
      void loadNearby();
    }, 5000);
    return () => clearInterval(timer);
  }, [volunteer?.id, isAvailable, loadNearby]);

  const selectedAlert =
    alerts.find((a) => a.alertId === selectedAlertId) || alerts[0] || null;

  useEffect(() => {
    setShowHistory(false);
    setRouteHistory([]);
    if (!selectedAlert?.userId) return;
    fetchLocationHistory(selectedAlert.userId).then(setRouteHistory);
  }, [selectedAlert?.userId, selectedAlert?.alertId]);

  async function handleToggleAvailability() {
    if (!volunteer) return;
    setAvailError(null);
    if (!isProfileComplete(volunteer)) {
      setAvailError("Complete your profile first.");
      setShowProfile(true);
      return;
    }
    setAvailSaving(true);
    const res = await updateVolunteerAvailability(!isAvailable);
    setAvailSaving(false);
    if (res.success && typeof res.isAvailable === "boolean") {
      setIsAvailable(res.isAvailable);
      setVolunteer({ ...volunteer, isAvailable: res.isAvailable });
    } else {
      setAvailError(res.error || "Could not update availability.");
    }
  }

  async function handleLogout() {
    await logout();
    router.replace("/");
  }

  if (loading || !volunteer) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const firstName = volunteer.name.split(" ")[0] || volunteer.name;
  const loc = selectedAlert?.location || null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.logo, { color: colors.text }]}>
              Safe<Text style={{ color: colors.primary }}>Her</Text>
            </Text>
            <Text style={[styles.tagline, { color: colors.mutedText }]}>Volunteer dashboard</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setShowProfile(true)}
              style={[styles.profileBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={[styles.profileBtnText, { color: colors.text }]}>🤝 {firstName} ⚙️</Text>
            </Pressable>
            <Pressable
              onPress={handleLogout}
              style={[styles.logoutBtn, { backgroundColor: colors.darkSurface }]}
            >
              <Text style={[styles.logoutText, { color: colors.white }]}>Logout</Text>
            </Pressable>
          </View>
        </View>

        <Text style={[styles.title, { color: colors.text }]}>Welcome, {firstName}</Text>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          Respond to active nearby SOS alerts ({volunteer.phoneNumber}).
        </Text>

        <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>
                Status: {isAvailable ? "Available" : "Paused"}
              </Text>
              <Text style={[styles.panelSub, { color: colors.mutedText }]}>
                {isAvailable
                  ? "Receiving nearby SOS alerts every 5s."
                  : "Toggle on to start listening for nearby emergencies."}
              </Text>
            </View>
            <Pressable
              disabled={availSaving}
              onPress={handleToggleAvailability}
              style={[
                isAvailable ? styles.primarySmall : styles.darkSmall,
                { backgroundColor: isAvailable ? colors.primary : colors.darkSurface },
              ]}
            >
              <Text style={[styles.smallBtnText, { color: colors.white }]}>
                {availSaving ? "..." : isAvailable ? "Pause" : "Go Live"}
              </Text>
            </Pressable>
          </View>
          {availError && (
            <Text style={[styles.errText, { color: colors.danger }]}>⚠️ {availError}</Text>
          )}
        </View>

        {!isAvailable ? (
          <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.panelTitle, { color: colors.text }]}>Alerts Are Paused</Text>
            <Text style={[styles.panelSub, { color: colors.mutedText }]}>
              Switch your status to Available to view active nearby SOS alerts.
            </Text>
          </View>
        ) : (
          <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.panelTitle, { color: colors.text }]}>
                Active Nearby SOS ({alerts.length})
              </Text>
              <Pressable
                disabled={refreshing}
                onPress={loadNearby}
                style={[styles.darkSmall, { backgroundColor: colors.darkSurface }]}
              >
                <Text style={[styles.smallBtnText, { color: colors.white }]}>
                  {refreshing ? "..." : "Refresh"}
                </Text>
              </Pressable>
            </View>

            {alerts.length === 0 ? (
              <Text style={[styles.panelSub, { color: colors.mutedText }]}>
                No active emergencies right now. You are listening for alerts.
              </Text>
            ) : (
              <View style={{ marginTop: 10, gap: 8 }}>
                {alerts.map((a) => {
                  const active = selectedAlert?.alertId === a.alertId;
                  return (
                    <Pressable
                      key={a.alertId}
                      onPress={() => setSelectedAlertId(a.alertId)}
                      style={[
                        styles.alertCard,
                        {
                          borderColor: active ? colors.danger : colors.border,
                          backgroundColor: active ? colors.primaryLight : colors.surfaceAlt,
                        },
                      ]}
                    >
                      <Text style={[styles.alertName, { color: colors.danger }]}>
                        🚨 {a.userName}
                        {a.distanceKm !== null ? ` • ${a.distanceKm} km` : ""}
                      </Text>
                      <Text style={[styles.alertMeta, { color: colors.mutedText }]}>
                        {a.userPhone} •{" "}
                        {new Date(a.triggeredAt).toLocaleTimeString()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {isAvailable && selectedAlert && (
          <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.danger }]}>
            <Text style={[styles.panelTitle, { color: colors.danger }]}>
              {selectedAlert.userName.toUpperCase()} NEEDS HELP
            </Text>
            <Text style={[styles.panelSub, { color: colors.mutedText }]}>
              {selectedAlert.helplineDispatched
                ? `Helpline ${selectedAlert.helplineNumber} dispatched`
                : "Active SOS broadcast"}
              {selectedAlert.distanceKm !== null
                ? ` • Approx. ${selectedAlert.distanceKm} km away`
                : ""}
            </Text>

            <View style={[styles.detailBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Text style={[styles.detailRow, { color: colors.text }]}>Phone: {selectedAlert.userPhone}</Text>
              <Text style={[styles.detailRow, { color: colors.text }]}>
                Age / Occupation:{" "}
                {[
                  selectedAlert.userAge ? `Age ${selectedAlert.userAge}` : null,
                  selectedAlert.userOccupation || null,
                ]
                  .filter(Boolean)
                  .join(" • ") || "Not specified"}
              </Text>
              <Text style={[styles.detailRow, { color: colors.text }]}>
                Address: {selectedAlert.userAddress || "Not specified"}
              </Text>
              {loc && (
                <Text style={[styles.detailRow, { color: colors.text }]}>
                  Live GPS:{" "}
                  {loc.address ||
                    `${loc.latitude.toFixed(5)}°, ${loc.longitude.toFixed(5)}°`}
                </Text>
              )}
            </View>

            {loc && (
              <LiveLocationMap
                latitude={loc.latitude}
                longitude={loc.longitude}
                accuracy={loc.accuracy}
                userName={selectedAlert.userName}
                isSharing={true}
                isEmergency={true}
                height={230}
              />
            )}

            <View style={styles.actionRow}>
              <Pressable
                onPress={() =>
                  Linking.openURL(
                    `tel:${selectedAlert.userPhone.replace(/[^0-9+]/g, "")}`
                  )
                }
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.btnText, { color: colors.white }]}>📞 Call User</Text>
              </Pressable>
              {loc && (
                <Pressable
                  onPress={() =>
                    Linking.openURL(
                      `https://www.google.com/maps/dir/?api=1&destination=${loc.latitude},${loc.longitude}`
                    )
                  }
                  style={[styles.darkBtn, { backgroundColor: colors.darkSurface }]}
                >
                  <Text style={[styles.btnText, { color: colors.white }]}>🧭 Navigate</Text>
                </Pressable>
              )}
            </View>

            <View style={styles.actionRow}>
              <Pressable
                onPress={() => Linking.openURL("tel:112")}
                style={[styles.dangerBtn, { backgroundColor: colors.danger }]}
              >
                <Text style={[styles.btnText, { color: colors.white }]}>Call Police (112)</Text>
              </Pressable>
              <Pressable
                onPress={() => setShowHistory((h) => !h)}
                style={[styles.outlineBtn, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
              >
                <Text style={[styles.outlineText, { color: colors.text }]}>
                  {showHistory
                    ? "Hide Trail"
                    : `Trail (${routeHistory.length})`}
                </Text>
              </Pressable>
            </View>

            {showHistory && routeHistory.length > 0 && (
              <View style={{ marginTop: 10, gap: 6 }}>
                {routeHistory.slice(0, 15).map((pt, i) => (
                  <View key={`${pt.timestamp}_${i}`} style={[styles.histRow, { backgroundColor: colors.surfaceMuted }]}>
                    <Text style={[styles.histAddr, { color: colors.text }]} numberOfLines={1}>
                      {pt.address ||
                        `${pt.latitude.toFixed(4)}°, ${pt.longitude.toFixed(4)}°`}
                    </Text>
                    <Text style={[styles.alertMeta, { color: colors.mutedText }]}>
                      {new Date(pt.timestamp).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <ProfileModal
        visible={showProfile}
        user={volunteer}
        availableRoles={availableRoles}
        isAvailable={isAvailable}
        onToggleAvailability={handleToggleAvailability}
        onClose={() => setShowProfile(false)}
        onProfileUpdated={setVolunteer}
        onRoleSwitched={(r) => router.replace(`/${r}`)}
        onLogout={handleLogout}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  content: { padding: 20, paddingBottom: 44 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { fontSize: 22, fontWeight: "900" },
  tagline: { fontSize: 10 },
  headerActions: { flexDirection: "row", gap: 6, alignItems: "center" },
  profileBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.md, borderWidth: 1 },
  profileBtnText: { fontSize: 12, fontWeight: "800" },
  logoutBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.md },
  logoutText: { fontSize: 12, fontWeight: "800" },
  title: { fontSize: 26, fontWeight: "900", marginTop: 20 },
  subtitle: { fontSize: 13, marginTop: 4 },
  panel: { marginTop: 14, borderRadius: radius.xl, borderWidth: 1, padding: 16 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  panelTitle: { fontSize: 16, fontWeight: "900" },
  panelSub: { fontSize: 12, marginTop: 4, lineHeight: 17 },
  primarySmall: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.md },
  darkSmall: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md },
  smallBtnText: { fontSize: 12, fontWeight: "800" },
  errText: { fontSize: 12, marginTop: 8, fontWeight: "700" },
  alertCard: { padding: 12, borderRadius: radius.md, borderWidth: 1 },
  alertName: { fontSize: 14, fontWeight: "900" },
  alertMeta: { fontSize: 11, marginTop: 2 },
  detailBox: { marginTop: 12, padding: 12, borderRadius: radius.md, borderWidth: 1, gap: 5 },
  detailRow: { fontSize: 12, fontWeight: "600" },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  primaryBtn: { flex: 1, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  darkBtn: { flex: 1, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  dangerBtn: { flex: 1, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  btnText: { fontWeight: "800", fontSize: 13 },
  outlineBtn: { flex: 1, borderWidth: 1, paddingVertical: 11, borderRadius: radius.md, alignItems: "center" },
  outlineText: { fontWeight: "800", fontSize: 12 },
  histRow: { padding: 8, borderRadius: radius.sm },
  histAddr: { fontSize: 12, fontWeight: "700" },
});
