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
  params: Record<string, unknown>;
  update: (patch: Record<string, unknown>) => void;
  ring: RingInfo | null;
  structure: StructureInfo | null;
  editing: boolean;
  onClose: () => void;
}
