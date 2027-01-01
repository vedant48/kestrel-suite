import { useCallback, useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { clearSession, loadSession, saveSession } from "./src/session";
import type { Session } from "./src/types";
import { Loading, SafeArea } from "./src/components";
import LoginScreen from "./src/screens/LoginScreen";
import OrdersScreen from "./src/screens/OrdersScreen";
import OrderScreen from "./src/screens/OrderScreen";
import ProductsScreen from "./src/screens/ProductsScreen";

type Route = { name: "orders" } | { name: "order"; id: string } | { name: "products" };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [route, setRoute] = useState<Route>({ name: "orders" });
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    let cancelled = false;
    loadSession().then((stored) => {
      if (cancelled) return;
      setSession(stored);
      setRestoring(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    await clearSession();
    setSession(null);
    setRoute({ name: "orders" });
  }, []);

  const signedIn = useCallback(async (next: Session) => {
    await saveSession(next);
    setSession(next);
    setRoute({ name: "orders" });
  }, []);

  return (
    <SafeArea>
      <StatusBar style="light" />
      {restoring ? <Loading label="Opening" /> : null}

      {!restoring && !session ? <LoginScreen onSignedIn={signedIn} /> : null}

      {session && route.name === "orders" ? (
        <OrdersScreen
          session={session}
          onOpen={(id) => setRoute({ name: "order", id })}
          onProducts={() => setRoute({ name: "products" })}
          onSignOut={signOut}
        />
      ) : null}

      {session && route.name === "order" ? (
        <OrderScreen session={session} orderId={route.id} onBack={() => setRoute({ name: "orders" })} />
      ) : null}

      {session && route.name === "products" ? (
        <ProductsScreen session={session} onBack={() => setRoute({ name: "orders" })} />
      ) : null}

    </SafeArea>
  );
}
