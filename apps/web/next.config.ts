import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@turnstile/core", "@turnstile/db", "@turnstile/buyer", "@turnstile/x402-qorechain"],
  serverExternalPackages: ["ws"],
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};
export default nextConfig;
