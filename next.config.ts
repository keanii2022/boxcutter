import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a phone on the same Wi-Fi load the dev server's scripts; Next blocks other origins by default.
  // trycloudflare: the phone test links (quick tunnels) are on random subdomains.
  allowedDevOrigins: ["10.*.*.*", "172.*.*.*", "192.168.*.*", "*.local", "*.trycloudflare.com"],
  // The site is plain HTML and JS in public/site/ (copied from prototype/alley at build). Its pages
  // load files by relative path, so it's served from / rather than /site/.
  async rewrites() {
    return {
      beforeFiles: [{ source: "/", destination: "/site/index.html" }],
      afterFiles: [],
      fallback: [{ source: "/:path*", destination: "/site/:path*" }],
    };
  },
};

export default nextConfig;
