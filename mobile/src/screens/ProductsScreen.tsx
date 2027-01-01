import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "../api";
import { Banner, Card, Empty, Header, Loading } from "../components";
import { theme } from "../theme";
import type { ProductRow, Session } from "../types";

export default function ProductsScreen({ session, onBack }: { session: Session; onBack: () => void }) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<ProductRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (term: string) => {
      try {
        const data = await api.products(session.token, term);
        setRows(data.rows);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not load products.");
      }
    },
    [session.token],
  );

  useEffect(() => {
    void load("");
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);

  // Wait for a pause in typing instead of firing a request per keystroke.
  function onChange(text: string) {
    setSearch(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(text), 250);
  }

  return (
    <View style={styles.root}>
      <Header title="Products" onBack={onBack} />

      <View style={styles.searchWrap}>
        <TextInput
          value={search}
          onChangeText={onChange}
          placeholder="Search by name or SKU"
          placeholderTextColor={theme.dim}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.search}
        />
      </View>

      {error ? <Banner text={error} /> : null}
      {!rows && !error ? <Loading label="Loading products" /> : null}
      {rows && rows.length === 0 ? <Empty text="No product matches that." /> : null}

      {rows && rows.length > 0 ? (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={[styles.available, item.available <= 0 && styles.none]}>{item.available}</Text>
              </View>
              <Text style={styles.meta}>
                {item.sku} · {item.reserved} reserved
              </Text>
              {item.warehouses.map((warehouse) => (
                <View key={warehouse.code} style={styles.warehouseRow}>
                  <Text style={styles.warehouse}>{warehouse.code}</Text>
                  <Text style={styles.meta}>
                    {warehouse.available} available · {warehouse.reserved} reserved
                  </Text>
                </View>
              ))}
            </Card>
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.ink },
  searchWrap: { paddingHorizontal: 20, paddingTop: 16 },
  search: {
    backgroundColor: theme.panel,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 12,
    color: theme.chalk,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  list: { padding: 20, gap: 10 },
  card: { gap: 6, paddingVertical: 14 },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  name: { flex: 1, color: theme.chalk, fontSize: 15, fontWeight: "500" },
  available: { color: theme.mint, fontSize: 15, fontWeight: "600" },
  none: { color: theme.rose },
  meta: { color: theme.dim, fontSize: 12.5 },
  warehouseRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.lineSoft,
  },
  warehouse: { color: theme.mist, fontSize: 12.5, fontWeight: "600", letterSpacing: 0.4 },
});
