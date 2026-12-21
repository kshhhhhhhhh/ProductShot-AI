/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    optimizePackageImports: ["lucide-react", "@hugeicons/react", "@hugeicons/core-free-icons"],
  },
}

module.exports = nextConfig
