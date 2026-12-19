/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["sharp"],
  // Allow the Arena live-preview proxy (and any *.e2b.app host) in dev mode.
  allowedDevOrigins: ["*.e2b.app", "*-*.e2b.app"],
};

export default nextConfig;
