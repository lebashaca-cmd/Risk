// The sign-in, dashboard and staff APIs live in the Python server in website/ (it owns sessions, CSRF and the bot link).
// Set DASHBOARD_BACKEND_URL to that server's public address, e.g. https://xxxx.apps.bot-hosting.cloud (no trailing slash).
const backend = (process.env.DASHBOARD_BACKEND_URL || "").trim().replace(/\/+$/, "");

const nextConfig = {
  trailingSlash: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "cdn.discordapp.com" }],
  },
  async rewrites() {
    if (!backend) return [];
    const to = (path) => `${backend}${path}`;
    return {
      beforeFiles: [
        { source: "/api/auth/login", destination: to("/api/auth/login") },
        { source: "/api/auth/callback", destination: to("/api/auth/callback") },
        { source: "/api/auth/me", destination: to("/api/auth/me") },
        { source: "/api/auth/logout", destination: to("/api/auth/logout") },
        { source: "/api/dash/:path*", destination: to("/api/dash/:path*") },
        { source: "/api/staff/:path*", destination: to("/api/staff/:path*") },
        { source: "/api/site-config", destination: to("/api/config") },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/api/commands",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
    ];
  },
};

export default nextConfig;
