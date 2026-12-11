import type { NextConfig } from "next";

// The API server the app talks to. Browser calls go to the same origin
// (/api/*) and Next.js forwards them, so the admin session cookie stays
// first-party and no CORS setup is needed on the server.
const apiOrigin = process.env.API_ORIGIN ?? "http://127.0.0.1:8770";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/,
      use: ["@svgr/webpack"],
    });
    return config;
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.svg": {
        loaders: ["@svgr/webpack"],
        as: "*.js",
      },
    },
  },
  // Streaming replies (text/event-stream) must not be buffered or compressed
  // on the way through.
  compress: false,
  // No development badge on the pages.
  devIndicators: false,
  // The app is opened at 127.0.0.1 as well as localhost.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Keep `next dev` from writing helper files into the project folder.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    // With mocks on, /api/* is served by the app's own route handler
    // (src/app/api/[...path]). Otherwise the rewrite runs before the
    // file-system routes, so that handler is never reached.
    if (process.env.NEXT_PUBLIC_USE_MOCKS === "1") return [];
    return {
      beforeFiles: [
        {
          source: "/api/:path*",
          destination: `${apiOrigin}/api/:path*`,
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [{ source: "/", destination: "/help", permanent: false }];
  },
};

export default nextConfig;
