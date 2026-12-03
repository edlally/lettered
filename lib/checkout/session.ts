import type Stripe from 'stripe';
import type { AnyRing } from '../rings/types';
import { SITE } from '../site';

export interface PricedItem {
  ring: AnyRing;
  design: Record<string, unknown>;
  volumeMm3: number;
  /** Minor units, computed on the server. */
  unitAmount: number;
}

/** Stripe Checkout session parameters for a validated, server-priced bag.
    Each line item and the session metadata carry the full design (ring id + version + parameters), so every
    order can be regenerated exactly — the design opens in the configurator from a ?d= link (lib/share.ts). */
export function buildCheckoutSession(items: PricedItem[], origin: string): Stripe.Checkout.SessionCreateParams {
  const metadata: Record<string, string> = { items: String(items.length) };
  items.forEach((it, i) => {
    metadata[`item_${i}`] = JSON.stringify({ ring: `${it.ring.id}@${it.ring.version}`, design: it.design, volumeMm3: Math.round(it.volumeMm3) });
  });
  for (const [k, val] of Object.entries(metadata)) {
    if (val.length > 500) throw new Error(`Stripe metadata value too long for ${k}`);
  }
  return {
    mode: 'payment',
    line_items: items.map((it) => {
      const { title, details } = it.ring.describe(it.design);
      const sz = it.ring.size, size = sz?.options.find((o) => o.value === it.design[sz.key]);
      return {
        quantity: 1,
        price_data: {
          currency: SITE.currency,
          unit_amount: it.unitAmount,
          product_data: {
            name: title,
            description: [...(size ? [`Size ${size.label} (${size.also})`] : []), ...details].join(' · '),
            metadata: { ring: `${it.ring.id}@${it.ring.version}`, design: JSON.stringify(it.design) },
          },
        },
      };
    }),
    metadata,
    shipping_address_collection: { allowed_countries: [...SITE.shipsTo] },
    success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/?checkout=cancelled`,
  };
}

/** Upper bound on items per checkout (also limits the metadata keys Stripe allows). */
export const MAX_ITEMS = 20;
