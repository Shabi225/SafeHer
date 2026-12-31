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
import { isValidMobileNumber, loginAccount, Role } from "../lib/auth";
import { useAppPreferences } from "../lib/preferences";

export default function LoginScreen() {
  const { colors, isDark, toggleTheme } = useAppPreferences();
  const [role, setRole] = useState<Role>("user");
  const [phone, setPhone] = useState("");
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

  async function handleLogin() {
    setError(null);
    if (!isValidMobileNumber(phone)) {
      setError("Please enter a valid 10-digit mobile number (e.g. +91 98765 43210).");
      return;
    }

    setLoading(true);
    const res = await loginAccount(phone, role);
    setLoading(false);

    if (res.success && res.session) {
      router.replace(`/${res.session.role}`);
    } else {
      if (res.serverUnavailable) setServerOnline(false);
      setError(res.error || "Unable to sign in.");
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
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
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
          <Text style={[styles.title, { color: colors.text }]}>Welcome back.</Text>
          <Text style={[styles.description, { color: colors.mutedText }]}>
            Select your role and sign in with your registered mobile number.
          </Text>

          <View style={{ marginTop: 18 }}>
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

          <Text style={[styles.label, { color: colors.text }]}>I am logging in as</Text>
          <RoleSelector role={role} onChange={setRole} />

          <Text style={[styles.label, { color: colors.text }]}>Mobile number</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="+91 98765 43210"
            placeholderTextColor={colors.mutedText}
            keyboardType="phone-pad"
            style={[
              styles.input,
              { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
            ]}
          />

          <Pressable
            onPress={handleLogin}
            disabled={loading}
            style={[styles.primaryButton, { backgroundColor: colors.primary }]}
          >
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={[styles.primaryText, { color: colors.white }]}>Sign In ➜</Text>
            )}
          </Pressable>

          <View style={styles.footerRow}>
            <Text style={[styles.muted, { color: colors.mutedText }]}>New to SafeHer?</Text>
            <Pressable onPress={() => router.push("/register")}>
              <Text style={[styles.link, { color: colors.primary }]}>
                Create Profile &amp; Register
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { padding: 24, paddingBottom: 40 },
  back: { fontSize: 13 },
  brand: { fontSize: 18, fontWeight: "900" },
  title: { marginTop: 8, fontSize: 34, fontWeight: "900" },
  description: { marginTop: 8, lineHeight: 19, fontSize: 13 },
  errorBox: {
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#F6BEC6",
    marginBottom: 8,
  },
  errorText: { fontSize: 12, fontWeight: "700" },
  label: { fontSize: 12, fontWeight: "800", marginTop: 20, marginBottom: 8 },
  input: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 15,
  },
  primaryButton: {
    marginTop: 22,
    borderRadius: radius.md,
    paddingVertical: 16,
    alignItems: "center",
  },
  primaryText: { fontWeight: "900", fontSize: 15 },
  footerRow: { marginTop: 22, flexDirection: "row", justifyContent: "center", gap: 6 },
  muted: { fontSize: 12 },
  link: { fontSize: 12, fontWeight: "800" },
});
