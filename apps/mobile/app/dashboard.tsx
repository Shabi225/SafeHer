import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { colors } from "../constants/theme";
import { getAuth } from "../lib/auth";

export default function DashboardRedirect() {
  useEffect(() => {
    getAuth().then((auth) => {
      if (!auth) {
        router.replace("/login");
      } else {
        router.replace(`/${auth.role}`);
      }
    });
  }, []);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.text}>Loading SafeHer...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
    gap: 12,
  },
  text: {
    color: colors.mutedText,
    fontWeight: "700",
  },
});
