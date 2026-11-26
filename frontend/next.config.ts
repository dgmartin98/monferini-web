import type { NextConfig } from "next";

const config: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/contacts/:path*", destination: "http://127.0.0.1:5080/api/contacts/:path*" },
      { source: "/api/properties/:path*", destination: "http://127.0.0.1:5080/api/properties/:path*" },
      { source: "/api/rental-contracts/:path*", destination: "http://127.0.0.1:5080/api/rental-contracts/:path*" },
      { source: "/api/financial-movements/:path*", destination: "http://127.0.0.1:5080/api/financial-movements/:path*" },
      { source: "/api/session/:path*", destination: "http://127.0.0.1:5080/api/session/:path*" },
      { source: "/api/accounts/:path*", destination: "http://127.0.0.1:5080/api/accounts/:path*" },
      { source: "/api/archives/:path*", destination: "http://127.0.0.1:5080/api/archives/:path*" },
    ];
  },
};

export default config;
