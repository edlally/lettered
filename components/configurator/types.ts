import type { AnalysisInfo, RingInfo, StlEvent, StructureInfo } from '@/components/engine/types';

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
  actions: {
    resetView: () => void;
    saveImage: () => void;
    downloadSTL: (quality: number) => void;
    copyLink: () => void;
  };
}
