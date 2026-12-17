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

// The help page holds the chat, which can record a spoken message. Only that
// page may ask for the microphone, and only for this site.
const helpPageHeaders = [
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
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
  experimental: {
    agentUpgrade: false,
    // How long a forwarded request may go without an answer (the default is
    // 30 seconds). At worst the API takes about 140 seconds to turn a
    // recording into text: up to 30 waiting for the recording before it, then
    // its own limits of 20 for ffmpeg and 90 for whisper. The other 30 seconds
    // are for the upload and the steps between, which have no limit of their
    // own and share the machine with the chat model, so that the API, not the
    // rewrite, is what gives up.
    proxyTimeout: 170_000,
  },
  async headers() {
    // Where two entries set the same header, the later one is used.
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/help", headers: helpPageHeaders },
    ];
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
