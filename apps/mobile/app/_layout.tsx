import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  AppPreferencesProvider,
  useAppPreferences,
} from "../lib/preferences";

function ThemedStack() {
  const { isDark, colors } = useAppPreferences();
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppPreferencesProvider>
        <ThemedStack />
      </AppPreferencesProvider>
    </SafeAreaProvider>
  );
}
