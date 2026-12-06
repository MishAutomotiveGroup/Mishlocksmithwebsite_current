import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/stock-control", destination: "/admin", permanent: false },
      { source: "/call-availability", destination: "/admin", permanent: false },
    ];
  },
};

export default nextConfig;
