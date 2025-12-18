/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      allowedOrigins: ["localhost:3000"],
    },
  },
  // Enable React strict mode for better development experience
  reactStrictMode: true,
  // Configure allowed image domains if needed
  images: {
    domains: [],
  },
};

module.exports = nextConfig;
