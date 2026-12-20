import type { NextConfig } from "next";

const cfg: NextConfig = {
  output: "standalone",
  devIndicators: false,
  reactStrictMode: true,
  poweredByHeader: false,
};

export default cfg;
