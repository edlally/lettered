import { HDRIS } from '@/generated/hdri';
import { asset } from './site';

/** The studio every ring is shown in (shared by all ring engines).
    bg is the rendered environment's average colour, used behind the canvas so the page and the render blend. */
export const SURFACES = [
  { id: 'studio', label: 'Studio', swatch: '#d4d3d0', bg: '#cccbca', tone: 'light' },
  { id: 'onyx', label: 'Onyx', swatch: '#151515', bg: '#3d3c3f', tone: 'dark' },
  { id: 'blush', label: 'Blush', swatch: '#c9a49c', bg: '#d0c9c7', tone: 'light' },
] as const;
export type SurfaceId = (typeof SURFACES)[number]['id'];

/** Camera lenses. The fisheye is an equisolid-angle projection traced per ray (see the engine HANDOFF §5.3). */
export const LENSES = [
  { id: 'standard', label: 'Standard' },
  { id: 'fisheye', label: 'Fisheye' },
] as const;
export const FOV_RANGE = { min: 120, max: 180, step: 5 } as const;

export const POSES = [
  { id: 'lying', label: 'Flat' },
  { id: 'standing', label: 'Standing' },
] as const;

/** Lighting: the studio's soft boxes, or an environment image (HDRI) from public/hdri/ when there is one. */
export const LIGHTS = [
  { id: 'hdri', label: 'HDRI' },
  { id: 'studio', label: 'Studio' },
] as const;
export const HDRI_OPTIONS = HDRIS.map((h) => ({ id: asset(`hdri/${h.file}`), label: h.label }));
/** View defaults for lighting: the first HDRI if there is one. */
export const LIGHT_DEFAULTS = {
  light: HDRI_OPTIONS.length ? 'hdri' : 'studio',
  hdri: HDRI_OPTIONS[0]?.id ?? '',
  hdriRot: 0,
};
