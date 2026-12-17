import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow larger file uploads through API routes (50MB+)
  experimental: {
    serverActions: {
      bodySizeLimit: "55mb",
    },
  },
};

export default nextConfig;
