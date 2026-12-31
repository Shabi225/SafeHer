import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import RoleSelector from "../components/RoleSelector";
import ServerStatusBanner from "../components/ServerStatusBanner";
import { radius } from "../constants/theme";
import { checkServerHealth } from "../lib/api";
import { isValidMobileNumber, registerAccount, Role } from "../lib/auth";
import { useAppPreferences } from "../lib/preferences";

export default function RegisterScreen() {
  const { colors, isDark, toggleTheme } = useAppPreferences();
  const [role, setRole] = useState<Role>("user");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [occupation, setOccupation] = useState("");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [dbMode, setDbMode] = useState<string | undefined>();
  const [baseUrl, setBaseUrl] = useState<string | undefined>();

  const verifyServer = useCallback(async () => {
    setChecking(true);
    const health = await checkServerHealth();
    setServerOnline(health.online);
    setDbMode(health.mode);
    setBaseUrl(health.baseUrl);
    setChecking(false);
  }, []);

  useEffect(() => {
    verifyServer();
  }, [verifyServer]);

  async function handleRegister() {
    setError(null);
    const trimmedName = name.trim();
    const trimmedOcc = occupation.trim();
    const trimmedAddr = address.trim();
    const numericAge = Number(age.trim());

    if (!trimmedName) {
      setError("Please enter your full name.");
      return;
    }
    if (!isValidMobileNumber(phone)) {
      setError("Please enter a valid 10-digit mobile number (e.g. +91 98765 43210).");
      return;
    }
    if (!age.trim() || !Number.isFinite(numericAge) || numericAge < 10 || numericAge > 120) {
      setError("Please enter a valid age between 10 and 120.");
      return;
    }
    if (!trimmedOcc) {
      setError("Please enter your occupation.");
      return;
    }
    if (!trimmedAddr) {
      setError("Please enter your home or current address.");
      return;
    }

    setLoading(true);
    const res = await registerAccount({
      phoneNumber: phone,
      role,
      name: trimmedName,
      age: Math.round(numericAge),
      occupation: trimmedOcc,
      address: trimmedAddr,
    });
    setLoading(false);

    if (res.success && res.session) {
      router.replace(`/${res.session.role}`);
    } else {
      if (res.serverUnavailable) setServerOnline(false);
      setError(res.error || "Unable to complete registration.");
    }
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <Pressable onPress={() => router.back()}>
              <Text style={[styles.back, { color: colors.mutedText }]}>← Back</Text>
            </Pressable>
            <Pressable
              onPress={toggleTheme}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: colors.text }}>
                {isDark ? "☀️ Light" : "🌙 Dark"}
              </Text>
            </Pressable>
          </View>

          <Text style={[styles.brand, { color: colors.primary }]}>SafeHer</Text>
          <Text style={[styles.title, { color: colors.text }]}>Create your profile.</Text>
          <Text style={[styles.description, { color: colors.mutedText }]}>
            Every new joinee must complete their profile. One mobile number can
            register once per role.
          </Text>

          <View style={{ marginTop: 16 }}>
            <ServerStatusBanner
              online={serverOnline}
              checking={checking}
              dbMode={dbMode}
              baseUrl={baseUrl}
              onRetry={verifyServer}
            />
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={[styles.errorText, { color: colors.danger }]}>⚠️ {error}</Text>
            </View>
          )}

          <Text style={[styles.label, { color: colors.text }]}>I am joining as *</Text>
          <RoleSelector role={role} onChange={setRole} />

          <Text style={[styles.label, { color: colors.text }]}>Full name *</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Ananya Roy"
            placeholderTextColor={colors.mutedText}
            style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
          />

          <Text style={[styles.label, { color: colors.text }]}>Age *</Text>
          <TextInput
            value={age}
            onChangeText={setAge}
            placeholder="e.g. 24"
            placeholderTextColor={colors.mutedText}
            keyboardType="number-pad"
            style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
          />

          <Text style={[styles.label, { color: colors.text }]}>Mobile number *</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="+91 98765 43210"
            placeholderTextColor={colors.mutedText}
            keyboardType="phone-pad"
            style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
          />

          <Text style={[styles.label, { color: colors.text }]}>Occupation *</Text>
          <TextInput
            value={occupation}
            onChangeText={setOccupation}
            placeholder="e.g. Software Engineer, Student"
            placeholderTextColor={colors.mutedText}
            style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
          />

          <Text style={[styles.label, { color: colors.text }]}>Home / Current address *</Text>
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="House/Flat No, Street, Area, City, PIN"
            placeholderTextColor={colors.mutedText}
            multiline
            numberOfLines={2}
            style={[styles.input, styles.textArea, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
          />

          <Pressable
            onPress={handleRegister}
            disabled={loading}
            style={[styles.primaryButton, { backgroundColor: colors.primary }]}
          >
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={[styles.primaryText, { color: colors.white }]}>Create Profile &amp; Continue ➜</Text>
            )}
          </Pressable>

          <View style={styles.footerRow}>
            <Text style={[styles.muted, { color: colors.mutedText }]}>Already have an account?</Text>
            <Pressable onPress={() => router.push("/login")}>
              <Text style={[styles.link, { color: colors.primary }]}>Login</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { padding: 24, paddingBottom: 44 },
  back: { fontSize: 13 },
  brand: { fontWeight: "900", fontSize: 18 },
  title: { fontSize: 32, fontWeight: "900", marginTop: 8 },
  description: { marginTop: 8, fontSize: 13, lineHeight: 19 },
  errorBox: {
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#F6BEC6",
    marginBottom: 8,
  },
  errorText: { fontSize: 12, fontWeight: "700" },
  label: { marginTop: 16, marginBottom: 7, fontSize: 12, fontWeight: "800" },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
  },
  textArea: { minHeight: 74, paddingTop: 12, textAlignVertical: "top" },
  primaryButton: {
    marginTop: 22,
    borderRadius: radius.md,
    paddingVertical: 16,
    alignItems: "center",
  },
  primaryText: { fontWeight: "900", fontSize: 15 },
  footerRow: { marginTop: 20, flexDirection: "row", justifyContent: "center", gap: 6 },
  muted: { fontSize: 12 },
  link: { fontWeight: "800", fontSize: 12 },
});
