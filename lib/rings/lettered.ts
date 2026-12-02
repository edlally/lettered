import { z } from 'zod';
import type { RingDefinition } from './types';

/* Option catalogues. The ids must match the engine's (engines/lettered/engine.js: FONTS, METALS, FINISH);
   checkCatalog below reports drift in the browser console. */
export const FONTS = [
  { id: 'archivo', label: 'Block' },
  { id: 'anton', label: 'Tall' },
  { id: 'poppins', label: 'Round' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Slab' },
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

export const SUGGESTIONS = [
  { text: 'FOREVER', repeat: false },
  { text: 'LOVE', repeat: true },
  { text: 'MR & MRS', repeat: false },
  { text: 'EST 2026', repeat: false },
  { text: 'BEST FRIEND', repeat: false },
] as const;

export const TEXT_MAX = 24;
export const cleanText = (v: string) => v.toUpperCase().replace(/[^A-Z0-9 &+\-#'/@$]/g, '').slice(0, TEXT_MAX);
/** Inner diameter (mm) for a US size — the engine's formula. */
export const ringDiameter = (us: number) => 11.63 + 0.8128 * us;

export const RANGES = {
  us: { min: 3, max: 14, step: 0.5 },
  width: { min: 4, max: 12, step: 0.5 },
  thick: { min: 1.2, max: 3.2, step: 0.1 },
  shank: { min: 15, max: 100, step: 5 },
} as const;

const ids = <T extends readonly { id: string }[]>(list: T) =>
  list.map((x) => x.id) as unknown as readonly [T[number]['id'], ...T[number]['id'][]];
const stepped = ({ min, max, step }: { min: number; max: number; step: number }) =>
  z.number().min(min).max(max).refine((v) => Math.abs((v - min) / step - Math.round((v - min) / step)) < 1e-6, 'Not a valid step');

export const letteredSchema = z.strictObject({
  text: z.string().max(TEXT_MAX).regex(/^[A-Z0-9 &+\-#'/@$]*$/),
  repeat: z.boolean(),
  font: z.enum(ids(FONTS)),
  gap: z.enum(ids(GAPS)),
  us: stepped(RANGES.us),
  width: stepped(RANGES.width),
  thick: stepped(RANGES.thick),
  shank: stepped(RANGES.shank),
  metal: z.enum(ids(METALS)),
  finish: z.enum(ids(FINISHES)),
  bars: z.boolean(),
  bevel: z.boolean(),
});
export type LetteredDesign = z.infer<typeof letteredSchema>;

export const LETTERED_DEFAULTS: LetteredDesign = {
  text: 'FOREVER', repeat: false, font: 'archivo', gap: 'low', us: 7, width: 7, thick: 1.8, shank: 45,
  metal: 'yellow', finish: 'polished', bars: true, bevel: true,
};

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
  version: 1,
  name: 'Lettered',
  tagline: 'Rings built from the letters themselves',
  engine: 'lettered.js',
  defaults: LETTERED_DEFAULTS,
  viewDefaults: { surface: 'studio', pose: 'lying', exposure: 1, dof: 0.45, turn: false, heat: false, load: 20, lens: 'standard', fov: 170 },
  schema: letteredSchema,
  designKeys: ['text', 'repeat', 'font', 'gap', 'us', 'width', 'thick', 'shank', 'metal', 'finish', 'bars', 'bevel'],
  describe(d) {
    const word = d.text.trim();
    return {
      title: word ? `Lettered ring · “${word}”` : 'Lettered plain band',
      details: [
        label(METALS, d.metal) + (d.finish === 'polished' ? '' : `, ${label(FINISHES, d.finish).toLowerCase()}`),
        `${label(FONTS, d.font)} lettering${d.repeat ? ', repeated' : ''}`,
        `US\u00a0${d.us} · Ø\u00a0${ringDiameter(d.us).toFixed(1)}\u00a0mm`,
        `${d.width}\u00a0mm band · ${d.thick}\u00a0mm deep`,
      ],
    };
  },
  volumeBounds(d) {
    const rin = ringDiameter(d.us) / 2, rout = rin + d.thick, annulus = Math.PI * (rout * rout - rin * rin);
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
