// next.config.ts
import type { NextConfig } from "next";
import { version } from "./package.json";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  output: "standalone",
  reactStrictMode: true,
  // The app does not use next/image. Without this, Linux builds ship the sharp
  // binaries and the npm package goes over the size limit in check-pack.
  outputFileTracingExcludes: {
    "*": ["node_modules/sharp/**/*", "node_modules/@img/**/*"],
    "next-server": ["**/node_modules/sharp/**/*", "**/node_modules/@img/**/*"],
  },
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
  },
};

export default nextConfig;
