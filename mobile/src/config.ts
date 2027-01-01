import { Platform } from "react-native";

/** The deployed API. A native build always talks to this. */
const DEPLOYED_API = "https://kestrel-suite.vercel.app";

function webOrigin(): string | undefined {
  const scope = globalThis as { location?: { origin?: string } };
  return scope.location?.origin;
}

/**
 * The web build is served from the same origin as the API it calls, so the
 * screenshots in the README run against the real endpoints, not a mock.
 */
export const API_BASE = (Platform.OS === "web" ? webOrigin() : undefined) ?? DEPLOYED_API;
