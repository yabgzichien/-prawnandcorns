import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
