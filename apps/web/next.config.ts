import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@forge/artifact-schema",
    "@forge/x",
    "@forge/orchestrator",
    "@forge/builders",
  ],
};

export default nextConfig;
