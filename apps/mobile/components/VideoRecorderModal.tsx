import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
} from "expo-camera";
import { colors, radius } from "../constants/theme";
import { uploadMediaFile } from "../lib/media";

interface Props {
  visible: boolean;
  userId: string;
  autoStart?: boolean;
  onClose: () => void;
  onUploaded?: () => void;
}

export default function VideoRecorderModal({
  visible,
  userId,
  autoStart = false,
  onClose,
  onUploaded,
}: Props) {
  const cameraRef = useRef<CameraView | null>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [micPerm, requestMicPerm] = useMicrophonePermissions();
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [facing, setFacing] = useState<"back" | "front">("front");
  const [status, setStatus] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!visible) {
      setRecording(false);
      setUploading(false);
      setSeconds(0);
      setStatus(null);
      setCameraReady(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    (async () => {
      if (!camPerm?.granted) await requestCamPerm();
      if (!micPerm?.granted) await requestMicPerm();
    })();
  }, [visible]);

  useEffect(() => {
    if (
      visible &&
      autoStart &&
      cameraReady &&
      camPerm?.granted &&
      micPerm?.granted &&
      !recording &&
      !uploading
    ) {
      void startRecording();
    }
  }, [visible, autoStart, cameraReady, camPerm?.granted, micPerm?.granted]);

  async function startRecording() {
    if (!cameraRef.current || recording) return;
    setStatus(null);
    setSeconds(0);
    setRecording(true);
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);

    try {
      const result = await cameraRef.current.recordAsync({
        maxDuration: 120,
      });
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecording(false);

      if (result?.uri) {
        setUploading(true);
        setStatus("Uploading video evidence...");
        const up = await uploadMediaFile({
          userId,
          kind: "video",
          fileUri: result.uri,
        });
        setUploading(false);
        if (up.success) {
          setStatus("Video uploaded & saved.");
          onUploaded?.();
        } else {
          setStatus(up.error || "Failed to upload video.");
        }
      }
    } catch (err: any) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecording(false);
      setUploading(false);
      setStatus(err?.message || "Could not record video.");
    }
  }

  function stopRecording() {
    cameraRef.current?.stopRecording();
  }

  const hasPerms = Boolean(camPerm?.granted && micPerm?.granted);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Text style={styles.title}>
            {recording ? `Recording Video (${seconds}s)` : "Video Evidence"}
          </Text>
          <Pressable
            onPress={() => {
              if (recording) stopRecording();
              onClose();
            }}
            style={styles.closeBtn}
          >
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>

        {!hasPerms ? (
          <View style={styles.permBox}>
            <Text style={styles.permText}>
              Camera and microphone permissions are required to record video.
            </Text>
            <Pressable
              onPress={async () => {
                await requestCamPerm();
                await requestMicPerm();
              }}
              style={styles.actionBtn}
            >
              <Text style={styles.actionBtnText}>Grant Permissions</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.previewWrap}>
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              mode="video"
              facing={facing}
              onCameraReady={() => setCameraReady(true)}
            />
          </View>
        )}

        {status && (
          <View style={styles.statusBox}>
            {uploading && <ActivityIndicator size="small" color={colors.white} />}
            <Text style={styles.statusText}>{status}</Text>
          </View>
        )}

        <View style={styles.controls}>
          <Pressable
            disabled={recording || uploading}
            onPress={() => setFacing((f) => (f === "front" ? "back" : "front"))}
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryBtnText}>Flip</Text>
          </Pressable>

          {recording ? (
            <Pressable onPress={stopRecording} style={styles.stopBtn}>
              <Text style={styles.actionBtnText}>■ Stop &amp; Upload</Text>
            </Pressable>
          ) : (
            <Pressable
              disabled={!hasPerms || uploading || !cameraReady}
              onPress={startRecording}
              style={[
                styles.actionBtn,
                (!hasPerms || uploading || !cameraReady) && { opacity: 0.5 },
              ]}
            >
              <Text style={styles.actionBtnText}>● Record Video</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111115", paddingTop: 48 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  title: { color: colors.white, fontSize: 18, fontWeight: "900" },
  closeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: "#2B2B33",
  },
  closeText: { color: colors.white, fontWeight: "700", fontSize: 13 },
  previewWrap: { flex: 1, marginHorizontal: 16, borderRadius: radius.xl, overflow: "hidden" },
  camera: { flex: 1 },
  permBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 16,
  },
  permText: { color: colors.white, textAlign: "center", fontSize: 14 },
  statusBox: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  statusText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  controls: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 20,
    paddingBottom: 36,
  },
  secondaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: radius.md,
    backgroundColor: "#2B2B33",
  },
  secondaryBtnText: { color: colors.white, fontWeight: "800" },
  actionBtn: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  stopBtn: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: radius.md,
    backgroundColor: colors.danger,
  },
  actionBtnText: { color: colors.white, fontWeight: "900", fontSize: 14 },
});
