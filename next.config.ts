import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  // Allow larger file uploads through API routes (50MB+) & tree-shake icon imports
  experimental: {
    optimizePackageImports: ["lucide-react"],
    serverActions: {
      bodySizeLimit: "55mb",
    },
  },
};

export default nextConfig;
