import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@numa/shared', '@numa/database', '@numa/validation'],
};

export default nextConfig;
