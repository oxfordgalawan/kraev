import type { MetadataRoute } from 'next';
import { APP_LOGO_URL_ENCODED } from '@/lib/branding';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'KRAEV POS',
    short_name: 'KRAEV',
    description: 'Point of Sale system for your business.',
    start_url: '/pos',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#C41E3A',
    icons: [
      {
        src: APP_LOGO_URL_ENCODED,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: APP_LOGO_URL_ENCODED,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}