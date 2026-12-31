import { useEffect } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { radius, spacing } from "../constants/theme";
import { getAuth } from "../lib/auth";
import { useAppPreferences } from "../lib/preferences";

export default function HomeScreen() {
  const { colors, isDark, toggleTheme } = useAppPreferences();
  useEffect(() => {
    getAuth().then((auth) => {
      if (auth?.loggedIn) {
        router.replace(`/${auth.role}`);
      }
    });
  }, []);

  const requireLogin = () => router.push("/login");

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
      >
        <View style={styles.header}>
          <View>
            <Text style={[styles.logo, { color: colors.text }]}>SafeHer</Text>
            <Text style={[styles.tagline, { color: colors.mutedText }]}>
              Your safety network
            </Text>
          </View>
          <View style={styles.authButtons}>
            <Pressable
              onPress={toggleTheme}
              style={[
                styles.themePill,
                { borderColor: colors.border, backgroundColor: colors.surface },
              ]}
            >
              <Text style={{ fontSize: 13 }}>{isDark ? "☀️" : "🌙"}</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/login")}
              style={styles.loginButton}
            >
              <Text style={[styles.loginText, { color: colors.text }]}>Login</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/register")}
              style={[styles.registerButton, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.registerText, { color: colors.white }]}>Register</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.hero}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>PERSONAL SAFETY</Text>
          <Text style={[styles.heroTitle, { color: colors.text }]}>
            Safety when{"\n"}you need it.
          </Text>
          <Text style={[styles.heroDescription, { color: colors.mutedText }]}>
            SafeHer connects you with trusted guardians and verified volunteers
            during emergencies with live GPS, SOS alerts, and audio/video
            evidence.
          </Text>
          <Pressable
            onPress={() => router.push("/register")}
            style={[styles.primaryButton, { backgroundColor: colors.darkSurface }]}
          >
            <Text style={[styles.primaryButtonText, { color: colors.white }]}>Get started</Text>
            <Text style={[styles.arrow, { color: colors.white }]}>→</Text>
          </Pressable>
        </View>

        <View style={styles.sosSection}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>EMERGENCY RESPONSE</Text>
          <Pressable onPress={requireLogin} style={[styles.sosButton, { backgroundColor: colors.primary }]}>
            <Text style={[styles.sosText, { color: colors.white }]}>SOS</Text>
            <Text style={[styles.sosSubtext, { color: colors.white }]}>TAP FOR HELP</Text>
          </Pressable>
          <Text style={[styles.sosDescription, { color: colors.mutedText }]}>
            Sign in to activate emergency assistance.
          </Text>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>Safety tools</Text>
        <View style={styles.grid}>
          <Feature icon="📍" title="Live Location" description="Share real-time GPS with your guardians." onPress={requireLogin} colors={colors} />
          <Feature icon="🎙️" title="Audio" description="Record & upload audio evidence." onPress={requireLogin} colors={colors} />
          <Feature icon="🎥" title="Video" description="Capture video evidence securely." onPress={requireLogin} colors={colors} />
          <Feature icon="👥" title="Guardians" description="Manage up to 5 trusted contacts." onPress={requireLogin} colors={colors} />
          <Feature icon="🤝" title="Volunteers" description="Respond to nearby SOS emergencies." onPress={requireLogin} colors={colors} />
          <Feature icon="🛡️" title="Protection" description="15s auto-call to Helpline 112." onPress={requireLogin} colors={colors} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Feature({
  icon,
  title,
  description,
  onPress,
  colors,
}: {
  icon: string;
  title: string;
  description: string;
  onPress: () => void;
  colors: ReturnType<typeof useAppPreferences>["colors"];
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.feature,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: colors.surfaceMuted }]}>
        <Text style={styles.icon}>{icon}</Text>
      </View>
      <Text style={[styles.featureTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.featureDescription, { color: colors.mutedText }]}>
        {description}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { padding: spacing.xl, paddingBottom: 40 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { fontSize: 25, fontWeight: "900" },
  tagline: { fontSize: 10, marginTop: 2 },
  authButtons: { flexDirection: "row", alignItems: "center", gap: 6 },
  themePill: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: radius.md, borderWidth: 1 },
  loginButton: { padding: 8 },
  loginText: { fontSize: 12, fontWeight: "800" },
  registerButton: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: radius.md },
  registerText: { fontSize: 12, fontWeight: "800" },
  hero: { marginTop: 42 },
  eyebrow: { fontSize: 10, fontWeight: "900", letterSpacing: 1.5 },
  heroTitle: { fontSize: 40, lineHeight: 44, fontWeight: "900", marginTop: 10 },
  heroDescription: { fontSize: 14, lineHeight: 21, marginTop: 14 },
  primaryButton: { alignSelf: "flex-start", marginTop: 20, paddingVertical: 14, paddingHorizontal: 20, borderRadius: radius.md, flexDirection: "row", alignItems: "center", gap: 14 },
  primaryButtonText: { fontWeight: "800" },
  arrow: { fontSize: 17 },
  sosSection: { alignItems: "center", marginTop: 44 },
  sosButton: { width: 176, height: 176, borderRadius: 88, alignItems: "center", justifyContent: "center", elevation: 8 },
  sosText: { fontSize: 44, fontWeight: "900", letterSpacing: 3 },
  sosSubtext: { fontSize: 9, fontWeight: "800", letterSpacing: 1, marginTop: 3 },
  sosDescription: { textAlign: "center", fontSize: 12, marginTop: 12 },
  sectionTitle: { fontSize: 21, fontWeight: "900", marginTop: 42, marginBottom: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 10 },
  feature: { width: "48%", minHeight: 140, borderRadius: radius.xl, borderWidth: 1, padding: 14 },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  icon: { fontSize: 19 },
  featureTitle: { fontSize: 14, fontWeight: "800" },
  featureDescription: { fontSize: 11, lineHeight: 16, marginTop: 4 },
});
