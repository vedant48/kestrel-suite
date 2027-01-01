import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { api, ApiError } from "../api";
import { Banner, Card, Empty, Header, Loading, StatusPill } from "../components";
import { money, plural, shortDate } from "../format";
import { theme } from "../theme";
import type { OrderRow, Session } from "../types";

export default function OrdersScreen({
  session,
  onOpen,
  onProducts,
  onSignOut,
}: {
  session: Session;
  onOpen: (id: string) => void;
  onProducts: () => void;
  onSignOut: () => void;
}) {
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (mode: "first" | "refresh") => {
      if (mode === "refresh") setRefreshing(true);
      setError(null);
      try {
        const data = await api.orders(session.token);
        setRows(data.rows);
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) {
          onSignOut();
          return;
        }
        setError(caught instanceof Error ? caught.message : "Could not load the queue.");
      } finally {
        setRefreshing(false);
      }
    },
    [session.token, onSignOut],
  );

  useEffect(() => {
    void load("first");
  }, [load]);

  const toPack = rows?.filter((row) => row.status === "approved").length ?? 0;
  const toDispatch = rows?.filter((row) => row.status === "packed").length ?? 0;

  return (
    <View style={styles.root}>
      <Header
        title="Packing queue"
        subtitle={rows ? `${toPack} to pack · ${toDispatch} to dispatch` : undefined}
        action={
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onProducts} hitSlop={10}>
              <Text style={styles.actionText}>Products</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onSignOut} hitSlop={10}>
              <Text style={styles.actionMuted}>Sign out</Text>
            </Pressable>
          </View>
        }
      />

      {error ? <Banner text={error} /> : null}

      {!rows && !error ? <Loading label="Loading orders" /> : null}

      {rows && rows.length === 0 ? <Empty text="Nothing waiting. Pull down to check again." /> : null}

      {rows && rows.length > 0 ? (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load("refresh")}
              tintColor={theme.amber}
              colors={[theme.amber]}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.orderNumber}, ${item.customerName}, ${item.status}`}
              onPress={() => onOpen(item.id)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Card style={styles.row}>
                <View style={styles.rowTop}>
                  <Text style={styles.orderNumber}>{item.orderNumber}</Text>
                  <StatusPill status={item.status} />
                </View>
                <Text style={styles.customer} numberOfLines={1}>
                  {item.customerName}
                </Text>
                <Text style={styles.meta}>
                  {plural(item.lines, "line")} · {plural(item.units, "unit")} · {item.warehouses.join(", ")}
                </Text>
                <View style={styles.rowBottom}>
                  <Text style={styles.total}>{money(item.total)}</Text>
                  <Text style={styles.meta}>{shortDate(item.createdAt)}</Text>
                </View>
              </Card>
            </Pressable>
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.ink },
  actions: { flexDirection: "row", alignItems: "center", gap: 16 },
  actionText: { color: theme.amber, fontSize: 14, fontWeight: "600" },
  actionMuted: { color: theme.dim, fontSize: 14 },
  list: { padding: 20, gap: 12 },
  row: { gap: 6 },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  orderNumber: { color: theme.chalk, fontSize: 16, fontWeight: "600" },
  customer: { color: theme.chalk, fontSize: 15 },
  meta: { color: theme.dim, fontSize: 12.5 },
  rowBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  total: { color: theme.mist, fontSize: 13.5, fontWeight: "600" },
  pressed: { opacity: 0.75 },
});
