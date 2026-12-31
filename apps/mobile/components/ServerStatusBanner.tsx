import { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { radius } from "../constants/theme";
import { loadCustomApiUrl, saveCustomApiUrl } from "../lib/api";
import { useAppPreferences } from "../lib/preferences";

interface Props {
  online: boolean | null;
  checking: boolean;
  dbMode?: string;
  baseUrl?: string;
  onRetry: () => void;
}

export default function ServerStatusBanner({
  online,
  checking,
  dbMode,
  baseUrl,
  onRetry,
}: Props) {
  const { colors, isDark } = useAppPreferences();
  const [modalVisible, setModalVisible] = useState(false);
  const [urlInput, setUrlInput] = useState("");

  async function openConfig() {
    const saved = await loadCustomApiUrl();
    setUrlInput(saved || baseUrl || "");
    setModalVisible(true);
  }

  async function handleSave() {
    await saveCustomApiUrl(urlInput);
    setModalVisible(false);
    onRetry();
  }

  async function handleReset() {
    await saveCustomApiUrl("");
    setUrlInput("");
    setModalVisible(false);
    onRetry();
  }

  const isError = online === false;
  const isOk = online === true;

  const bannerColors = isOk
    ? { bg: isDark ? "#11291C" : "#EEFBF3", border: isDark ? "#235A3C" : "#B7E7C9" }
    : isError
    ? { bg: isDark ? "#33161B" : "#FFF0F2", border: isDark ? "#7A2D39" : "#F6BEC6" }
    : { bg: colors.surfaceMuted, border: colors.border };

  return (
    <>
      <View
        style={[
          styles.banner,
          { backgroundColor: bannerColors.bg, borderColor: bannerColors.border },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>
            {checking
              ? "Checking backend server..."
              : isOk
              ? `Connected (${dbMode === "mongodb" ? "MongoDB" : "In-Memory"})`
              : "Backend server unreachable"}
          </Text>
          <Text style={[styles.subtitle, { color: colors.mutedText }]} numberOfLines={2}>
            {baseUrl || "Auto-detecting server URL"}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={openConfig}
            style={[styles.linkBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Text style={[styles.linkText, { color: colors.text }]}>Server URL</Text>
          </Pressable>
          <Pressable
            onPress={onRetry}
            disabled={checking}
            style={[styles.retryBtn, { backgroundColor: colors.darkSurface }]}
          >
            <Text style={[styles.retryText, { color: colors.white }]}>
              {checking ? "..." : "Retry"}
            </Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Backend Server URL</Text>
            <Text style={[styles.modalDesc, { color: colors.mutedText }]}>
              Set your computer&apos;s LAN IP (e.g. http://192.168.1.5:4000) or
              HTTPS tunnel URL (e.g. https://xxxx.ngrok-free.app). Leave empty
              to auto-detect from Expo.
            </Text>
            <TextInput
              value={urlInput}
              onChangeText={setUrlInput}
              placeholder="http://192.168.1.5:4000"
              placeholderTextColor={colors.mutedText}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[
                styles.input,
                {
                  borderColor: colors.border,
                  color: colors.text,
                  backgroundColor: colors.surfaceAlt,
                },
              ]}
            />
            <View style={styles.modalBtns}>
              <Pressable onPress={handleReset} style={[styles.ghostBtn, { borderColor: colors.border }]}>
                <Text style={[styles.ghostText, { color: colors.text }]}>Auto</Text>
              </Pressable>
              <Pressable
                onPress={() => setModalVisible(false)}
                style={[styles.ghostBtn, { borderColor: colors.border }]}
              >
                <Text style={[styles.ghostText, { color: colors.text }]}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleSave} style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Text style={[styles.saveText, { color: colors.white }]}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 8,
    marginBottom: 14,
  },
  title: {
    fontSize: 12,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 10,
    marginTop: 2,
  },
  actions: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  linkBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  linkText: {
    fontSize: 11,
    fontWeight: "700",
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  retryText: {
    fontSize: 11,
    fontWeight: "700",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    borderRadius: radius.xl,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "900",
  },
  modalDesc: {
    fontSize: 12,
    marginTop: 6,
    lineHeight: 17,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    marginTop: 14,
  },
  modalBtns: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 16,
  },
  ghostBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  ghostText: {
    fontSize: 13,
    fontWeight: "700",
  },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  saveText: {
    fontSize: 13,
    fontWeight: "800",
  },
});
