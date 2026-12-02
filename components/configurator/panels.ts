import type { ComponentType } from 'react';
import type { RingId } from '@/lib/rings/registry';
import { LetteredPanel } from '@/components/rings/lettered/LetteredPanel';
import type { PanelProps } from './types';

/** The options panel for each ring type. */
export const PANELS: Record<RingId, ComponentType<PanelProps>> = {
  lettered: LetteredPanel,
};
