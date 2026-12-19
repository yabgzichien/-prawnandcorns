import { existsSync } from "node:fs";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_SILENT_TOUR: existsSync("public/local-tour/silent-room.html") ? "yes" : "no",
    NEXT_PUBLIC_LOCAL_TOUR: existsSync("public/local-tour/viewer.html") &&
      Array.from({length: 39}, (_, i) => existsSync(`public/local-tour/${i}.jpg`)).every(Boolean) ? "yes" : "no",
  },
  async headers() {
    const usdz = ['compass-campus.usdz', 'compass-campus-detail.usdz', ...['day','sunset','night'].map(mode => `compass-campus-detail-${mode}.usdz`)].map(file => ({
      source: `/ar/${file}`,
      headers: [{ key: 'Content-Type', value: 'model/vnd.usdz+zip' }],
    }));
    const glb = ['compass-campus.glb', ...['day','sunset','night'].map(mode => `compass-campus-detail-${mode}.glb`)].map(file => ({
      source: `/ar/${file}`,
      headers: [
        { key: 'Content-Type', value: 'model/gltf-binary' },
        { key: 'Access-Control-Allow-Origin', value: '*' },
      ],
    }));
    return [...usdz, ...glb];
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
