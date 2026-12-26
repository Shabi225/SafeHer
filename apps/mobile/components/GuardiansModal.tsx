import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { radius } from "../constants/theme";
import { isValidMobileNumber } from "../lib/auth";
import { useAppPreferences } from "../lib/preferences";
import {
  fetchTrustedContacts,
  MAX_CONTACTS,
  saveTrustedContacts,
  TrustedContact,
} from "../lib/contacts";

interface Props {
  visible: boolean;
  userId: string;
  onClose: () => void;
  onUpdated?: (contacts: TrustedContact[]) => void;
}

export default function GuardiansModal({
  visible,
  userId,
  onClose,
  onUpdated,
}: Props) {
  const { colors } = useAppPreferences();
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relationship, setRelationship] = useState("Guardian");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !userId) return;
    setError(null);
    setLoading(true);
    fetchTrustedContacts(userId)
      .then(setContacts)
      .finally(() => setLoading(false));
  }, [visible, userId]);

  async function persist(next: TrustedContact[]) {
    setSaving(true);
    setError(null);
    const res = await saveTrustedContacts(userId, next);
    setSaving(false);
    if (res.success) {
      setContacts(res.contacts);
      onUpdated?.(res.contacts);
      return true;
    }
    setError(res.error || "Could not save guardians.");
    return false;
  }

  async function handleAdd() {
    setError(null);
    if (contacts.length >= MAX_CONTACTS) {
      setError(`Maximum ${MAX_CONTACTS} trusted guardians allowed.`);
      return;
    }
    if (!name.trim()) {
      setError("Please enter the guardian's name.");
      return;
    }
    if (!isValidMobileNumber(phone)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    const newContact: TrustedContact = {
      id: `contact_${Date.now()}`,
      name: name.trim(),
      phone: phone.trim(),
      relationship: relationship.trim() || "Guardian",
      isPrimary: contacts.length === 0,
    };

    const ok = await persist([...contacts, newContact]);
    if (ok) {
      setName("");
      setPhone("");
      setRelationship("Guardian");
    }
  }

  function handleRemove(c: TrustedContact) {
    Alert.alert("Remove Guardian", `Remove ${c.name}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          let next = contacts.filter((x) => x.id !== c.id);
          if (next.length > 0 && !next.some((x) => x.isPrimary)) {
            next[0] = { ...next[0], isPrimary: true };
          }
          void persist(next);
        },
      },
    ]);
  }

  function handleSetPrimary(id: string) {
    const next = contacts.map((c) => ({ ...c, isPrimary: c.id === id }));
    void persist(next);
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>
            Trusted Guardians ({contacts.length}/{MAX_CONTACTS})
          </Text>
          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: colors.darkSurface }]}
          >
            <Text style={[styles.closeText, { color: colors.white }]}>Done</Text>
          </Pressable>
        </View>

        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          Guardians who register with the same phone number can track live GPS
          and play SOS audio/video recordings.
        </Text>

        {error && (
          <View style={styles.errBox}>
            <Text style={[styles.errText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />
        ) : contacts.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { borderColor: colors.border, backgroundColor: colors.surface },
            ]}
          >
            <Text style={[styles.emptyText, { color: colors.mutedText }]}>
              No guardians added yet.
            </Text>
          </View>
        ) : (
          <View style={{ marginTop: 14, gap: 10 }}>
            {contacts.map((c) => (
              <View
                key={c.id}
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>
                    {c.name} {c.isPrimary ? "★ Primary" : ""}
                  </Text>
                  <Text style={[styles.cardSub, { color: colors.mutedText }]}>
                    {c.relationship} • {c.phone}
                  </Text>
                </View>
                <View style={styles.cardActions}>
                  <Pressable
                    onPress={() =>
                      Linking.openURL(`tel:${c.phone.replace(/[^0-9+]/g, "")}`)
                    }
                    style={[
                      styles.smallBtn,
                      { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
                    ]}
                  >
                    <Text style={[styles.smallBtnText, { color: colors.text }]}>
                      Call
                    </Text>
                  </Pressable>
                  {!c.isPrimary && (
                    <Pressable
                      disabled={saving}
                      onPress={() => handleSetPrimary(c.id)}
                      style={[
                        styles.smallBtn,
                        { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
                      ]}
                    >
                      <Text style={[styles.smallBtnText, { color: colors.text }]}>
                        Primary
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    disabled={saving}
                    onPress={() => handleRemove(c)}
                    style={[
                      styles.smallBtn,
                      { borderColor: colors.danger, backgroundColor: colors.primaryLight },
                    ]}
                  >
                    <Text style={[styles.removeText, { color: colors.danger }]}>✕</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        {contacts.length < MAX_CONTACTS && (
          <View
            style={[
              styles.formCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.formTitle, { color: colors.text }]}>
              Add Trusted Guardian
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Guardian full name"
              placeholderTextColor={colors.mutedText}
              style={[
                styles.input,
                { borderColor: colors.border, color: colors.text, backgroundColor: colors.surfaceAlt },
              ]}
            />
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="+91 98765 43210"
              placeholderTextColor={colors.mutedText}
              keyboardType="phone-pad"
              style={[
                styles.input,
                { borderColor: colors.border, color: colors.text, backgroundColor: colors.surfaceAlt },
              ]}
            />
            <TextInput
              value={relationship}
              onChangeText={setRelationship}
              placeholder="Relationship (Mother, Father, Friend...)"
              placeholderTextColor={colors.mutedText}
              style={[
                styles.input,
                { borderColor: colors.border, color: colors.text, backgroundColor: colors.surfaceAlt },
              ]}
            />
            <Pressable
              onPress={handleAdd}
              disabled={saving}
              style={[styles.addBtn, { backgroundColor: colors.primary }]}
            >
              {saving ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={[styles.addBtnText, { color: colors.white }]}>
                  Add Guardian
                </Text>
              )}
            </Pressable>
          </View>
        )}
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
  },
  title: { fontSize: 20, fontWeight: "900" },
  closeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  closeText: { fontWeight: "800", fontSize: 13 },
  subtitle: { fontSize: 12, marginTop: 6, lineHeight: 17 },
  errBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#F6BEC6",
  },
  errText: { fontSize: 12, fontWeight: "700" },
  emptyCard: {
    marginTop: 16,
    padding: 20,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
  },
  emptyText: { fontSize: 13 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  cardTitle: { fontSize: 14, fontWeight: "800" },
  cardSub: { fontSize: 12, marginTop: 2 },
  cardActions: { flexDirection: "row", gap: 6 },
  smallBtn: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  smallBtnText: { fontSize: 11, fontWeight: "800" },
  removeText: { fontSize: 11, fontWeight: "900" },
  formCard: {
    marginTop: 22,
    padding: 16,
    borderRadius: radius.xl,
    borderWidth: 1,
    gap: 10,
  },
  formTitle: { fontSize: 15, fontWeight: "900" },
  input: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  addBtn: {
    paddingVertical: 13,
    borderRadius: radius.md,
    alignItems: "center",
    marginTop: 4,
  },
  addBtnText: { fontWeight: "900", fontSize: 14 },
});
