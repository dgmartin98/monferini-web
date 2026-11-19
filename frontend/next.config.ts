import type { NextConfig } from "next";

const config: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/contacts/:path*", destination: "http://127.0.0.1:5080/api/contacts/:path*" },
      { source: "/api/properties/:path*", destination: "http://127.0.0.1:5080/api/properties/:path*" },
    ];
  },
};

export default config;
