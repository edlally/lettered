/** Contract between the site and a headless ring engine (see engines/<id>/HANDOFF.md §10). */
export interface Insets { top?: number; right?: number; bottom?: number; left?: number }
export type RingPart = 'letters' | 'band';
export interface BBox { x0: number; y0: number; x1: number; y1: number }

export interface RingInfo {
  ok: boolean; pieces: number; mode: 'plain' | 'shank' | 'cyc'; diameter: number; letterHeight: number;
  letterScale: number; repeats: number; widthScale: number; shank: number | null;
  /** width of the plain back band (mm), when there is one */
  bandWidth?: number | null;
}
export interface StructureInfo { mode: string; joints: number; weak: number; bars: number }
export type AnalysisInfo =
  | { state: 'busy' }
  | { state: 'done'; verdict: 'good' | 'marginal' | 'weak' | 'broken'; broken: boolean; safety: number; peakMPa: number; load: number;
      yieldMPa: number; bars: number; weakUnreinforced: number; worst: { a: string; b: string; mpa: number; bar: boolean } | null };
export interface StlStats { ok: boolean; triangles: number; volume_mm3: number; grams: number; file: string; bytes: number; shells: number }
export interface Delivery { how: 'saved' | 'file' | 'declined' | 'busy' | 'blocked' | 'none'; name?: string; code?: string }
export type StlEvent =
  | { phase: 'progress'; progress: number }
  | { phase: 'done'; stats: StlStats; delivery: Delivery }
  | { phase: 'error'; message: string };

export interface EngineEvents {
  ready: { id: string; version: number; state: Record<string, unknown> };
  busy: boolean;
  ring: RingInfo;
  structure: StructureInfo;
  analysis: AnalysisInfo;
  volume: { mm3: number };
  samples: { count: number; max: number };
  stl: StlEvent;
  interact: { kind: 'pointer' | 'zoom' };
  hover: { part: RingPart | null };
  select: { part: RingPart | null; bbox?: BBox | null; caret?: number | null };
  /** a parameter the engine changed itself (e.g. band width from the gumball) */
  params: Record<string, unknown>;
  error: { message: string; recoverable?: boolean };
}
export type EngineEventType = keyof EngineEvents;
export type EngineListener = <T extends EngineEventType>(type: T, data: EngineEvents[T]) => void;

export interface RingEngineApi {
  id: string;
  version: number;
  set(patch: Record<string, unknown>): Record<string, unknown>;
  get(): Record<string, unknown>;
  setInsets(insets: Insets): void;
  /** hover / click parts in 3D, gumball, caret (overlay canvas required) */
  setInteractive(on: boolean): void;
  setEditing(o: { active: boolean; caret?: number }): void;
  select(part: RingPart | null): BBox | null;
  setOverlayStyle(s: Partial<{ line: string; wall: string; ink: string; halo: string; accent: string; label: string; labelBg: string; font: string }>): void;
  resetView(): void;
  snapshot(o?: { size?: number; type?: string; quality?: number; crop?: number }): Promise<Blob | null>;
  exportSTL(quality: number): Promise<StlStats | null>;
  saveSTLAgain(): Promise<Delivery>;
  catalog(): { fonts: { id: string; label: string; family: string }[]; metals: string[]; finishes: string[]; surfaces: string[] };
  dispose(): void;
}

export interface RingEngineFactory {
  id: string;
  version: number;
  mount(o: { canvas: HTMLCanvasElement; overlay?: HTMLCanvasElement | null; initial?: Record<string, unknown>; insets?: Insets; on: (type: string, data: unknown) => void }): RingEngineApi | null;
}

declare global {
  interface Window { RingEngines?: Record<string, RingEngineFactory> }
}
