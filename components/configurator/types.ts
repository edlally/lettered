import type { AnalysisInfo, RingInfo, RingPart, StlEvent, StructureInfo } from '@/components/engine/types';

/** What the shared configurator hands to a ring type's panel. */
export interface PanelProps {
  phase: 'guide' | 'full';
  step: number;
  setStep: (i: number) => void;
  finishGuide: () => void;
  params: Record<string, unknown>;
  update: (patch: Record<string, unknown>) => void;
  ring: RingInfo | null;
  structure: StructureInfo | null;
  analysis: AnalysisInfo | null;
  price: number | null;
  grams: number | null;
  pricePending: boolean;
  canBuy: boolean;
  adding: boolean;
  onAddToBag: () => void;
  stl: StlEvent | null;
  /** scroll a section into view (phones: tapping a part of the ring) */
  focus: { section: string; nonce: number } | null;
  tool: string | null;
  setTool: (tool: 'connector' | null) => void;
  actions: {
    resetView: () => void;
    saveImage: () => void;
    downloadSTL: (quality: number) => void;
    copyLink: () => void;
  };
}

/** The small card shown next to a part of the ring the customer clicked (desktop). */
export interface PartCardProps {
  part: RingPart;
  /** for a connector: its position in the list; for an automatic bar: its gap. pair: the pieces it joins; barKey: the
      bar's entry for noBars (removing it) */
  index?: number;
  pair?: { a: string; b: string } | null;
  barKey?: string;
  params: Record<string, unknown>;
  update: (patch: Record<string, unknown>) => void;
  ring: RingInfo | null;
  structure: StructureInfo | null;
  editing: boolean;
  onClose: () => void;
  /** the connector placing tool (null when off) */
  tool: string | null;
  setTool: (tool: 'connector' | null) => void;
}
