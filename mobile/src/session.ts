import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { Session } from "./types";

const KEY = "kestrel.warehouse.session";

type WebStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function webStorage(): WebStorage | undefined {
  return (globalThis as { localStorage?: WebStorage }).localStorage;
}

/**
 * The token stays in the phone's keychain, so reopening the app does not ask for
 * the password again. The web build has no keychain, so it uses local storage.
 */
export async function loadSession(): Promise<Session | null> {
  try {
    const raw =
      Platform.OS === "web" ? webStorage()?.getItem(KEY) ?? null : await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    return parsed?.token ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveSession(session: Session): Promise<void> {
  const raw = JSON.stringify(session);
  if (Platform.OS === "web") {
    webStorage()?.setItem(KEY, raw);
    return;
  }
  await SecureStore.setItemAsync(KEY, raw);
}

export async function clearSession(): Promise<void> {
  if (Platform.OS === "web") {
    webStorage()?.removeItem(KEY);
    return;
  }
  await SecureStore.deleteItemAsync(KEY);
}
