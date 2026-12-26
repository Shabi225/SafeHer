import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { radius, ThemeMode } from "../constants/theme";
import { loadCustomApiUrl, saveCustomApiUrl } from "../lib/api";
import {
  AuthUser,
  enableRole,
  isProfileComplete,
  Role,
  switchRole,
  updateUserProfile,
} from "../lib/auth";
import { useAppPreferences } from "../lib/preferences";

interface Props {
  visible: boolean;
  user: AuthUser;
  availableRoles: Role[];
  onClose: () => void;
  onProfileUpdated: (user: AuthUser) => void;
  onRoleSwitched: (role: Role) => void;
  onLogout: () => void;
  // Optional role-specific props to match web profile settings modals
  isAvailable?: boolean;
  onToggleAvailability?: () => void;
  onOpenGuardians?: () => void;
  guardiansSummary?: string;
  targetWardName?: string;
  extraContent?: React.ReactNode;
}

const ALL_ROLES: Role[] = ["user", "guardian", "volunteer"];

function ToggleRow({
  title,
  description,
  value,
  onValueChange,
  colors,
  disabled,
}: {
  title: string;
  description: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  colors: ReturnType<typeof useAppPreferences>["colors"];
  disabled?: boolean;
}) {
  return (
    <View
      style={[
        styles.prefRow,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[styles.prefTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.prefDesc, { color: colors.mutedText }]}>
          {description}
        </Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.white}
      />
    </View>
  );
}

export default function ProfileModal({
  visible,
  user,
  availableRoles,
  onClose,
  onProfileUpdated,
  onRoleSwitched,
  onLogout,
  isAvailable = true,
  onToggleAvailability,
  onOpenGuardians,
  guardiansSummary,
  targetWardName,
  extraContent,
}: Props) {
  const { theme, setTheme, colors, prefs, setPref } = useAppPreferences();

  const [name, setName] = useState(user.name || "");
  const [age, setAge] = useState(user.age ? String(user.age) : "");
  const [occupation, setOccupation] = useState(user.occupation || "");
  const [address, setAddress] = useState(user.address || "");
  const [serverUrl, setServerUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [roleBusy, setRoleBusy] = useState<Role | null>(null);
  const [roles, setRoles] = useState<Role[]>(availableRoles);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (visible) {
      setName(user.name || "");
      setAge(user.age ? String(user.age) : "");
      setOccupation(user.occupation || "");
      setAddress(user.address || "");
      setRoles(availableRoles);
      setMessage(null);
      loadCustomApiUrl().then(setServerUrl);
    }
  }, [visible, user, availableRoles]);

  async function handleSave() {
    setMessage(null);
    const trimmedName = name.trim();
    const trimmedOcc = occupation.trim();
    const trimmedAddr = address.trim();
    const numAge = Number(age.trim());

    if (!trimmedName || !trimmedOcc || !trimmedAddr) {
      setMessage({ type: "err", text: "Name, occupation, and address are required." });
      return;
    }
    if (!age.trim() || !Number.isFinite(numAge) || numAge < 10 || numAge > 120) {
      setMessage({ type: "err", text: "Age must be between 10 and 120." });
      return;
    }

    setSaving(true);
    const res = await updateUserProfile({
      name: trimmedName,
      age: Math.round(numAge),
      occupation: trimmedOcc,
      address: trimmedAddr,
    });
    setSaving(false);

    if (res.success && res.user) {
      onProfileUpdated(res.user);
      setMessage({ type: "ok", text: "Profile saved." });
    } else {
      setMessage({ type: "err", text: res.error || "Failed to update profile." });
    }
  }

  async function handleRoleAction(target: Role) {
    if (target === user.role) return;
    setMessage(null);
    setRoleBusy(target);
    try {
      const enabled = roles.includes(target);
      if (!enabled) {
        const enableRes = await enableRole(target);
        if (!enableRes.success) {
          setMessage({
            type: "err",
            text: enableRes.error || `Could not enable ${target} role.`,
          });
          return;
        }
        if (enableRes.availableRoles) setRoles(enableRes.availableRoles);
      }

      const sw = await switchRole(target);
      if (sw.success) {
        onClose();
        onRoleSwitched(target);
      } else {
        setMessage({
          type: "err",
          text: sw.error || `Could not switch to ${target}.`,
        });
      }
    } finally {
      setRoleBusy(null);
    }
  }

  async function handleSaveServerUrl() {
    await saveCustomApiUrl(serverUrl);
    setMessage({
      type: "ok",
      text: serverUrl.trim()
        ? "Server URL saved."
        : "Reset to auto-detect server URL.",
    });
  }

  function handleThemeSelect(mode: ThemeMode) {
    setTheme(mode);
  }

  const complete = isProfileComplete(user);
  const roleLabel =
    user.role === "guardian"
      ? "Trusted Guardian"
      : user.role === "volunteer"
      ? "Verified Volunteer"
      : "Protected User";
  const roleAvatar =
    user.role === "guardian" ? "🛡️" : user.role === "volunteer" ? "🤝" : "👩";
  const targetFirstName = targetWardName?.split(" ")[0] || "your family member";

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>
              Profile &amp; Settings
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              Manage account, theme &amp; safety preferences
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: colors.darkSurface }]}
          >
            <Text style={[styles.closeText, { color: colors.white }]}>Done</Text>
          </Pressable>
        </View>

        {/* Summary card */}
        <View
          style={[
            styles.summaryCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.avatarCircle,
              { backgroundColor: colors.primaryLight },
            ]}
          >
            <Text style={{ fontSize: 24 }}>{roleAvatar}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.summaryNameRow}>
              <Text style={[styles.summaryName, { color: colors.text }]}>
                {user.name}
              </Text>
              <Text
                style={[
                  styles.roleChip,
                  { backgroundColor: colors.primaryLight, color: colors.primary },
                ]}
              >
                {roleLabel}
              </Text>
            </View>
            <Text style={[styles.summaryMeta, { color: colors.mutedText }]}>
              📱 {user.phoneNumber}
            </Text>
            {(user.age || user.occupation) && (
              <Text style={[styles.summaryMeta, { color: colors.mutedText }]}>
                {[user.age ? `Age ${user.age}` : null, user.occupation || null]
                  .filter(Boolean)
                  .join(" • ")}
              </Text>
            )}
          </View>
        </View>

        {!complete && (
          <View style={styles.warnBox}>
            <Text style={styles.warnText}>
              Complete all profile fields (Name, Age, Occupation, Address) to
              unlock SOS, Live Location, and Guardian services.
            </Text>
          </View>
        )}

        {message && (
          <View
            style={[
              styles.msgBox,
              message.type === "ok"
                ? { backgroundColor: "#EEFBF3", borderColor: "#B7E7C9" }
                : { backgroundColor: "#FFF0F2", borderColor: "#F6BEC6" },
            ]}
          >
            <Text style={[styles.msgText, { color: "#17171C" }]}>
              {message.text}
            </Text>
          </View>
        )}

        {extraContent}

        {/* APPEARANCE / THEME SETTINGS */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          APPEARANCE
        </Text>
        <View
          style={[
            styles.themeCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={{ marginBottom: 10 }}>
            <Text style={[styles.prefTitle, { color: colors.text }]}>
              App Theme
            </Text>
            <Text style={[styles.prefDesc, { color: colors.mutedText }]}>
              Switch between light and dark modes
            </Text>
          </View>
          <View style={styles.themeButtons}>
            <Pressable
              onPress={() => handleThemeSelect("light")}
              style={[
                styles.themeBtn,
                {
                  borderColor: theme === "light" ? colors.primary : colors.border,
                  backgroundColor:
                    theme === "light" ? colors.primaryLight : colors.surfaceAlt,
                },
              ]}
            >
              <Text
                style={[
                  styles.themeBtnText,
                  { color: theme === "light" ? colors.primary : colors.text },
                ]}
              >
                ☀️ Light
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleThemeSelect("dark")}
              style={[
                styles.themeBtn,
                {
                  borderColor: theme === "dark" ? colors.primary : colors.border,
                  backgroundColor:
                    theme === "dark" ? colors.primaryLight : colors.surfaceAlt,
                },
              ]}
            >
              <Text
                style={[
                  styles.themeBtnText,
                  { color: theme === "dark" ? colors.primary : colors.text },
                ]}
              >
                🌙 Dark
              </Text>
            </Pressable>
          </View>
        </View>

        {/* ROLE-SPECIFIC SAFETY / ALERT TOGGLES */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {user.role === "guardian"
            ? "ALERT & NOTIFICATION PREFERENCES"
            : user.role === "volunteer"
            ? "VOLUNTEER PREFERENCES"
            : "SAFETY PREFERENCES"}
        </Text>
        <View style={{ gap: 8 }}>
          {user.role === "user" && (
            <>
              <ToggleRow
                title="Auto-Share Location on SOS"
                description="Instantly broadcast high-precision GPS when SOS is triggered"
                value={prefs.autoShareSos}
                onValueChange={(v) => setPref("autoShareSos", v)}
                colors={colors}
              />
              <ToggleRow
                title="Sound & Haptic Feedback"
                description="Play emergency chime and vibration on guardian request"
                value={prefs.soundEnabled}
                onValueChange={(v) => setPref("soundEnabled", v)}
                colors={colors}
              />
            </>
          )}

          {user.role === "guardian" && (
            <>
              <ToggleRow
                title="Emergency Siren Audio Alert"
                description={`Play loud alarm chime when ${targetFirstName} triggers SOS`}
                value={prefs.emergencySiren}
                onValueChange={(v) => setPref("emergencySiren", v)}
                colors={colors}
              />
              <ToggleRow
                title="SMS & Automated Call Fallback"
                description="Send instant SMS if data/internet connection is weak"
                value={prefs.smsFallback}
                onValueChange={(v) => setPref("smsFallback", v)}
                colors={colors}
              />
              <ToggleRow
                title="Auto-Refresh Live Location Stream"
                description="Continuously poll real-time GPS breadcrumbs"
                value={prefs.autoRefreshStream}
                onValueChange={(v) => setPref("autoRefreshStream", v)}
                colors={colors}
              />
            </>
          )}

          {user.role === "volunteer" && (
            <>
              <ToggleRow
                title="Available for Nearby SOS"
                description="Receive nearby emergency alerts within your response radius"
                value={isAvailable}
                onValueChange={() => onToggleAvailability?.()}
                colors={colors}
              />
              <ToggleRow
                title="Emergency Alert Chime"
                description="Play an audible notification when a nearby SOS triggers"
                value={prefs.volunteerSoundAlerts}
                onValueChange={(v) => setPref("volunteerSoundAlerts", v)}
                colors={colors}
              />
            </>
          )}
        </View>

        {/* GUARDIAN / FAMILY NETWORK SHORTCUT */}
        {onOpenGuardians && (user.role === "user" || user.role === "guardian") && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {user.role === "guardian"
                ? "FAMILY SAFETY NETWORK"
                : "GUARDIAN NETWORK"}
            </Text>
            <View
              style={[
                styles.themeCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.prefTitle, { color: colors.text }]}>
                {user.role === "guardian"
                  ? "Co-Guardians & Emergency Contacts"
                  : "Trusted Guardians (Max 5)"}
              </Text>
              <Text
                style={[
                  styles.prefDesc,
                  { color: colors.mutedText, marginTop: 2, marginBottom: 10 },
                ]}
              >
                {guardiansSummary ||
                  "Manage trusted contacts who receive SOS alerts and live GPS"}
              </Text>
              <Pressable
                onPress={() => {
                  onClose();
                  onOpenGuardians();
                }}
                style={[styles.darkBtn, { backgroundColor: colors.darkSurface, marginTop: 0 }]}
              >
                <Text style={[styles.darkBtnText, { color: colors.white }]}>
                  👥{" "}
                  {user.role === "guardian"
                    ? "Manage Network ➜"
                    : "Manage Contacts ➜"}
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {/* PERSONAL DETAILS */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          PERSONAL DETAILS
        </Text>
        <Text style={[styles.label, { color: colors.text }]}>Full Name *</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholderTextColor={colors.mutedText}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Age *</Text>
        <TextInput
          value={age}
          onChangeText={setAge}
          keyboardType="number-pad"
          placeholderTextColor={colors.mutedText}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>Occupation *</Text>
        <TextInput
          value={occupation}
          onChangeText={setOccupation}
          placeholderTextColor={colors.mutedText}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />

        <Text style={[styles.label, { color: colors.text }]}>
          Home / Current Address *
        </Text>
        <TextInput
          value={address}
          onChangeText={setAddress}
          multiline
          numberOfLines={2}
          placeholderTextColor={colors.mutedText}
          style={[
            styles.input,
            styles.textArea,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={[styles.primaryBtnText, { color: colors.white }]}>
              Save Profile
            </Text>
          )}
        </Pressable>

        {/* ROLE SWITCHER */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          SWITCH OR ENABLE ROLE
        </Text>
        <View style={styles.roleList}>
          {ALL_ROLES.map((r) => {
            const active = r === user.role;
            const enabled = roles.includes(r);
            return (
              <Pressable
                key={r}
                disabled={active || roleBusy !== null}
                onPress={() => handleRoleAction(r)}
                style={[
                  styles.roleRow,
                  {
                    backgroundColor: active
                      ? colors.primaryLight
                      : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <View>
                  <Text style={[styles.roleRowTitle, { color: colors.text }]}>
                    {r === "user"
                      ? "👤 Protected User"
                      : r === "guardian"
                      ? "🛡️ Guardian"
                      : "🤝 Volunteer"}
                  </Text>
                  <Text
                    style={[styles.roleRowSub, { color: colors.mutedText }]}
                  >
                    {active
                      ? "Currently active"
                      : enabled
                      ? "Tap to switch role"
                      : "Tap to enable & switch"}
                  </Text>
                </View>
                {roleBusy === r ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={[styles.roleBadge, { color: colors.primary }]}>
                    {active ? "ACTIVE" : enabled ? "SWITCH" : "ENABLE"}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* BACKEND SERVER URL */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          BACKEND SERVER URL
        </Text>
        <TextInput
          value={serverUrl}
          onChangeText={setServerUrl}
          placeholder="Auto-detect (or http://192.168.1.x:4000)"
          placeholderTextColor={colors.mutedText}
          autoCapitalize="none"
          autoCorrect={false}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />
        <Pressable
          onPress={handleSaveServerUrl}
          style={[styles.darkBtn, { backgroundColor: colors.darkSurface }]}
        >
          <Text style={[styles.darkBtnText, { color: colors.white }]}>
            Save Server URL
          </Text>
        </Pressable>

        <Pressable
          onPress={onLogout}
          style={[styles.logoutBtn, { borderColor: colors.danger }]}
        >
          <Text style={[styles.logoutText, { color: colors.danger }]}>
            🚪 Logout from SafeHer
          </Text>
        </Pressable>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, paddingBottom: 48 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    gap: 10,
  },
  title: { fontSize: 24, fontWeight: "900" },
  subtitle: { fontSize: 12, marginTop: 2 },
  closeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  closeText: { fontWeight: "800", fontSize: 13 },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: 16,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  summaryName: { fontSize: 15, fontWeight: "900" },
  roleChip: {
    fontSize: 10,
    fontWeight: "800",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
  },
  summaryMeta: { fontSize: 12, marginTop: 2 },
  warnBox: {
    backgroundColor: "#FFF7E6",
    borderColor: "#F5D08A",
    borderWidth: 1,
    padding: 12,
    borderRadius: radius.md,
    marginTop: 14,
  },
  warnText: { fontSize: 12, color: "#7C5200", lineHeight: 17 },
  msgBox: {
    padding: 12,
    borderRadius: radius.md,
    marginTop: 14,
    borderWidth: 1,
  },
  msgText: { fontSize: 12, fontWeight: "700" },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.1,
    marginTop: 22,
    marginBottom: 8,
    opacity: 0.75,
  },
  themeCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 14,
  },
  themeButtons: { flexDirection: "row", gap: 10 },
  themeBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 11,
    alignItems: "center",
  },
  themeBtnText: { fontSize: 13, fontWeight: "800" },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 14,
  },
  prefTitle: { fontSize: 13, fontWeight: "800" },
  prefDesc: { fontSize: 11, marginTop: 2, lineHeight: 16 },
  label: {
    fontSize: 12,
    fontWeight: "700",
    marginTop: 10,
    marginBottom: 5,
  },
  input: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  textArea: {
    minHeight: 72,
    paddingTop: 10,
    textAlignVertical: "top",
  },
  primaryBtn: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: radius.md,
    alignItems: "center",
  },
  primaryBtnText: { fontWeight: "900", fontSize: 14 },
  darkBtn: {
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: radius.md,
    alignItems: "center",
  },
  darkBtnText: { fontWeight: "800", fontSize: 13 },
  roleList: { gap: 8 },
  roleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 14,
  },
  roleRowTitle: { fontSize: 14, fontWeight: "800" },
  roleRowSub: { fontSize: 11, marginTop: 2 },
  roleBadge: { fontSize: 11, fontWeight: "900" },
  logoutBtn: {
    marginTop: 28,
    borderWidth: 1,
    paddingVertical: 14,
    borderRadius: radius.md,
    alignItems: "center",
  },
  logoutText: { fontWeight: "900", fontSize: 14 },
});
