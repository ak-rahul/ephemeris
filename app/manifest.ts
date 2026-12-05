import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Ephemeris · Live satellite tracker',
    short_name: 'Ephemeris',
    description: 'Every active satellite on a live 3D globe, with pass predictions for your location.',
    start_url: '/',
    display: 'standalone',
    background_color: '#02060f',
    theme_color: '#02060f',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
