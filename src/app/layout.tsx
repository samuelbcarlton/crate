import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './shop.css';
import './after-hours.css';
import './walt-dialogue.css';

export const metadata: Metadata = {
  title: 'Crate | After Hours',
  description: 'Browse the bins, compare different takes, and build a collection of your own.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
