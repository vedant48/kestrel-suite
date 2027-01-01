import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { api, ApiError } from "../api";
import { Banner, Button, Card, Header, Loading, StatusPill } from "../components";
import { money, shortDate } from "../format";
import { theme } from "../theme";
import type { OrderDetail, Session } from "../types";

export default function OrderScreen({
  session,
  orderId,
  onBack,
}: {
  session: Session;
  orderId: string;
  onBack: () => void;
}) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"pack" | "dispatch" | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.order(session.token, orderId);
      setOrder(data.order);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load this order.");
    }
  }, [session.token, orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(action: "pack" | "dispatch") {
    if (busy) return;
    setBusy(action);
    setError(null);
    setNotice(null);
    try {
      const result = await api.act(session.token, orderId, action);
      setNotice(result.message);
      await load();
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not reach the server. The order has not changed.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.root}>
      <Header title={order?.orderNumber ?? "Order"} onBack={onBack} />

      {!order && !error ? <Loading label="Loading order" /> : null}

      {error ? <Banner text={error} /> : null}
      {notice ? <Banner text={notice} tone="ok" /> : null}

      {order ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Card style={styles.summary}>
            <View style={styles.summaryTop}>
              <Text style={styles.customer}>{order.customerName}</Text>
              <StatusPill status={order.status} />
            </View>
            <Text style={styles.meta}>
              {money(order.total)} · placed {shortDate(order.createdAt)}
            </Text>
            {order.notes ? <Text style={styles.notes}>{order.notes}</Text> : null}
          </Card>

          <Text style={styles.sectionTitle}>Lines</Text>
          <Card style={styles.lines}>
            {order.items.map((item, index) => (
              <View
                key={`${item.sku}-${index}`}
                style={[styles.line, index > 0 && styles.lineDivided]}
              >
                <View style={styles.lineMain}>
                  <Text style={styles.lineName}>{item.quantity} × {item.name}</Text>
                  <Text style={styles.meta}>
                    {item.sku} · {item.warehouseCode}
                  </Text>
                </View>
                <Text style={styles.linePrice}>{money(item.quantity * item.unitPrice)}</Text>
              </View>
            ))}
          </Card>

          <Text style={styles.sectionTitle}>Timeline</Text>
          <Card style={styles.lines}>
            {order.timeline.map((entry, index) => (
              <View
                key={`${entry.status}-${index}`}
                style={[styles.line, index > 0 && styles.lineDivided]}
              >
                <View style={styles.lineMain}>
                  <Text style={styles.lineName}>{entry.status}</Text>
                  <Text style={styles.meta}>
                    {entry.byName} · {shortDate(entry.at)}
                  </Text>
                </View>
              </View>
            ))}
          </Card>

          {order.status === "approved" ? (
            <Button label="Pack this order" onPress={() => act("pack")} busy={busy === "pack"} />
          ) : null}
          {order.status === "packed" ? (
            <Button label="Dispatch this order" onPress={() => act("dispatch")} busy={busy === "dispatch"} />
          ) : null}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.ink },
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  summary: { gap: 6 },
  summaryTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  customer: { flex: 1, color: theme.chalk, fontSize: 17, fontWeight: "600" },
  meta: { color: theme.dim, fontSize: 12.5 },
  notes: { color: theme.mist, fontSize: 13.5, lineHeight: 20, marginTop: 4 },
  sectionTitle: {
    color: theme.mist,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 8,
  },
  lines: { padding: 0, overflow: "hidden" },
  line: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  lineDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.lineSoft },
  lineMain: { flex: 1, gap: 3 },
  lineName: { color: theme.chalk, fontSize: 14.5 },
  linePrice: { color: theme.mist, fontSize: 13.5 },
});
