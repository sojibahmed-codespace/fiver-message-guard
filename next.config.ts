import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The local development database (PGlite) ships WebAssembly files that must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // The polish route reads its few-shot examples from this file at runtime (src/lib/ai/examples.ts).
  outputFileTracingIncludes: { "/api/ai/polish": ["./data/ai/**"] },
  // Old admin-only sign-in pages, replaced by /login and /admin/users.
  async redirects() {
    return [
      { source: "/admin/login", destination: "/login?next=/admin", permanent: false },
      { source: "/admin/setup", destination: "/login?next=/admin", permanent: false },
      { source: "/admin/account", destination: "/admin/users", permanent: false },
    ];
  },
};

export default nextConfig;
