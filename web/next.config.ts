import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return ['compass-campus.usdz', 'compass-campus-detail.usdz', ...['day','sunset','night'].map(mode => `compass-campus-detail-${mode}.usdz`)].map(file => ({
      source: `/ar/${file}`,
      headers: [{ key: 'Content-Type', value: 'model/vnd.usdz+zip' }],
    }));
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
