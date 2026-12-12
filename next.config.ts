import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native / binary-path packages must not be bundled by Turbopack.
  serverExternalPackages: [
    "better-sqlite3",
    "@prisma/adapter-better-sqlite3",
    "@prisma/adapter-pg",
    "pg",
    "ffmpeg-static",
    "busboy",
  ],
  // The ffmpeg binary is resolved at runtime by ffmpeg-static; make sure it ships with the API functions.
  outputFileTracingIncludes: {
    "/api/**/*": ["./node_modules/ffmpeg-static/ffmpeg*"],
  },
  // The toolbox hub lives in public/tools. Serve it at /tools and /tools/.
  async rewrites() {
    return [
      { source: "/tools", destination: "/tools/index.html" },
      { source: "/tools/", destination: "/tools/index.html" },
    ];
  },
  // Old links from before the tools moved under /tools still work.
  async redirects() {
    const tools = ["content-matcher", "Mastersheet", "Project Prajjwal", "Seo Checker"];
    return [
      { source: "/index.html", destination: "/tools", permanent: false },
      ...tools.map((tool) => ({
        source: `/${encodeURIComponent(tool)}/:path*`,
        destination: `/tools/${tool}/:path*`,
        permanent: false,
      })),
    ];
  },
};

export default nextConfig;
