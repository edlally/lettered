import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { TITLE } from '@/generated/shell';
// The configurator's own stylesheet, taken verbatim from engine/src.html.
import '@/generated/lettered.css';

export const metadata: Metadata = {
  title: TITLE,
  description:
    'Type a word and design a ring made of the letters themselves: live path-traced preview, stress check and castable STL export.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
