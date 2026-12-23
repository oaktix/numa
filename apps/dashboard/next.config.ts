import type { NextConfig } from 'next';

// Stateless Next.js configuration for Vercel deployment
const nextConfig: NextConfig = {
  transpilePackages: ['@numa/shared', '@numa/database', '@numa/validation'],
};

export default nextConfig;
