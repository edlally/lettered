'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBag } from '@/components/bag/BagProvider';
import type { AnalysisInfo, EngineListener, Insets, RingInfo, StlEvent, StructureInfo } from '@/components/engine/types';
import { useRingEngine } from '@/components/engine/useRingEngine';
import { blobToDataURL, saveBlob } from '@/lib/download';
import { designOf, RINGS, type RingId } from '@/lib/rings/registry';
import type { AnyRing } from '@/lib/rings/types';
import { decodeDesign, encodeDesign } from '@/lib/share';
import { asset } from '@/lib/site';
import { SURFACES } from '@/lib/studio';
import { PANELS } from './panels';

/** Panel geometry. Must match --panel-w and the mobile sheet height in app/globals.css. */
const PANEL_W = 352;
const SHEET_VH = 0.5;
const MOBILE_BP = 900;
/** How long the ring is shown on its own before the options appear. */
const REVEAL_MS = 1500;

type Phase = 'loading' | 'reveal' | 'guide' | 'full';

/** Screen space the UI covers; the engine frames the ring in what is left. */
function layoutInsets(): Insets {
  const w = window.innerWidth, h = window.innerHeight;
  if (w >= MOBILE_BP) return { right: PANEL_W + Math.min(56, Math.max(20, w * 0.032)) + 24 };
  return { top: 56, bottom: Math.round(h * SHEET_VH) + 12 };
}

function readSharedDesign(ringId: string): Record<string, unknown> | null {
  try {
    const token = new URLSearchParams(window.location.search).get('d');
    const dec = token ? decodeDesign(token) : null;
    return dec && dec.ringId === ringId ? dec.design : null;
  } catch {
    return null;
  }
}

export function Configurator({ ringId }: { ringId: RingId }) {
  const def = RINGS[ringId] as AnyRing;
  const Panel = PANELS[ringId];
  const bag = useBag();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const statusTimer = useRef(0);
  const sharedRef = useRef<Record<string, unknown> | null>(null);
  const revealedRef = useRef(false);

  const [params, setParams] = useState<Record<string, unknown>>(() => ({ ...def.defaults, ...def.viewDefaults }));
  const [phase, setPhase] = useState<Phase>('loading');
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const [ring, setRing] = useState<RingInfo | null>(null);
  const [structure, setStructure] = useState<StructureInfo | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisInfo | null>(null);
  const [volume, setVolume] = useState<number | null>(null);
  const [pricePending, setPricePending] = useState(true);
  const [stl, setStl] = useState<StlEvent | null>(null);
  const [adding, setAdding] = useState(false);
  const [hint, setHint] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);

  const say = useCallback((msg: string) => setToast(msg), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  /* subtle render status: visible only while it changes */
  const status = useCallback((text: string | null) => {
    const el = statusRef.current;
    if (!el) return;
    window.clearTimeout(statusTimer.current);
    if (!text) {
      el.classList.remove('is-on');
      return;
    }
    el.textContent = text;
    el.classList.add('is-on');
    statusTimer.current = window.setTimeout(() => el.classList.remove('is-on'), 1400);
  }, []);

  const reveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    setVisible(true);
  }, []);

  const onEvent: EngineListener = (type, data) => {
    switch (type) {
      case 'ready': {
        const state = (data as { state: Record<string, unknown> }).state;
        if (process.env.NODE_ENV !== 'production' && def.checkCatalog && apiRef.current) {
          const drift = def.checkCatalog(apiRef.current.catalog());
          if (drift.length) console.warn(`[${def.id}] options the engine does not know: ${drift.join(', ')}`);
        }
        setParams((p) => Object.fromEntries(Object.keys(p).map((k) => [k, k in state ? state[k] : p[k]])));
        setPhase('reveal');
        window.setTimeout(reveal, 900);
        break;
      }
      case 'busy':
        if (data) {
          setPricePending(true);
          status('Shaping');
        }
        break;
      case 'ring': setRing(data as RingInfo); break;
      case 'structure': setStructure(data as StructureInfo); break;
      case 'analysis': setAnalysis(data as AnalysisInfo); break;
      case 'volume':
        setVolume((data as { mm3: number }).mm3);
        setPricePending(false);
        break;
      case 'samples': {
        const { count, max } = data as { count: number; max: number };
        if (count >= 6) reveal();
        if (count > 0 && count < max) status(`Rendering · ${count}`);
        else if (count >= max) status(null);
        break;
      }
      case 'stl': setStl(data as StlEvent); break;
      case 'interact': setHint(false); break;
      case 'error': {
        const e = data as { message: string; recoverable?: boolean };
        if (e.recoverable) say(e.message);
        else setFatal(e.message);
        break;
      }
    }
  };

  const apiRef = useRingEngine({
    ringId,
    src: asset(`engines/${def.engine}`),
    canvasRef,
    initial: () => {
      sharedRef.current = readSharedDesign(ringId);
      return { ...def.defaults, ...def.viewDefaults, ...(sharedRef.current ?? {}) };
    },
    insets: layoutInsets,
    onEvent,
  });

  /* keep the ring framed beside the panel */
  useEffect(() => {
    const onResize = () => apiRef.current?.setInsets(layoutInsets());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [apiRef]);

  /* intro: ring alone first, then the options */
  useEffect(() => {
    if (phase !== 'reveal') return;
    const t = setTimeout(() => setPhase(sharedRef.current ? 'full' : 'guide'), REVEAL_MS);
    return () => clearTimeout(t);
  }, [phase]);

  const uiOn = phase === 'guide' || phase === 'full';
  useEffect(() => {
    document.documentElement.dataset.ui = uiOn ? 'on' : 'off';
    if (!uiOn) return;
    setHint(true);
    const t = setTimeout(() => setHint(false), 7000);
    return () => clearTimeout(t);
  }, [uiOn]);

  /* returning from a cancelled Stripe checkout */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('checkout') !== 'cancelled') return;
    q.delete('checkout');
    window.history.replaceState(null, '', window.location.pathname + (q.size ? `?${q}` : ''));
    say('Checkout cancelled — your bag is still here.');
    bag.open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* surface tone drives the page background and the light/dark glass */
  const surface = String(params.surface ?? '');
  useEffect(() => {
    const meta = SURFACES.find((s) => s.id === surface);
    if (!meta) return;
    document.documentElement.dataset.tone = meta.tone;
    document.documentElement.style.setProperty('--stage-bg', meta.bg);
  }, [surface]);

  const update = useCallback((patch: Record<string, unknown>) => {
    setParams((p) => ({ ...p, ...patch }));
    apiRef.current?.set(patch);
  }, [apiRef]);

  const designResult = useMemo(() => designOf(def, params), [def, params]);
  const design = designResult.success ? (designResult.data as Record<string, unknown>) : null;
  const price = design && volume != null ? def.price(design, volume) : null;
  const grams = design && volume != null ? def.grams(design, volume) : null;
  const canBuy = !!design && !!ring?.ok && price != null && !pricePending;

  const onAddToBag = useCallback(async () => {
    const api = apiRef.current;
    if (!api || !design || volume == null || !canBuy) return;
    setAdding(true);
    try {
      const blob = await api.snapshot({ size: 360, type: 'image/jpeg', quality: 0.86 });
      const thumb = blob ? await blobToDataURL(blob) : null;
      const { title, details } = def.describe(design);
      bag.add({ ringId: def.id, ringVersion: def.version, design, volumeMm3: volume, price: def.price(design, volume), title, details, thumb });
      bag.open();
    } finally {
      setAdding(false);
    }
  }, [apiRef, design, volume, canBuy, def, bag]);

  const slug = String(params.text ?? '').trim().replace(/[^A-Z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'ring';
  const actions = useMemo(() => ({
    resetView: () => apiRef.current?.resetView(),
    saveImage: async () => {
      const blob = await apiRef.current?.snapshot();
      if (!blob) return;
      const r = await saveBlob(blob, `${def.id}-${slug}.png`);
      if (r === 'failed') say('The image could not be saved here.');
    },
    downloadSTL: (q: number) => { void apiRef.current?.exportSTL(q); },
    copyLink: async () => {
      if (!design) return;
      const url = `${window.location.origin}${window.location.pathname}?d=${encodeDesign(def.id, def.version, design)}`;
      try {
        await navigator.clipboard.writeText(url);
        say('Link copied');
      } catch {
        say('Copying is not available here.');
      }
    },
  }), [apiRef, def, slug, design, say]);

  return (
    <>
      <div className="stage">
        <canvas id="gl" ref={canvasRef} className={visible ? 'is-visible' : ''} aria-label={`3D preview of your ${def.name} ring. Drag to rotate, scroll or pinch to zoom.`} role="img" />
        <div className={`loader${visible ? ' is-done' : ''}`} aria-hidden><i /></div>
      </div>

      <div className={`panel${uiOn ? ' is-in' : ''}${phase === 'full' ? ' is-full' : ''}`} aria-hidden={!uiOn} inert={!uiOn}>
        {uiOn && (
          <Panel
            phase={phase === 'full' ? 'full' : 'guide'}
            step={step}
            setStep={setStep}
            finishGuide={() => setPhase('full')}
            params={params}
            update={update}
            ring={ring}
            structure={structure}
            analysis={analysis}
            price={price}
            grams={grams}
            pricePending={pricePending}
            canBuy={canBuy}
            adding={adding}
            onAddToBag={onAddToBag}
            stl={stl}
            actions={actions}
          />
        )}
      </div>

      <div className="status" ref={statusRef} aria-hidden />
      <p className={`hint${hint ? ' is-on' : ''}`} aria-hidden>Drag to rotate · Scroll or pinch to zoom</p>
      <div className={`toast${toast ? ' is-on' : ''}`} role="status" aria-live="polite">{toast}</div>
      {fatal && (
        <div className="fatal" role="alert">
          <div>
            <h2>The 3D preview can’t run here</h2>
            <p>{fatal}</p>
            <p className="fine">Try a recent version of Chrome, Edge, Firefox or Safari.</p>
          </div>
        </div>
      )}
    </>
  );
}
