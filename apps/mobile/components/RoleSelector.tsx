import { Pressable, StyleSheet, Text, View } from "react-native";
import { radius } from "../constants/theme";
import { Role } from "../lib/auth";
import { useAppPreferences } from "../lib/preferences";

const ROLE_OPTIONS: { value: Role; label: string; icon: string }[] = [
  { value: "user", label: "User", icon: "👤" },
  { value: "guardian", label: "Guardian", icon: "🛡️" },
  { value: "volunteer", label: "Volunteer", icon: "🤝" },
];

export default function RoleSelector({
  role,
  onChange,
}: {
  role: Role;
  onChange: (r: Role) => void;
}) {
  const { colors } = useAppPreferences();
  return (
    <View style={styles.row}>
      {ROLE_OPTIONS.map((opt) => {
        const selected = role === opt.value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[
              styles.btn,
              {
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primaryLight : colors.surface,
              },
            ]}
          >
            <Text style={styles.icon}>{opt.icon}</Text>
            <Text
              style={[
                styles.label,
                { color: selected ? colors.primary : colors.mutedText },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 8,
  },
  btn: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: "center",
  },
  icon: { fontSize: 19 },
  label: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4,
  },
});
