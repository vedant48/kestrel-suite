import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mongodb"],
  experimental: {
    // Every page reads the database on the server, so a navigation is a real
    // server render. Keep the result in the client router cache for half a
    // minute: switching Stock -> Orders -> Stock then costs one render, not
    // three, and the numbers are still live enough for a stock app.
    staleTimes: { dynamic: 30, static: 180 },
  },
};

export default nextConfig;
