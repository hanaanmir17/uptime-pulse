import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js's dev server otherwise scaffolds extra rules files into
  // the repo root on startup. This project doesn't use them.
  agentRules: false,
};

export default nextConfig;
