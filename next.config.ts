import type { NextConfig } from "next";

// Cache Components is off: every dashboard view is per-request, authenticated
// and database-backed, so the static-shell model adds complexity without benefit.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The static ffmpeg binary is loaded at runtime, so tracing must be told to ship it.
  outputFileTracingIncludes: {
    "/api/cron/transcribe": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  serverExternalPackages: ["ffmpeg-static"],
  // Transcript imports (.srt/.vtt/.txt, up to 4 MB) are posted to a server action.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default nextConfig;
