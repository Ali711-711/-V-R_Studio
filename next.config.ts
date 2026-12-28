import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  outputFileTracingExcludes: { "/*": ["./data/**/*"] },
  outputFileTracingIncludes: { "/api/reference": ["./scripts/analyze_media.py"] },
};

export default nextConfig;
