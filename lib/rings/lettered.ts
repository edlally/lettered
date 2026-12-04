import { z } from 'zod';
import type { RingDefinition } from './types';

/* Option catalogues. The ids must match the engine's (engines/lettered/engine.js: FONTS, METALS, FINISH);
   checkCatalog below reports drift in the browser console. */
export const FONTS = [
  { id: 'archivo', label: 'Block' },
] as const;

export const METALS = [
  { id: 'yellow', label: 'Yellow gold', swatch: 'linear-gradient(135deg,#ffe9a8,#d9a63a 55%,#8f661b)', density: 15.6 },
  { id: 'rose', label: 'Rose gold', swatch: 'linear-gradient(135deg,#ffd9c9,#d89480 55%,#8f5444)', density: 15.0 },
  { id: 'white', label: 'White gold', swatch: 'linear-gradient(135deg,#ffffff,#cfcac1 55%,#8d8981)', density: 15.8 },
  { id: 'platinum', label: 'Platinum', swatch: 'linear-gradient(135deg,#f2f0ee,#aaa8a4 55%,#6b6965)', density: 20.5 },
  { id: 'silver', label: 'Silver', swatch: 'linear-gradient(135deg,#ffffff,#d6d6d6 55%,#8e8e8e)', density: 10.4 },
  { id: 'black', label: 'Black steel', swatch: 'linear-gradient(135deg,#6a6a6e,#26262a 55%,#0b0b0d)', density: 8.0 },
] as const;

export const FINISHES = [
  { id: 'polished', label: 'Polished' },
  { id: 'satin', label: 'Satin' },
  { id: 'matte', label: 'Matte' },
] as const;

export const GAPS = [
  { id: 'low', label: 'Low' },
  { id: 'mid', label: 'Mid' },
  { id: 'close', label: 'Touch' },
] as const;

export const TEXT_MAX = 24;
export const cleanText = (v: string) => v.toUpperCase().replace(/[^A-Z0-9 &+\-#/@$]/g, '').slice(0, TEXT_MAX);

/* ── Ring sizes ── UK (BS 6820) letters are the main scale: A = 0, B = 1, … in half sizes; the inside circumference is
   37.5 mm + 1.25 mm a size (the engine uses the same formula). EU sizes are the circumference in mm; US sizes are shown
   alongside, to the nearest quarter. The preview is drawn at UK N until the customer picks a size in the bag. */
export const PREVIEW_UK = 13;
export const ukCircumference = (uk: number) => 37.5 + 1.25 * uk;
export const ringDiameter = (uk: number) => ukCircumference(uk) / Math.PI;
export const ukLabel = (uk: number) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(uk)] + (uk % 1 >= 0.5 ? '½' : '');
export const euSize = (uk: number) => Math.round(ukCircumference(uk));
export const usSize = (uk: number) => Math.max(0, Math.round(((ringDiameter(uk) - 11.63) / 0.8128) * 4) / 4);
const quarters = (v: number) => {
  const w = Math.floor(v), f = v - w;
  return (w || f === 0 ? String(w) : '') + (f === 0.25 ? '¼' : f === 0.5 ? '½' : f === 0.75 ? '¾' : '');
};
export const usLabel = (uk: number) => quarters(usSize(uk));
/** "EU 54 · US 6¾": shown quietly beside the UK size. */
export const sizeAlso = (uk: number) => `EU\u00a0${euSize(uk)} · US\u00a0${usLabel(uk)}`;
/** The sizes a customer can pick (F to Z, in half sizes). */
export const UK_SIZES: number[] = Array.from({ length: 41 }, (_, i) => 5 + i / 2);
/** Older links and bags carried US sizes. */
export const usToUk = (us: number) => Math.round(((((11.63 + 0.8128 * us) * Math.PI) - 37.5) / 1.25) * 2) / 2;

export const RANGES = {
  uk: { min: 5, max: 25, step: 0.5 },
  width: { min: 4, max: 12, step: 0.5 },
  thick: { min: 1.4, max: 3.2, step: 0.1 },
  shank: { min: 15, max: 100, step: 5 },
} as const;

const ids = <T extends readonly { id: string }[]>(list: T) =>
  list.map((x) => x.id) as unknown as readonly [T[number]['id'], ...T[number]['id'][]];
const stepped = ({ min, max, step }: { min: number; max: number; step: number }) =>
  z.number().min(min).max(max).refine((v) => Math.abs((v - min) / step - Math.round((v - min) / step)) < 1e-6, 'Not a valid step');

/** A bar the customer adds. Between two pieces: k is the gap (0 = between the first two letters). Inside one letter
    (bridging two of its strokes where the space between is open, e.g. the arms of a V): l is the piece, x where across it
    (0 = left ink edge, 1 = right). y is the height in mm from the mid-plane. */
export const MAX_CONNECTORS = 8;
const connY = z.number().min(-8).max(8);
const connector = z.union([
  z.strictObject({ k: z.number().int().min(0).max(63), y: connY }),
  z.strictObject({ l: z.number().int().min(0).max(63), x: z.number().min(0).max(1), y: connY }),
]);

/** Automatic bars the customer removed, each as gap + the two pieces it joined ("3EV"; "~" is the back band), so an
    edited word never loses a bar at a joint the customer hasn't seen. */
export const MAX_REMOVED_BARS = 8;
const barKey = z.string().regex(/^\d{1,2}[A-Z0-9 &+\-#/@$~]{2}$/);
/** noBars after removing the automatic bar `key`. Entries that no longer match a bar on the ring are let go; null when the
    list is full. */
export function removeBar(noBars: readonly string[], key: string, bars?: readonly { key: string }[] | null): string[] | null {
  const live = bars ? noBars.filter((k) => bars.some((b) => b.key === k)) : [...noBars];
  if (live.includes(key)) return live;
  if (live.length >= MAX_REMOVED_BARS) return null;
  return [...live, key];
}
/** How a piece of the ring reads in a sentence: a letter, the space between words, or the back band. */
export const pieceName = (c: string | null | undefined) => (c === 'band' ? 'the band' : c && c.trim() ? c : 'the space');

export const letteredSchema = z.strictObject({
  text: z.string().max(TEXT_MAX).regex(/^[A-Z0-9 &+\-#/@$]*$/),
  repeat: z.boolean(),
  font: z.enum(ids(FONTS)).catch('archivo'), // links and bags from before Block became the only style still open
  gap: z.enum(ids(GAPS)),
  /** UK size; null until the customer picks one in the bag (checkout asks for it). */
  uk: stepped(RANGES.uk).nullable(),
  width: stepped(RANGES.width),
  thick: stepped(RANGES.thick),
  shank: stepped(RANGES.shank),
  /** the plain back band runs on into the letters at its ends until it meets them on every row (no gap left) */
  bandFit: z.boolean().default(false), // designs from before the option keep the band as it was
  metal: z.enum(ids(METALS)),
  finish: z.enum(ids(FINISHES)),
  bars: z.boolean(),
  bevel: z.boolean(),
  conns: z.array(connector).max(MAX_CONNECTORS),
  noBars: z.array(barKey).max(MAX_REMOVED_BARS).default([]), // designs from before bars could be removed have none
});
export type LetteredDesign = z.infer<typeof letteredSchema>;

export const LETTERED_DEFAULTS: LetteredDesign = {
  text: 'FOREVER', repeat: false, font: 'archivo', gap: 'low', uk: null, width: 7, thick: 1.8, shank: 45, bandFit: false,
  metal: 'yellow', finish: 'polished', bars: true, bevel: true, conns: [], noBars: [],
};

/** Version 1 designs: US sizes, letter depth from 1.2 mm, apostrophes, no connectors. */
function migrate(d: Record<string, unknown>, from: number): Record<string, unknown> | null {
  if (from !== 1 || !d || typeof d !== 'object') return null;
  const { us, ...rest } = d as Record<string, unknown> & { us?: unknown };
  const text = typeof rest.text === 'string' ? rest.text : '';
  if (cleanText(text) !== text) return null; // an apostrophe: the letters (and the price) would change
  const thick = typeof rest.thick === 'number' ? Math.max(RANGES.thick.min, rest.thick) : rest.thick;
  const uk = typeof us === 'number' ? Math.min(RANGES.uk.max, Math.max(RANGES.uk.min, usToUk(us))) : null;
  return { ...rest, thick, uk, conns: [], noBars: [], bandFit: false };
}

/* ──────────────────────────────────────────────────────────────────────────────────────────────
   PLACEHOLDER PRICING — every number below is a stand-in. Set real prices before taking orders.
   price = base + metal weight × rate per gram × allowance, rounded up to the next £5 (VAT inclusive).
   ────────────────────────────────────────────────────────────────────────────────────────────── */
export const PRICING = {
  baseGBP: 145, // casting, hand finishing, packaging
  metalAllowance: 1.12, // extra metal for sprues and finishing loss
  ratePerGramGBP: { yellow: 72, rose: 72, white: 76, platinum: 42, silver: 1.8, black: 0.6 } as Record<LetteredDesign['metal'], number>,
  roundUpToGBP: 5,
};

/** Ids the site offers that the engine does not know (reported in the console on load). */
export function checkCatalog(c: { fonts: { id: string }[]; metals: string[]; finishes: string[] }): string[] {
  const miss = (mine: readonly { id: string }[], theirs: string[], what: string) =>
    mine.filter((x) => !theirs.includes(x.id)).map((x) => `${what} "${x.id}"`);
  return [...miss(FONTS, c.fonts.map((f) => f.id), 'font'), ...miss(METALS, c.metals, 'metal'), ...miss(FINISHES, c.finishes, 'finish')];
}

const label = <T extends readonly { id: string; label: string }[]>(list: T, id: string) => list.find((x) => x.id === id)?.label ?? id;

export const lettered: RingDefinition<LetteredDesign> = {
  id: 'lettered',
  version: 2,
  name: 'Lettered',
  tagline: 'Rings built from the letters themselves',
  engine: 'lettered.js',
  defaults: LETTERED_DEFAULTS,
  viewDefaults: { surface: 'studio', pose: 'lying', exposure: 1, heat: false, load: 20, lens: 'standard', fov: 170 },
  schema: letteredSchema,
  designKeys: ['text', 'repeat', 'font', 'gap', 'uk', 'width', 'thick', 'shank', 'bandFit', 'metal', 'finish', 'bars', 'bevel', 'conns', 'noBars'],
  migrate,
  size: {
    key: 'uk',
    options: UK_SIZES.map((uk) => ({ value: uk, label: ukLabel(uk), also: sizeAlso(uk) })),
    /* volume grows roughly with the mid-line circumference of the band */
    volumeScale: (d, to) => {
      const from = d.uk ?? PREVIEW_UK, rmid = (uk: number) => ringDiameter(uk) / 2 + d.thick / 2;
      return rmid(to) / rmid(from);
    },
  },
  describe(d) {
    const word = d.text.trim();
    return {
      title: word ? `Lettered ring · “${word}”` : 'Lettered plain band',
      details: [
        label(METALS, d.metal) + (d.finish === 'polished' ? '' : `, ${label(FINISHES, d.finish).toLowerCase()}`),
        `${d.width}\u00a0mm letters · ${d.thick}\u00a0mm deep${d.repeat ? ' · repeated' : ''}${d.conns.length ? ` · ${d.conns.length} connector${d.conns.length > 1 ? 's' : ''}` : ''}`,
      ],
    };
  },
  volumeBounds(d) {
    const rin = ringDiameter(d.uk ?? PREVIEW_UK) / 2, rout = rin + d.thick, annulus = Math.PI * (rout * rout - rin * rin);
    return [0.04 * annulus * d.width, 1.3 * annulus * (d.width + 0.6)];
  },
  grams(d, mm3) {
    const metal = METALS.find((m) => m.id === d.metal)!;
    return (mm3 / 1000) * metal.density;
  },
  price(d, mm3) {
    const gbp = PRICING.baseGBP + lettered.grams(d, mm3) * PRICING.ratePerGramGBP[d.metal] * PRICING.metalAllowance;
    return Math.ceil(gbp / PRICING.roundUpToGBP) * PRICING.roundUpToGBP * 100;
  },
  editableText: { key: 'text', clean: cleanText },
  checkCatalog,
};
