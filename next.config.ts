import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The local development database (PGlite) ships WebAssembly files that must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
