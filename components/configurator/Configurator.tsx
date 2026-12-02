'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useBag } from '@/components/bag/BagProvider';
import type { AnalysisInfo, BBox, EngineListener, Insets, RingInfo, RingPart, StlEvent, StructureInfo } from '@/components/engine/types';
import { useRingEngine } from '@/components/engine/useRingEngine';
import { blobToDataURL, saveBlob } from '@/lib/download';
import { designOf, RINGS, type RingId } from '@/lib/rings/registry';
import type { AnyRing } from '@/lib/rings/types';
import { decodeDesign, encodeDesign } from '@/lib/share';
import { ENGINE_VERSIONS } from '@/generated/engines';
import { asset, DEPLOY_TARGET } from '@/lib/site';
import { LENSES, SURFACES } from '@/lib/studio';
import { PANELS, PART_SECTION } from './panels';

/** Panel geometry. Must match --panel-w and the mobile sheet height in app/globals.css. */
const PANEL_W = 352;
const SHEET_VH = 0.5;
const MOBILE_BP = 900;
/** How long the ring is shown on its own before the options appear. */
const REVEAL_MS = 1500;

type Phase = 'loading' | 'reveal' | 'guide' | 'full';
type Selection = { part: RingPart; bbox: BBox | null; nonce: number };
const CARD_W = 292;
const isPhone = () => window.innerWidth < MOBILE_BP;

/** Where the part card goes: beside the selected part, inside the space the panel leaves free. */
function cardPlacement(b: BBox | null): { left: number; top: number } {
  const W = window.innerWidth, H = window.innerHeight, freeR = W - (layoutInsets().right ?? 0), m = 20;
  if (!b) return { left: m, top: 96 };
  let left = b.x1 + 28;
  if (left + CARD_W > freeR - m) left = b.x0 - 28 - CARD_W;
  left = Math.max(m, Math.min(left, freeR - m - CARD_W));
  const top = Math.max(84, Math.min((b.y0 + b.y1) / 2 - 150, H - m - 340));
  return { left, top };
}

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
  const { Panel, PartCard } = PANELS[ringId];
  const bag = useBag();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const editRef = useRef<HTMLInputElement>(null);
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
  const [selection, setSelection] = useState<Selection | null>(null);
  const [editing, setEditing] = useState(false);
  const [focus, setFocus] = useState<{ section: string; nonce: number } | null>(null);
  const hintText = def.editableText ? 'Click the letters to type · Drag to rotate' : 'Click the ring to edit · Drag to rotate';
  const paramsRef = useRef(params);
  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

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
      case 'params': setParams((p) => ({ ...p, ...(data as Record<string, unknown>) })); break;
      case 'select': {
        const s = data as { part: RingPart | null; bbox?: BBox | null; caret?: number | null };
        if (!s.part) {
          closeSelection(false);
          break;
        }
        setSelection({ part: s.part, bbox: s.bbox ?? null, nonce: Date.now() });
        if (isPhone()) setFocus({ section: PART_SECTION[s.part] ?? s.part, nonce: Date.now() });
        if (s.part === 'letters' && def.editableText) beginEditing(s.caret ?? null);
        else editRef.current?.blur();
        setHint(false);
        break;
      }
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
    // the version stamp makes browsers fetch a new engine after every rebuild (the static preview is republished whole instead)
    src: asset(`engines/${def.engine}`) + (DEPLOY_TARGET === 'server' && ENGINE_VERSIONS[def.id] ? `?v=${ENGINE_VERSIONS[def.id]}` : ''),
    canvasRef,
    overlayRef,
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

  /* clicking the ring in 3D: on as soon as the options appear (the part card waits for the full panel) */
  const full = phase === 'full';
  useEffect(() => {
    apiRef.current?.setInteractive(uiOn);
  }, [uiOn, apiRef]);

  /* typing on the ring: a hidden input holds the word; the engine draws the caret on the letters */
  const beginEditing = useCallback((caret: number | null) => {
    const el = editRef.current, key = def.editableText?.key;
    if (!el || !key) return;
    const text = String(paramsRef.current[key] ?? '');
    const c = Math.max(0, Math.min(caret ?? text.length, text.length));
    el.value = text;
    el.focus({ preventScroll: true });
    el.setSelectionRange(c, c);
    setEditing(true);
    apiRef.current?.setEditing({ active: true, caret: c });
  }, [def, apiRef]);
  const syncCaret = useCallback(() => {
    const el = editRef.current;
    if (el && document.activeElement === el) apiRef.current?.setEditing({ active: true, caret: el.selectionStart ?? el.value.length });
  }, [apiRef]);
  const onEditInput = useCallback((e: FormEvent<HTMLInputElement>) => {
    const el = e.currentTarget, et = def.editableText;
    if (!et) return;
    const raw = el.value, at = el.selectionStart ?? raw.length;
    const value = et.clean(raw), caret = Math.min(et.clean(raw.slice(0, at)).length, value.length);
    if (value !== raw) {
      el.value = value;
      el.setSelectionRange(caret, caret);
    }
    setParams((p) => ({ ...p, [et.key]: value }));
    apiRef.current?.set({ [et.key]: value });
    apiRef.current?.setEditing({ active: true, caret });
  }, [def, apiRef]);
  const closeSelection = useCallback((tellEngine = true) => {
    if (tellEngine) apiRef.current?.select(null);
    editRef.current?.blur();
    setSelection(null);
    setEditing(false);
  }, [apiRef]);
  useEffect(() => {
    if (!selection) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && document.activeElement !== editRef.current) closeSelection(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selection, closeSelection]);

  /* overlay colours follow the studio surface: very dark grey on light floors, soft light grey on Onyx */
  const tone = SURFACES.find((s) => s.id === params.surface)?.tone ?? 'light';
  useEffect(() => {
    const font = `500 12px ${getComputedStyle(document.body).fontFamily}`;
    apiRef.current?.setOverlayStyle(tone === 'dark'
      ? { line: 'rgba(228,225,219,0.85)', wall: 'rgba(255,255,255,0.05)', ink: '#f2efe9', halo: 'rgba(20,19,18,0.75)', label: '#f2efe9', labelBg: 'rgba(28,27,26,0.85)', font }
      : { line: 'rgba(38,38,40,0.92)', wall: 'rgba(38,38,40,0.045)', ink: '#1d1d1f', halo: 'rgba(255,255,255,0.9)', label: '#1d1d1f', labelBg: 'rgba(255,255,255,0.88)', font });
  }, [tone, visible, apiRef]);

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
        <canvas id="gl" ref={canvasRef} className={visible ? 'is-visible' : ''} aria-label={`3D preview of your ${def.name} ring. Drag to rotate, scroll or pinch to zoom, click a part to edit it.`} role="img" />
        <canvas className="overlay" ref={overlayRef} aria-hidden />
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
            focus={focus}
            actions={actions}
          />
        )}
      </div>

      {def.editableText && (
        <input
          ref={editRef}
          className="ghost-input"
          aria-label="Edit the word on the ring"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={64}
          style={selection?.bbox ? { left: selection.bbox.x0, top: selection.bbox.y0 } : undefined}
          onInput={onEditInput}
          onKeyUp={syncCaret}
          onSelect={syncCaret}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeSelection();
            else if (e.key === 'Enter') e.currentTarget.blur();
          }}
          onBlur={() => {
            setEditing(false);
            apiRef.current?.setEditing({ active: false });
          }}
        />
      )}

      {full && selection && !isPhone() && (
        <div key={selection.nonce} className="part-card" style={cardPlacement(selection.bbox)} role="dialog" aria-label="Edit this part of the ring">
          <PartCard part={selection.part} params={params} update={update} ring={ring} structure={structure} editing={editing} onClose={() => closeSelection()} />
        </div>
      )}

      {uiOn && 'lens' in params && (
        <div className="viewbar" role="toolbar" aria-label="View">
          <div className="seg" role="radiogroup" aria-label="Lens">
            {LENSES.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={params.lens === l.id} className={params.lens === l.id ? 'on' : ''} onClick={() => update({ lens: l.id })}>{l.label}</button>
            ))}
          </div>
          <button type="button" className={`vb-btn${params.turn ? ' on' : ''}`} aria-pressed={!!params.turn} onClick={() => update({ turn: !params.turn })}>Rotate</button>
          <button type="button" className="vb-btn" onClick={actions.resetView}>Reset view</button>
        </div>
      )}

      <div className="status" ref={statusRef} aria-hidden />
      <p className={`hint${hint ? ' is-on' : ''}`} aria-hidden>{hintText}</p>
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
