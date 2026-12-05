import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono, Instrument_Sans, Instrument_Serif } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SPACE } from '@/lib/palette';
import './globals.css';

const serif = Instrument_Serif({
  variable: '--font-instrument-serif',
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
});
const sans = Instrument_Sans({ variable: '--font-instrument-sans', subsets: ['latin'] });
const mono = IBM_Plex_Mono({ variable: '--font-plex-mono', subsets: ['latin'], weight: ['400', '500'] });

const description =
  'Track every active satellite in real time on a 3D globe. See what is overhead, predict naked-eye passes for your location, and scrub through time.';

/** Absolute base for Open Graph image URLs: set NEXT_PUBLIC_SITE_URL in production (Vercel provides its own). */
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'Ephemeris · Live satellite tracker',
  description,
  applicationName: 'Ephemeris',
  keywords: ['satellite tracker', 'ISS', 'Starlink', 'SGP4', 'orbit', 'pass prediction', 'three.js', 'WebGL'],
  openGraph: {
    title: 'Ephemeris · Live satellite tracker',
    description,
    type: 'website',
  },
  twitter: { card: 'summary_large_image', title: 'Ephemeris · Live satellite tracker', description },
};

export const viewport: Viewport = {
  themeColor: SPACE,
  colorScheme: 'dark',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The font variables sit on <html> so the tokens declared at :root can resolve them.
    <html lang="en" className={`dark ${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body className="font-sans">
        {/* Tooltips wait on hover so they do not flicker past; Radix shows them at once on keyboard focus. */}
        <TooltipProvider delayDuration={800}>{children}</TooltipProvider>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
