/** @type {import('next').NextConfig} */
const nextConfig = {
  // node:sqlite is a builtin; keep pdfjs out of the server bundle (it ships its own ESM).
  serverExternalPackages: ["pdfjs-dist"],
  experimental: {},
};

export default nextConfig;
