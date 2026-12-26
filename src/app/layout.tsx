import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './shop.css';
import './after-hours.css';
import './walt-dialogue.css';

const title = 'Crate | After Hours';
const description = 'Explore a pixel-art record lounge, compare recording editions, and build a collection with Walt’s browser-local workflow.';
const shareImage = '/crate-after-hours-share.png';
const shareAlt = 'The Crate After Hours pixel-art lounge with record bins, a listening rig, and Walt at the counter.';

export const metadata: Metadata = {
  metadataBase: new URL('https://crate-after-hours.vercel.app'),
  title,
  description,
  alternates: { canonical: '/' },
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
  openGraph: {
    title,
    description,
    type: 'website',
    siteName: 'Crate',
    url: '/',
    images: [{ url: shareImage, width: 512, height: 341, type: 'image/png', alt: shareAlt }],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: [{ url: shareImage, alt: shareAlt }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
