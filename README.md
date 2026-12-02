# Ring studio — Next.js site

A shop where customers design a procedural ring, watch it change live, and buy it. **Lettered** (rings built from the letters themselves) is the first ring type; the code is organised so more can be added.

- **The page is the studio.** The path-traced ring fills the window; a frosted panel floats on the right (a bottom sheet on phones), with the logo slot and bag top right.
- **Edit the ring itself.** Hover the lettering or the back band to see it outlined; click the letters and type straight onto the ring; click a part for its options; drag the up/down arrows to change the band width.
- **Guided first.** The ring is shown on its own, then the panel walks through word → lettering → metal → size, then opens every option: fit, strength, studio, share link, STL.
- **Purchase path.** A live price, *Add to bag*, a bag that persists in the browser, and Stripe Checkout. The server re-validates and re-prices every design before payment.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000 (assembles the ring engines first)
npm run build          # production build (what Vercel runs)
npm start              # serve the production build
npm run build:static   # static preview export in out/ (no server: checkout switched off)
npm run build:artifact # out/ repackaged into artifact/ for the Claude artifact preview
npm run engine:watch   # rebuild engines/<id>/ into public/engines/ on change (then reload the browser)
```

Node ≥ 20.9. Everything 3D runs on the visitor's device (WebGL2), so the server only serves pages and handles checkout.

## Go live: what to set

| What | Where | Now |
|---|---|---|
| Prices | `lib/rings/lettered.ts` → `PRICING` | **placeholders** (base £145 + metal weight × rate) |
| Stripe | env `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`; webhook → `/api/stripe/webhook` (`checkout.session.completed`) | not set: checkout answers "Payments are not connected yet." |
| Site origin for Stripe return URLs | env `SITE_URL` (optional) | taken from the request |
| Shipping countries | `lib/site.ts` → `shipsTo` | `['GB']` |
| Brand name | `lib/site.ts` → `name` (page titles) | empty |
| Logo | `components/site/Logo.tsx` (+ drop the dashed outline in `.logo-slot`, `app/globals.css`) | "YOUR LOGO" placeholder |

Orders: each Stripe line item and the session metadata carry the ring id, version and full design, so any order can be reopened exactly (`?d=` links, `lib/share.ts`) and its STL regenerated. `lib/orders.ts` is called for every paid checkout and currently only logs. That is the place for the database, STL storage and emails.

## How it is organised

```
app/                          pages: / (featured ring), /rings/[slug], /checkout/success; api/ (server builds only: *.api.ts)
components/configurator/      shared studio shell: canvas, engine bridge, intro, guided → full phases, price, add to bag
components/rings/lettered/    Lettered's panel (guided steps + full options)
components/ui, site, bag      controls, header (logo + bag), bag drawer
lib/rings/                    registry + one definition per ring type: options, zod schema, describe, price, volume bounds
lib/studio.ts                 studio surfaces shared by every ring
engines/lettered/             the Lettered engine (headless; see engines/lettered/HANDOFF.md)
```

**Add a ring type:** write its engine in `engines/<id>/` (same `mount`/`set`/events contract, HANDOFF §10), a definition in `lib/rings/<id>.ts`, a panel in `components/rings/<id>/`, then register it in `lib/rings/registry.ts` and `components/configurator/panels.ts`. It is served at `/rings/<id>`; set `FEATURED_RING` to change the home page.

The engines are served unbundled from `public/engines/` (the STL worker is built from `Function.toString()`, which a minifier would break); `scripts/build-engine.mjs` assembles them before every `dev`/`build`.

## Hosting

- **Preview (current):** the static build is published as a private Claude artifact (slug `0287cf2e-29d3-4678-88ce-c4956fbc21ed`). Checkout is switched off there. To update: `npm run build:artifact`, then republish every file in `artifact/`.
- **Live:** any Node host. On Vercel, import the repo, keep the defaults and add the environment variables above.
