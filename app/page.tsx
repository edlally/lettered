import type { Metadata } from 'next';
import { RingPage } from '@/components/RingPage';
import { FEATURED_RING, RINGS } from '@/lib/rings/registry';

const ring = RINGS[FEATURED_RING];
export const metadata: Metadata = { title: `${ring.name} — ${ring.tagline}` };

export default function Home() {
  return <RingPage ringId={FEATURED_RING} />;
}
