import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { radius, theme } from "./theme";

export function SafeArea({ children }: { children: ReactNode }) {
  // No safe-area dependency for three screens: the top inset is the status bar
  // on Android and the notch strip on iOS.
  const top = Platform.OS === "android" ? NativeStatusBar.currentHeight ?? 24 : 44;
  return <View style={[styles.safe, { paddingTop: top }]}>{children}</View>;
}

export function Header({
  title,
  subtitle,
  onBack,
  action,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onBack}
            hitSlop={12}
            style={styles.backButton}
          >
            <Text style={styles.backText}>Back</Text>
          </Pressable>
        ) : null}
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {action ?? null}
      </View>
      {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const STATUS_TONES: Record<string, { fg: string; bg: string }> = {
  approved: { fg: theme.amber, bg: theme.amberSoft },
  packed: { fg: theme.sky, bg: "#12243a" },
  dispatched: { fg: theme.mint, bg: theme.mintSoft },
  delivered: { fg: theme.mint, bg: theme.mintSoft },
  submitted: { fg: theme.mist, bg: theme.panel2 },
  draft: { fg: theme.dim, bg: theme.panel2 },
  rejected: { fg: theme.rose, bg: theme.roseSoft },
  cancelled: { fg: theme.rose, bg: theme.roseSoft },
};

export function StatusPill({ status }: { status: string }) {
  const tone = STATUS_TONES[status] ?? STATUS_TONES.draft;
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg, borderColor: `${tone.fg}55` }]}>
      <Text style={[styles.pillText, { color: tone.fg }]}>{status.toUpperCase()}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  busy,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "ghost";
  disabled?: boolean;
  busy?: boolean;
}) {
  const primary = variant === "primary";
  const inactive = Boolean(disabled || busy);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonGhost,
        inactive && styles.buttonInactive,
        pressed && !inactive && styles.buttonPressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? theme.ink : theme.chalk} />
      ) : (
        <Text style={[styles.buttonText, primary ? styles.buttonTextPrimary : styles.buttonTextGhost]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Banner({ text, tone = "error" }: { text: string; tone?: "error" | "ok" }) {
  const error = tone === "error";
  return (
    <View style={[styles.banner, { backgroundColor: error ? theme.roseSoft : theme.mintSoft }]}>
      <Text style={[styles.bannerText, { color: error ? theme.rose : theme.mint }]}>{text}</Text>
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput placeholderTextColor={theme.dim} {...props} style={[styles.input, props.style]} />
    </View>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.amber} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.ink },
  header: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.lineSoft,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerTitle: { flex: 1, color: theme.chalk, fontSize: 20, fontWeight: "600", letterSpacing: -0.2 },
  headerSubtitle: { color: theme.mist, fontSize: 13, marginTop: 6 },
  backButton: { paddingVertical: 4, paddingRight: 2 },
  backText: { color: theme.amber, fontSize: 15 },
  pill: { borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 3 },
  pillText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  buttonPrimary: { backgroundColor: theme.amber },
  buttonGhost: { backgroundColor: "transparent", borderWidth: 1, borderColor: theme.line },
  buttonInactive: { opacity: 0.45 },
  buttonPressed: { opacity: 0.8 },
  buttonText: { fontSize: 15, fontWeight: "600" },
  buttonTextPrimary: { color: theme.ink },
  buttonTextGhost: { color: theme.chalk },
  banner: { borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11, marginHorizontal: 20 },
  bannerText: { fontSize: 13, lineHeight: 19 },
  field: { gap: 7 },
  fieldLabel: { color: theme.mist, fontSize: 12, letterSpacing: 0.3, textTransform: "uppercase" },
  input: {
    backgroundColor: theme.panel,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: radius.md,
    color: theme.chalk,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  loadingText: { color: theme.dim, fontSize: 13 },
  empty: { paddingHorizontal: 20, paddingVertical: 36 },
  emptyText: { color: theme.dim, fontSize: 14, textAlign: "center", lineHeight: 21 },
  card: {
    backgroundColor: theme.panel,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: theme.lineSoft,
    padding: 16,
  },
});
