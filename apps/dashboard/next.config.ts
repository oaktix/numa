import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@numa/shared', '@numa/database', '@numa/validation'],
  serverExternalPackages: ['baileys', 'baileys-core', 'pino', '@numa/transport'],
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || [];
      config.externals.push('@numa/transport', 'baileys', 'baileys-core', 'pino');
    }
    return config;
  },
};

export default nextConfig;
