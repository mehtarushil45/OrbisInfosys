import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  turbopack: {
    resolveAlias: {
      fs: { browser: "./src/lib/empty-module.js" },
      path: { browser: "./src/lib/empty-module.js" },
      crypto: { browser: "./src/lib/empty-module.js" },
    },
    ignoreIssue: [
      {
        path: /@paddleocr[\\/]paddleocr-js[\\/]dist[\\/]assets[\\/]worker-entry-/,
        title: /ort\.bundle\.min\.mjs/,
      },
    ],
  },
};

export default nextConfig;
