import type { NextConfig } from "next";

// Static export: the `out/` folder can be served by Firebase Hosting as-is.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
