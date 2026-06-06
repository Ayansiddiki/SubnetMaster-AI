/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      { source: "/calculate", destination: "/api/calculate" },
      { source: "/vlsm", destination: "/api/vlsm" },
      { source: "/flsm", destination: "/api/flsm" },
      { source: "/overlap", destination: "/api/overlap" },
      { source: "/summarize", destination: "/api/summarize" },
    ];
  },
};

export default nextConfig;
