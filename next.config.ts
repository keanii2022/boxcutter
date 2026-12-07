import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
