/** Site-wide settings. Brand name and logo are placeholders until the real ones are supplied. */
export const SITE = {
  /** Shown after the ring name in page titles; leave empty until the brand name is decided. */
  name: '',
  currency: 'gbp' as const,
  locale: 'en-GB',
  /** Countries Stripe Checkout accepts delivery addresses for (ISO 3166-1 alpha-2). */
  shipsTo: ['GB'] as const,
};

/** 'static' for the static preview build (no server: checkout is switched off). */
export const DEPLOY_TARGET = process.env.NEXT_PUBLIC_DEPLOY_TARGET === 'static' ? 'static' : 'server';

/** Prefix for files in public/. '/' normally; './' in the static preview so it works from any folder (root page only). */
export const ASSET_BASE = process.env.NEXT_PUBLIC_ASSET_BASE || '/';
export const asset = (path: string) => ASSET_BASE + path.replace(/^\/+/, '');
