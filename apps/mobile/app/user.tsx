import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import GuardiansModal from "../components/GuardiansModal";
import MediaRecordingsPanel from "../components/MediaRecordingsPanel";
import ProfileModal from "../components/ProfileModal";
import UserLiveLocation from "../components/UserLiveLocation";
import VideoRecorderModal from "../components/VideoRecorderModal";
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
} from "../lib/auth";
import { getCurrentDeviceLocation } from "../lib/location";
import { uploadMediaFile } from "../lib/media";
import {
  cancelSos,
  dispatchHelpline,
  getActiveSos,
  triggerSos,
} from "../lib/sos";

export default function UserDashboardScreen() {
  const { colors, prefs } = useAppPreferences();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [availableRoles, setAvailableRoles] = useState<Role[]>(["user"]);

  const [isSosActive, setIsSosActive] = useState(false);
  const [sosCountdown, setSosCountdown] = useState(15);
  const [helplineDispatched, setHelplineDispatched] = useState(false);

  const [isSharing, setIsSharing] = useState(true);
  const [guardiansRefreshKey, setGuardiansRefreshKey] = useState(0);

  const [showGuardians, setShowGuardians] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [showRecordings, setShowRecordings] = useState(false);
  const [recordingsRefreshKey, setRecordingsRefreshKey] = useState(0);

  const [audioStatus, setAudioStatus] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const audioState = useAudioRecorderState(audioRecorder, 500);

  const scrollRef = useRef<ScrollView | null>(null);
  const liveLocationYRef = useRef(0);
  const sosTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const userRef = useRef<AuthUser | null>(null);
  const lastLocRef = useRef<LiveLocationUpdate | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const auth = await getAuth();
      if (!auth || auth.role !== "user") {
        router.replace("/login");
        return;
      }
      if (!mounted) return;
      setUser(auth.user);
      setAvailableRoles(auth.availableRoles || ["user"]);
      setLoading(false);

      const fresh = await fetchUserProfile(auth.user.id);
      if (mounted && fresh) {
        setUser(fresh.user);
        setAvailableRoles(fresh.availableRoles || ["user"]);
        if (!isProfileComplete(fresh.user)) setShowProfile(true);
      }

      const active = await getActiveSos(auth.user.id);
      if (mounted && active.hasActiveSos) {
        setIsSosActive(true);
        setIsSharing(true);
        if (active.alert?.helplineDispatched) setHelplineDispatched(true);
      }
    })();

    return () => {
      mounted = false;
      if (sosTimerRef.current) clearInterval(sosTimerRef.current);
    };
  }, []);

  const handleLocationChange = useCallback((loc: LiveLocationUpdate) => {
    lastLocRef.current = loc;
  }, []);

  const scrollToLiveLocation = useCallback(() => {
    scrollRef.current?.scrollTo({
      y: Math.max(0, liveLocationYRef.current - 12),
      animated: true,
    });
  }, []);

  const performHelplineDispatch = useCallback(async () => {
    setHelplineDispatched(true);
    const currentUser = userRef.current;
    if (!currentUser) return;
    const loc = lastLocRef.current;
    await dispatchHelpline({
      userId: currentUser.id,
      helplineNumber: "112",
      latitude: loc?.latitude,
      longitude: loc?.longitude,
      address: loc?.address,
    });
    Linking.openURL("tel:112").catch(() => {});
  }, []);

  // 15-second SOS countdown timer
  useEffect(() => {
    if (!isSosActive) {
      if (sosTimerRef.current) {
        clearInterval(sosTimerRef.current);
        sosTimerRef.current = null;
      }
      setSosCountdown(15);
      setHelplineDispatched(false);
      return;
    }

    if (helplineDispatched) return;

    setSosCountdown(15);
    sosTimerRef.current = setInterval(() => {
      setSosCountdown((prev) => {
        if (prev <= 1) {
          if (sosTimerRef.current) {
            clearInterval(sosTimerRef.current);
            sosTimerRef.current = null;
          }
          void performHelplineDispatch();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (sosTimerRef.current) {
        clearInterval(sosTimerRef.current);
        sosTimerRef.current = null;
      }
    };
  }, [isSosActive, helplineDispatched, performHelplineDispatch]);

  async function startAudioRecording() {
    setAudioStatus(null);
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setAudioStatus("Microphone permission denied.");
      return;
    }
    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setAudioStatus("Recording audio...");
    } catch (err: any) {
      setAudioStatus(err?.message || "Could not start audio recording.");
    }
  }

  async function stopAndUploadAudio() {
    if (!user) return;
    try {
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      const uri = audioRecorder.uri;
      if (!uri) {
        setAudioStatus("No audio file captured.");
        return;
      }
      setUploadingAudio(true);
      setAudioStatus("Uploading audio evidence...");
      const up = await uploadMediaFile({
        userId: user.id,
        kind: "audio",
        fileUri: uri,
      });
      setUploadingAudio(false);
      if (up.success) {
        setAudioStatus("Audio saved & uploaded.");
        setRecordingsRefreshKey((k) => k + 1);
      } else {
        setAudioStatus(up.error || "Audio upload failed.");
      }
    } catch (err: any) {
      setUploadingAudio(false);
      setAudioStatus(err?.message || "Failed to stop/upload audio.");
    }
  }

  async function handleSosTrigger() {
    if (!user) return;
    if (!isProfileComplete(user)) {
      setShowProfile(true);
      return;
    }
    setIsSosActive(true);
    if (prefs.autoShareSos) {
      setIsSharing(true);
    }
    setHelplineDispatched(false);

    if (!audioState.isRecording) {
      void startAudioRecording();
    }

    const fix = prefs.autoShareSos ? await getCurrentDeviceLocation() : null;
    const coords = fix || lastLocRef.current;

    await triggerSos({
      userId: user.id,
      userName: user.name,
      userPhone: user.phoneNumber,
      latitude: coords?.latitude,
      longitude: coords?.longitude,
      address: coords?.address,
    });

    scrollToLiveLocation();
  }

  async function handleCancelSos() {
    if (!user) return;
    setIsSosActive(false);
    setHelplineDispatched(false);
    if (sosTimerRef.current) {
      clearInterval(sosTimerRef.current);
      sosTimerRef.current = null;
    }
    if (audioState.isRecording) {
      void stopAndUploadAudio();
    }
    await cancelSos(user.id);
  }

  async function handleLogout() {
    if (sosTimerRef.current) clearInterval(sosTimerRef.current);
    await logout();
    router.replace("/");
  }

  if (loading || !user) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const firstName = user.name.split(" ")[0] || user.name;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.logo, { color: colors.text }]}>
              Safe<Text style={{ color: colors.primary }}>Her</Text>
            </Text>
            <Text style={[styles.tagline, { color: colors.mutedText }]}>
              {user.phoneNumber}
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
                👤 {firstName} ⚙️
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
          Welcome back, {firstName}
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          Your personal safety network ({user.phoneNumber}) is ready.
        </Text>

        {!isProfileComplete(user) && (
          <Pressable
            onPress={() => setShowProfile(true)}
            style={styles.warnBanner}
          >
            <Text style={styles.warnTitle}>Complete Your Profile Required</Text>
            <Text style={styles.warnSub}>
              Tap here to add Name, Age, Occupation, and Address before using
              SOS, Live Location, or Guardian services.
            </Text>
          </Pressable>
        )}

        {/* Protection Status Banner (matching web) */}
        <View
          style={[
            styles.protectedCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={styles.protectedIcon}>🛡️</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.protectedTitle, { color: colors.text }]}>
              You&apos;re protected
            </Text>
            <Text style={[styles.protectedSub, { color: colors.mutedText }]}>
              Your family safety network &amp; SOS audit trail are active.
            </Text>
          </View>
          <View style={styles.statusDot} />
        </View>

        {/* SOS Area */}
        <View style={styles.sosSection}>
          <Text style={styles.eyebrow}>EMERGENCY</Text>
          {isSosActive ? (
            <>
              <Pressable
                onPress={handleCancelSos}
                style={[styles.sosBtn, styles.sosActive]}
              >
                <Text style={styles.sosText}>SOS</Text>
                <Text style={styles.sosSub}>TAP TO CANCEL</Text>
              </Pressable>
              <View style={styles.sosCallout}>
                <Text style={styles.sosCalloutTitle}>
                  {helplineDispatched
                    ? "📞 Emergency Helpline (112) Dispatched"
                    : `🚨 SOS Broadcasting • Calling 112 in ${sosCountdown}s`}
                </Text>
                <View style={styles.sosQuickRow}>
                  <Pressable
                    onPress={() => Linking.openURL("tel:112")}
                    style={styles.helplineBtn}
                  >
                    <Text style={styles.helplineText}>Call 112</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => Linking.openURL("tel:1091")}
                    style={[
                      styles.helplineBtn,
                      { backgroundColor: colors.darkSurface },
                    ]}
                  >
                    <Text style={styles.helplineText}>Helpline 1091</Text>
                  </Pressable>
                </View>
                <Pressable onPress={handleCancelSos} style={styles.cancelBtn}>
                  <Text style={styles.cancelText}>
                    False Alarm / Cancel SOS
                  </Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Pressable onPress={handleSosTrigger} style={styles.sosBtn}>
                <Text style={styles.sosText}>SOS</Text>
                <Text style={styles.sosSub}>TAP TO SEND ALERT</Text>
              </Pressable>
              <Text style={[styles.sosNote, { color: colors.mutedText }]}>
                Alerts guardians &amp; nearby volunteers, records audio, shares
                live GPS, and auto-calls 112 after 15s.
              </Text>
            </>
          )}
        </View>

        {(audioState.isRecording || uploadingAudio || audioStatus) && (
          <View style={styles.statusBanner}>
            {uploadingAudio && (
              <ActivityIndicator size="small" color={colors.primary} />
            )}
            <Text style={styles.statusBannerText}>
              {audioState.isRecording
                ? `🎙️ Recording audio (${Math.floor(
                    audioState.durationMillis / 1000
                  )}s)`
                : audioStatus}
            </Text>
          </View>
        )}

        {/* Safety Tools */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Safety Tools
        </Text>
        <View style={styles.grid}>
          <Pressable
            onPress={scrollToLiveLocation}
            style={[
              styles.toolCard,
              {
                backgroundColor: isSharing
                  ? colors.primaryLight
                  : colors.surface,
                borderColor: isSharing ? colors.primary : colors.border,
              },
            ]}
          >
            <Text style={styles.toolIcon}>📍</Text>
            <Text style={[styles.toolTitle, { color: colors.text }]}>
              Location
            </Text>
            <Text style={[styles.toolDesc, { color: colors.mutedText }]}>
              {isSharing
                ? "Live GPS • Sharing ON"
                : "Paused • Tap to view"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              if (audioState.isRecording) {
                void stopAndUploadAudio();
              } else {
                void startAudioRecording();
              }
            }}
            style={[
              styles.toolCard,
              {
                backgroundColor: audioState.isRecording
                  ? colors.primaryLight
                  : colors.surface,
                borderColor: audioState.isRecording
                  ? colors.primary
                  : colors.border,
              },
            ]}
          >
            <Text style={styles.toolIcon}>🎙️</Text>
            <Text style={[styles.toolTitle, { color: colors.text }]}>
              {audioState.isRecording ? "Stop Audio" : "Audio"}
            </Text>
            <Text style={[styles.toolDesc, { color: colors.mutedText }]}>
              {audioState.isRecording
                ? `${Math.floor(audioState.durationMillis / 1000)}s • Tap to save`
                : "Record audio evidence"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              if (!isProfileComplete(user)) {
                setShowProfile(true);
                return;
              }
              setShowVideoModal(true);
            }}
            style={[
              styles.toolCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={styles.toolIcon}>🎥</Text>
            <Text style={[styles.toolTitle, { color: colors.text }]}>Video</Text>
            <Text style={[styles.toolDesc, { color: colors.mutedText }]}>
              Record video evidence
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              if (!isProfileComplete(user)) {
                setShowProfile(true);
                return;
              }
              setShowGuardians(true);
            }}
            style={[
              styles.toolCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={styles.toolIcon}>👥</Text>
            <Text style={[styles.toolTitle, { color: colors.text }]}>
              Guardians
            </Text>
            <Text style={[styles.toolDesc, { color: colors.mutedText }]}>
              Trusted contacts (Max 5)
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => setShowRecordings((v) => !v)}
          style={[
            showRecordings ? styles.darkActionBtn : styles.primaryActionBtn,
            {
              backgroundColor: showRecordings
                ? colors.darkSurface
                : colors.primary,
            },
          ]}
        >
          <Text style={[styles.actionBtnText, { color: colors.white }]}>
            {showRecordings ? "Hide My Recordings" : "🎬 View My Recordings"}
          </Text>
        </Pressable>

        {showRecordings && (
          <MediaRecordingsPanel
            userId={user.id}
            refreshSignal={recordingsRefreshKey}
            pollMs={audioState.isRecording ? 4000 : 10000}
            onClose={() => setShowRecordings(false)}
          />
        )}

        {/* Full Live Location Tracking Interface (matching web UserLiveLocation) */}
        <View
          onLayout={(e) => {
            liveLocationYRef.current = e.nativeEvent.layout.y;
          }}
        >
          <UserLiveLocation
            user={user}
            isSosTriggered={isSosActive}
            guardiansRefreshKey={guardiansRefreshKey}
            onOpenGuardianModal={() => {
              if (!isProfileComplete(user)) {
                setShowProfile(true);
                return;
              }
              setShowGuardians(true);
            }}
            onRequireProfile={() => setShowProfile(true)}
            onLocationChange={handleLocationChange}
            onSharingChange={setIsSharing}
          />
        </View>

        {/* Safety Tip Card (matching web) */}
        <View
          style={[
            styles.tipCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={styles.tipIcon}>💡</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.tipTitle, { color: colors.text }]}>
              Safety tip
            </Text>
            <Text style={[styles.tipSub, { color: colors.mutedText }]}>
              Keep your trusted guardians updated (up to 5 contacts). In an
              emergency, SOS alerts and location breadcrumbs are stored securely
              for up to 1 month, and emergency services (112) are contacted
              automatically after 15 seconds.
            </Text>
          </View>
        </View>
      </ScrollView>

      <GuardiansModal
        visible={showGuardians}
        userId={user.id}
        onClose={() => {
          setShowGuardians(false);
          setGuardiansRefreshKey((k) => k + 1);
        }}
      />

      <VideoRecorderModal
        visible={showVideoModal}
        userId={user.id}
        onClose={() => setShowVideoModal(false)}
        onUploaded={() => {
          setRecordingsRefreshKey((k) => k + 1);
          Alert.alert("Saved", "Video evidence uploaded successfully.");
        }}
      />

      <ProfileModal
        visible={showProfile}
        user={user}
        availableRoles={availableRoles}
        onClose={() => setShowProfile(false)}
        onProfileUpdated={setUser}
        onRoleSwitched={(r) => router.replace(`/${r}`)}
        onLogout={handleLogout}
        onOpenGuardians={() => setShowGuardians(true)}
        guardiansSummary={`${user.guardians?.length || 0} of 5 trusted contacts active`}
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
  protectedTitle: { fontSize: 14, fontWeight: "900" },
  protectedSub: { fontSize: 11, marginTop: 2, lineHeight: 16 },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#2E9B62",
  },
  sosSection: { alignItems: "center", marginTop: 24 },
  eyebrow: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.5,
    color: "#E63950",
    marginBottom: 10,
  },
  sosBtn: {
    width: 176,
    height: 176,
    borderRadius: 88,
    backgroundColor: "#E63950",
    justifyContent: "center",
    alignItems: "center",
    elevation: 8,
  },
  sosActive: {
    backgroundColor: "#D92D3F",
    borderWidth: 6,
    borderColor: "#FFCDD3",
  },
  sosText: { color: "#FFFFFF", fontSize: 44, fontWeight: "900", letterSpacing: 3 },
  sosSub: { color: "#FFFFFF", fontSize: 9, fontWeight: "800", marginTop: 4 },
  sosNote: {
    fontSize: 12,
    textAlign: "center",
    marginTop: 12,
    lineHeight: 17,
  },
  sosCallout: {
    width: "100%",
    marginTop: 16,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#D92D3F",
  },
  sosCalloutTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#D92D3F",
    textAlign: "center",
  },
  sosQuickRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  helplineBtn: {
    flex: 1,
    backgroundColor: "#D92D3F",
    paddingVertical: 11,
    borderRadius: radius.md,
    alignItems: "center",
  },
  helplineText: { color: "#FFFFFF", fontWeight: "800", fontSize: 12 },
  cancelBtn: {
    marginTop: 10,
    paddingVertical: 11,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "#D92D3F",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  cancelText: { color: "#D92D3F", fontWeight: "900", fontSize: 12 },
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E63950",
  },
  statusBannerText: { fontSize: 12, fontWeight: "800", color: "#17171C" },
  sectionTitle: { fontSize: 18, fontWeight: "900", marginTop: 26, marginBottom: 12 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  toolCard: { width: "48%", borderRadius: radius.lg, borderWidth: 1, padding: 14 },
  toolIcon: { fontSize: 22, marginBottom: 6 },
  toolTitle: { fontSize: 14, fontWeight: "900" },
  toolDesc: { fontSize: 11, marginTop: 3 },
  primaryActionBtn: {
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: radius.md,
    alignItems: "center",
  },
  darkActionBtn: {
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: radius.md,
    alignItems: "center",
  },
  actionBtnText: { fontWeight: "900", fontSize: 14 },
  tipCard: {
    marginTop: 16,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  tipIcon: { fontSize: 18 },
  tipTitle: { fontSize: 13, fontWeight: "900" },
  tipSub: { fontSize: 11, marginTop: 3, lineHeight: 16 },
});
