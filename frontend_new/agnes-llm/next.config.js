/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ["jsdom", "@mozilla/readability", "pdf-parse", "mammoth"],
  },
};

module.exports = nextConfig;
