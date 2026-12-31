import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import GuardianLiveLocation, {
  WardStatusPatch,
} from "../components/GuardianLiveLocation";
import GuardiansModal from "../components/GuardiansModal";
import MediaRecordingsPanel from "../components/MediaRecordingsPanel";
import ProfileModal from "../components/ProfileModal";
import { radius } from "../constants/theme";
import { useAppPreferences } from "../lib/preferences";
import {
  AuthUser,
  fetchGuardianNetwork,
  fetchUserProfile,
  getAuth,
  isProfileComplete,
  LinkedProtectedUser,
  logout,
  Role,
} from "../lib/auth";

export default function GuardianDashboardScreen() {
  const { colors, prefs } = useAppPreferences();
  const [loading, setLoading] = useState(true);
  const [guardian, setGuardian] = useState<AuthUser | null>(null);
  const [availableRoles, setAvailableRoles] = useState<Role[]>(["guardian"]);
  const [linkedUsers, setLinkedUsers] = useState<LinkedProtectedUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [showProfile, setShowProfile] = useState(false);
  const [showNetworkModal, setShowNetworkModal] = useState(false);

  const refreshWards = useCallback(async (phoneNumber: string) => {
    setRefreshing(true);
    try {
      const users = await fetchGuardianNetwork(phoneNumber);
      setLinkedUsers(users);
      if (users.length > 0) {
        setSelectedUserId((prev) =>
          prev && users.some((u) => u.userId === prev) ? prev : users[0].userId
        );
      } else {
        setSelectedUserId(null);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Immediately update ward cards when GuardianLiveLocation detects sharing/SOS changes
  const handleWardStatusChange = useCallback(
    (userId: string, status: WardStatusPatch) => {
      setLinkedUsers((prev) => {
        let changed = false;
        const next = prev.map((w) => {
          if (w.userId !== userId) return w;
          const nextAddress = status.lastAddress ?? w.lastAddress;
          const nextUpdatedAt = status.lastUpdatedAt ?? w.lastUpdatedAt;
          if (
            Boolean(w.isSharing) === status.isSharing &&
            Boolean(w.isEmergency) === status.isEmergency &&
            w.lastAddress === nextAddress &&
            w.lastUpdatedAt === nextUpdatedAt
          ) {
            return w;
          }
          changed = true;
          return {
            ...w,
            isSharing: status.isSharing,
            isEmergency: status.isEmergency,
            lastAddress: nextAddress,
            lastUpdatedAt: nextUpdatedAt,
            ...(status.lastLocation !== undefined
              ? { lastLocation: status.lastLocation }
              : {}),
          };
        });
        return changed ? next : prev;
      });
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    (async () => {
      const auth = await getAuth();
      if (!auth || auth.role !== "guardian") {
        router.replace("/login");
        return;
      }
      if (!mounted) return;
      setGuardian(auth.user);
      setAvailableRoles(auth.availableRoles || ["guardian"]);
      if (auth.linkedUsers?.length) {
        setLinkedUsers(auth.linkedUsers);
        setSelectedUserId(auth.linkedUsers[0].userId);
      }
      setLoading(false);

      const fresh = await fetchUserProfile(auth.user.id);
      if (mounted && fresh) {
        setGuardian(fresh.user);
        setAvailableRoles(fresh.availableRoles || ["guardian"]);
        if (!isProfileComplete(fresh.user)) setShowProfile(true);
      }

      await refreshWards(auth.user.phoneNumber);
      timer = setInterval(() => {
        void refreshWards(auth.user.phoneNumber);
      }, 10000);
    })();

    return () => {
      mounted = false;
      if (timer) clearInterval(timer);
    };
  }, [refreshWards]);

  async function handleLogout() {
    await logout();
    router.replace("/");
  }

  if (loading || !guardian) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const selectedWard =
    linkedUsers.find((u) => u.userId === selectedUserId) ||
    linkedUsers[0] ||
    null;
  const firstName = guardian.name.split(" ")[0] || guardian.name;
  const otherEmergencyWards = linkedUsers.filter(
    (u) => u.isEmergency && u.userId !== selectedWard?.userId
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.logo, { color: colors.text }]}>
              Safe<Text style={{ color: colors.primary }}>Her</Text>
            </Text>
            <Text style={[styles.tagline, { color: colors.mutedText }]}>
              Guardian dashboard
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setShowProfile(true)}
              style={[
                styles.profileBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.profileBtnText, { color: colors.text }]}>
                🛡️ {firstName} ⚙️
              </Text>
            </Pressable>
            <Pressable
              onPress={handleLogout}
              style={[styles.logoutBtn, { backgroundColor: colors.darkSurface }]}
            >
              <Text style={[styles.logoutText, { color: colors.white }]}>
                Logout
              </Text>
            </Pressable>
          </View>
        </View>

        <Text style={[styles.title, { color: colors.text }]}>
          Guardian Dashboard
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          Monitor linked family members, live GPS, SOS alerts &amp; recordings.
        </Text>

        {!isProfileComplete(guardian) && (
          <Pressable
            onPress={() => setShowProfile(true)}
            style={styles.warnBanner}
          >
            <Text style={styles.warnTitle}>Complete Your Guardian Profile</Text>
            <Text style={styles.warnSub}>
              Tap here to add Name, Age, Occupation, and Address before using
              SafeHer services.
            </Text>
          </Pressable>
        )}

        {otherEmergencyWards.length > 0 && (
          <View style={styles.emergencyBanner}>
            <Text style={styles.emergencyTitle}>
              🚨 Active SOS:{" "}
              {otherEmergencyWards.map((w) => w.userName).join(", ")}
            </Text>
            <Pressable
              onPress={() => setSelectedUserId(otherEmergencyWards[0].userId)}
              style={styles.emergencyBtn}
            >
              <Text style={styles.emergencyBtnText}>
                Switch to {otherEmergencyWards[0].userName.split(" ")[0]}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Monitored Wards Switcher */}
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <Text style={[styles.panelTitle, { color: colors.text }]}>
              Monitored Wards ({linkedUsers.length})
            </Text>
            <Pressable
              disabled={refreshing}
              onPress={() => void refreshWards(guardian.phoneNumber)}
              style={[
                styles.smallDarkBtn,
                { backgroundColor: colors.darkSurface },
              ]}
            >
              <Text style={[styles.smallDarkBtnText, { color: colors.white }]}>
                {refreshing ? "..." : "🔄 Refresh"}
              </Text>
            </Pressable>
          </View>

          {linkedUsers.length === 0 ? (
            <Text style={[styles.panelSub, { color: colors.mutedText }]}>
              No users have added {guardian.phoneNumber} as a guardian yet.
            </Text>
          ) : (
            <View style={{ marginTop: 10, gap: 8 }}>
              {linkedUsers.map((w) => {
                const active = selectedWard?.userId === w.userId;
                return (
                  <Pressable
                    key={w.userId}
                    onPress={() => setSelectedUserId(w.userId)}
                    style={[
                      styles.wardCard,
                      {
                        backgroundColor: active
                          ? colors.primaryLight
                          : colors.surfaceAlt,
                        borderColor: w.isEmergency
                          ? colors.danger
                          : active
                          ? colors.primary
                          : colors.border,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={[styles.wardName, { color: colors.text }]}>
                        👤 {w.userName} ({w.relationship})
                      </Text>
                      <Text
                        style={[
                          styles.pill,
                          w.isEmergency
                            ? {
                                backgroundColor: colors.danger,
                                color: colors.white,
                              }
                            : w.isSharing
                            ? {
                                backgroundColor: colors.success,
                                color: colors.white,
                              }
                            : {
                                backgroundColor: colors.surfaceMuted,
                                color: colors.text,
                              },
                        ]}
                      >
                        {w.isEmergency
                          ? "SOS"
                          : w.isSharing
                          ? "LIVE"
                          : "PAUSED"}
                      </Text>
                    </View>
                    <Text style={[styles.wardMeta, { color: colors.mutedText }]}>
                      {w.userPhone}
                    </Text>
                    {w.lastAddress ? (
                      <Text
                        style={[styles.wardMeta, { color: colors.mutedText }]}
                        numberOfLines={1}
                      >
                        📌 {w.lastAddress}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Protection / Monitoring Status Card (matching web) */}
        <View
          style={[
            styles.protectedCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={styles.protectedIcon}>🛡️</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.protectedTitle, { color: colors.text }]}>
              {selectedWard
                ? `Monitoring: ${selectedWard.userName} (${selectedWard.relationship})`
                : "Network Status: Waiting for Family Link"}
            </Text>
            <Text style={[styles.protectedSub, { color: colors.mutedText }]}>
              {selectedWard
                ? `Linked to ${selectedWard.userName} (${selectedWard.userPhone}) • ${
                    selectedWard.isEmergency
                      ? "Emergency SOS broadcast active!"
                      : selectedWard.isSharing
                      ? "Receiving real-time GPS location."
                      : "Location sharing currently paused."
                  }`
                : `Logged in as ${guardian.name} (${guardian.phoneNumber}). Ask your family member to add your number in Manage Contacts.`}
            </Text>
          </View>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: selectedWard?.isEmergency
                  ? "#D92D3F"
                  : selectedWard?.isSharing
                  ? "#2E9B62"
                  : "#A1A1AA",
              },
            ]}
          />
        </View>

        {/* Full Live Location Monitor (matching web GuardianLiveLocation) */}
        <GuardianLiveLocation
          key={selectedWard?.userId || "no-ward"}
          targetUser={selectedWard}
          guardianUser={guardian}
          autoRefresh={prefs.autoRefreshStream}
          onWardStatusChange={handleWardStatusChange}
        />

        {/* Safety Status & Activity Panel (matching web) */}
        <View
          style={[
            styles.panel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.panelTitle, { color: colors.text }]}>
            Safety Status &amp; Activity
          </Text>
          <Text style={[styles.panelSub, { color: colors.mutedText }]}>
            Emergency telemetry and confirmation history.
          </Text>

          <View style={[styles.alertItem, { borderColor: colors.border }]}>
            <View
              style={[
                styles.alertDot,
                {
                  backgroundColor: selectedWard
                    ? selectedWard.isEmergency
                      ? "#D92D3F"
                      : "#2E9B62"
                    : "#A1A1AA",
                },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.alertTitle, { color: colors.text }]}>
                {selectedWard
                  ? selectedWard.isEmergency
                    ? `🚨 SOS Active for ${selectedWard.userName}`
                    : selectedWard.isSharing
                    ? `Live GPS Active for ${selectedWard.userName}`
                    : `Guardian Link Active (${selectedWard.userName})`
                  : "Guardian Link Pending"}
              </Text>
              <Text style={[styles.alertDesc, { color: colors.mutedText }]}>
                {selectedWard
                  ? selectedWard.lastAddress
                    ? `Latest position: ${selectedWard.lastAddress}`
                    : `Monitoring ${selectedWard.userName}'s family network.`
                  : "Waiting for a protected user to list your phone number."}
              </Text>
            </View>
          </View>

          <View style={[styles.alertItem, { borderColor: colors.border }]}>
            <View style={[styles.alertDot, { backgroundColor: "#2E9B62" }]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.alertTitle, { color: colors.text }]}>
                1-Month SOS Location Retention
              </Text>
              <Text style={[styles.alertDesc, { color: colors.mutedText }]}>
                SOS route breadcrumbs are retained for 30 days, then
                auto-deleted.
              </Text>
            </View>
          </View>

          <View style={[styles.alertItem, { borderColor: colors.border }]}>
            <View
              style={[
                styles.alertDot,
                {
                  backgroundColor: selectedWard?.isSharing
                    ? "#2E9B62"
                    : "#A1A1AA",
                },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.alertTitle, { color: colors.text }]}>
                Ward Telemetry &amp; Multi-Ward Sync
              </Text>
              <Text style={[styles.alertDesc, { color: colors.mutedText }]}>
                {linkedUsers.length > 0
                  ? `Tracking ${
                      linkedUsers.filter((w) => w.isSharing).length
                    } live of ${linkedUsers.length} registered ward${
                      linkedUsers.length > 1 ? "s" : ""
                    }.`
                  : "User device telemetry will appear once linked."}
              </Text>
            </View>
          </View>
        </View>

        {selectedWard && (
          <>
            <MediaRecordingsPanel
              userId={selectedWard.userId}
              title={`SOS Audio & Video (${selectedWard.userName.split(" ")[0]})`}
              subtitle="Recordings from ward's device, newest first (30-day retention)."
              pollMs={5000}
            />

            <View
              style={[
                styles.panel,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.panelTitle, { color: colors.text }]}>
                Guardian Actions
              </Text>
              <View style={{ gap: 8, marginTop: 10 }}>
                <Pressable
                  onPress={() => setShowNetworkModal(true)}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={[styles.btnText, { color: colors.white }]}>
                    👥 Manage {selectedWard.userName.split(" ")[0]}&apos;s Family
                    Network (Max 5)
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert(
                      "Request Sent",
                      `Safe arrival request sent to ${selectedWard.userName}.`
                    )
                  }
                  style={[styles.darkBtn, { backgroundColor: colors.darkSurface }]}
                >
                  <Text style={[styles.btnText, { color: colors.white }]}>
                    Request Safe Arrival Confirmation
                  </Text>
                </Pressable>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {selectedWard && (
        <GuardiansModal
          visible={showNetworkModal}
          userId={selectedWard.userId}
          onClose={() => {
            setShowNetworkModal(false);
            void refreshWards(guardian.phoneNumber);
          }}
        />
      )}

      <ProfileModal
        visible={showProfile}
        user={guardian}
        availableRoles={availableRoles}
        onClose={() => setShowProfile(false)}
        onProfileUpdated={setGuardian}
        onRoleSwitched={(r) => router.replace(`/${r}`)}
        onLogout={handleLogout}
        targetWardName={selectedWard?.userName}
        onOpenGuardians={
          selectedWard ? () => setShowNetworkModal(true) : undefined
        }
        guardiansSummary={
          selectedWard
            ? `Co-guardians who also receive ${selectedWard.userName.split(" ")[0]}'s alerts`
            : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  content: { padding: 20, paddingBottom: 44 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  logo: { fontSize: 22, fontWeight: "900" },
  tagline: { fontSize: 10 },
  headerActions: { flexDirection: "row", gap: 6, alignItems: "center" },
  profileBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  profileBtnText: { fontSize: 12, fontWeight: "800" },
  logoutBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
  },
  logoutText: { fontSize: 12, fontWeight: "800" },
  title: { fontSize: 26, fontWeight: "900", marginTop: 20 },
  subtitle: { fontSize: 13, marginTop: 4 },
  warnBanner: {
    marginTop: 14,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: "#FFF7E6",
    borderWidth: 1,
    borderColor: "#F5D08A",
  },
  warnTitle: { fontSize: 13, fontWeight: "800", color: "#7C5200" },
  warnSub: { fontSize: 11, color: "#7C5200", marginTop: 3 },
  emergencyBanner: {
    marginTop: 14,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#D92D3F",
    gap: 8,
  },
  emergencyTitle: { fontSize: 14, fontWeight: "900", color: "#D92D3F" },
  emergencyBtn: {
    alignSelf: "flex-start",
    backgroundColor: "#D92D3F",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  emergencyBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 12 },
  panel: { marginTop: 14, borderRadius: radius.xl, borderWidth: 1, padding: 16 },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  panelTitle: { fontSize: 16, fontWeight: "900", flex: 1 },
  panelSub: { fontSize: 12, marginTop: 6, lineHeight: 17 },
  smallDarkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  smallDarkBtnText: { fontSize: 11, fontWeight: "700" },
  wardCard: { padding: 12, borderRadius: radius.md, borderWidth: 1, gap: 3 },
  wardName: { fontSize: 13, fontWeight: "800", flex: 1 },
  wardMeta: { fontSize: 11 },
  pill: {
    fontSize: 10,
    fontWeight: "900",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
  },
  protectedCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  protectedIcon: { fontSize: 22 },
  protectedTitle: { fontSize: 13, fontWeight: "900" },
  protectedSub: { fontSize: 11, marginTop: 2, lineHeight: 16 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  alertItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingTop: 12,
    marginTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  alertDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
  alertTitle: { fontSize: 13, fontWeight: "800" },
  alertDesc: { fontSize: 11, marginTop: 2, lineHeight: 16 },
  primaryBtn: { paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  darkBtn: { paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  btnText: { fontWeight: "800", fontSize: 13 },
});
