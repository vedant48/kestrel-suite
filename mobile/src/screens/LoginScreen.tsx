import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../api";
import { Banner, Button, Field } from "../components";
import { theme } from "../theme";
import type { Session } from "../types";

export default function LoginScreen({ onSignedIn }: { onSignedIn: (session: Session) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.signIn(email.trim(), password);
      onSignedIn({ token: result.token, name: result.user.name, email: result.user.email });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <Text style={styles.name}>Kestrel</Text>
          <Text style={styles.sub}>Warehouse</Text>
        </View>

        <Text style={styles.lead}>Sign in with your warehouse account.</Text>

        {error ? <Banner text={error} /> : null}

        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="you@company.test"
          textContentType="emailAddress"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Password"
          textContentType="password"
          onSubmitEditing={submit}
        />

        <Button label="Sign in" onPress={submit} busy={busy} disabled={!email.trim() || !password} />

        <Text style={styles.hint}>Demo: warehouse@aarambh.test · Kestrel@2027</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.ink },
  content: { padding: 20, gap: 18, paddingTop: 56 },
  brand: { gap: 2 },
  name: { color: theme.chalk, fontSize: 30, fontWeight: "700", letterSpacing: -0.6 },
  sub: { color: theme.amber, fontSize: 14, letterSpacing: 2.4, textTransform: "uppercase" },
  lead: { color: theme.mist, fontSize: 15, lineHeight: 22, marginBottom: 4 },
  hint: { color: theme.dim, fontSize: 12, textAlign: "center", marginTop: 6 },
});
