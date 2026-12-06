import type { NextConfig } from 'next';

const dev = process.env.NODE_ENV !== 'production';

/**
 * Everything the app loads comes from its own origin: the satellite catalog
 * is fetched server-side, fonts are self-hosted by next/font and textures
 * live in /public. Inline scripts and styles are needed by Next.js and
 * React's hydration; dev mode also needs eval for fast refresh.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // blob: is how GLTFLoader reads the textures packed inside a .glb.
  `connect-src 'self' blob:${dev ? ' ws:' : ''}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  // Keep `next dev` from writing an AGENTS.md into the project root.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    resolveAlias: {
      '#wasm-single-thread': './lib/stubs/satellite-wasm.ts',
      '#wasm-multi-thread': './lib/stubs/satellite-wasm.ts',
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Geolocation is the only powerful feature used, for "use my location".
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      {
        // The service worker must be re-read on each visit, or a new release waits on a stale one.
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
      {
        source: '/textures/:file*',
        // Not immutable: the file names do not change when the images do.
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }],
      },
    ];
  },
};

export default nextConfig;
