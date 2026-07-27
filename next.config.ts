import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep pdfkit outside the bundle so AFM font metrics resolve from node_modules
  // (otherwise runtime looks for /ROOT/node_modules/pdfkit/js/data/Helvetica.afm).
  serverExternalPackages: ["pdfkit"],
};

export default nextConfig;
