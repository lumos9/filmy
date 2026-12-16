import type { NextConfig } from "next";

// The derived data changes on every redeploy, so cache it but always revalidate:
// the browser sends a conditional GET and gets a cheap 304 when unchanged, yet
// picks up new data immediately after a deploy.
const revalidate = [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      { source: "/screens.geojson", headers: revalidate },
      { source: "/globe.json", headers: revalidate },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
