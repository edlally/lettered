import type { NextConfig } from 'next';

// `npm run build:static` sets LETTERED_STATIC=1: a plain static export in out/ whose asset URLs are
// relative, so it can be served from any path. `npm run build` is a normal Next.js build (Vercel etc.).
const staticExport = process.env.LETTERED_STATIC === '1';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(staticExport ? { output: 'export' as const, assetPrefix: './' } : {}),
};

export default nextConfig;
