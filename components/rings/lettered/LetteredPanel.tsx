'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PanelProps, PartCardProps } from '@/components/configurator/types';
import { PartCardFrame } from '@/components/ui/PartCard';
import { Chips, Section, Segmented, Slider, Swatches, Toggle } from '@/components/ui/controls';
import { Guide, type GuideStep } from '@/components/ui/Guide';
import { formatPrice } from '@/lib/money';
import type { RingInfo } from '@/components/engine/types';
import { cleanText, FINISHES, FONTS, GAPS, MAX_CONNECTORS, MAX_REMOVED_BARS, METALS, pieceName, RANGES, removeBar, SUGGESTIONS, TEXT_MAX } from '@/lib/rings/lettered';
import { FOV_RANGE, type LENSES, POSES, SURFACES, type SurfaceId } from '@/lib/studio';

type Id<T extends readonly { id: string }[]> = T[number]['id'];
type Conn = { k: number; y: number } | { l: number; x: number; y: number };
/** Everything the Lettered engine takes: the product (see LetteredDesign) plus the studio view. */
type LetteredParams = {
  text: string; repeat: boolean; font: Id<typeof FONTS>; gap: Id<typeof GAPS>; uk: number | null; width: number; thick: number; shank: number;
  metal: Id<typeof METALS>; finish: Id<typeof FINISHES>; bars: boolean; bevel: boolean; conns: Conn[]; noBars: string[];
  surface: SurfaceId; pose: Id<typeof POSES>; exposure: number; turn: boolean; heat: boolean; load: number;
  lens: Id<typeof LENSES>; fov: number;
};

const mm = (x: number) => `${x.toFixed(1)} mm`;
/** Width of the plain back band: `shank` is a % of the letter height (same sum as the engine's gumball label). */
const bandMM = (v: LetteredParams, r: RingInfo | null) => (v.shank / 100) * (r?.letterHeight ?? v.width);
const pieceShort = (c: string) => (c === 'band' ? 'band' : c.trim() || '·');
const pairText = (a?: string | null, b?: string | null, none = 'Connector') => (a && b ? `${pieceShort(a)}\u2013${pieceShort(b)}` : a ? `inside ${a}` : none);
/** Why a connector in the list isn't on the ring right now. */
const CONN_WHY: Record<string, string> = { joined: 'not needed here now', twice: 'this gap has one', room: 'no room here now', closed: 'space closed now' };
type TabId = 'design' | 'strength' | 'studio';
const TABS: { id: TabId; label: string }[] = [
  { id: 'design', label: 'Design' }, { id: 'strength', label: 'Strength' }, { id: 'studio', label: 'Studio' },
];
const SEC_TAB: Record<string, TabId> = {
  word: 'design', metal: 'design', stress: 'strength', supports: 'strength', proportions: 'strength',
  studio: 'studio', share: 'studio',
};
const STL_QUALITY = [
  { id: '0.12', label: 'Draft' },
  { id: '0.08', label: 'Standard' },
  { id: '0.055', label: 'Fine' },
] as const;

/** Why a connector can't be added right now (or null if it can). A gap takes one only while it is open: the two pieces
    don't join by their own shape and no bar closes it. */
function connBlock(v: LetteredParams, r: RingInfo | null): string | null {
  if (v.conns.length >= MAX_CONNECTORS) return `Up to ${MAX_CONNECTORS} connectors.`;
  if (r && !r.connSpots) {
    return r.bars?.some((b) => b.on) ? 'Every open gap already has a bar. Click a bar on the ring to remove it, then place your own.'
      : 'Every gap is already joined and no letter has an open space for a bar.';
  }
  return null;
}

/** Placing a connector: the button, or what to do while the tool is on. */
function ConnectorTool({ v, ring, tool, setTool }: { v: LetteredParams; ring: RingInfo | null; tool: string | null; setTool: (t: 'connector' | null) => void }) {
  const block = connBlock(v, ring);
  if (tool === 'connector') {
    return (
      <div className="tool-on" role="status">
        <p>Click an open gap between two letters, or an open space inside a letter (like a V). Dashed lines show where the bar will go.</p>
        <button type="button" className="btn sm" onClick={() => setTool(null)}>Cancel</button>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="btn sm block" disabled={!!block} onClick={() => setTool('connector')}>Add connector</button>
      {block && <p className="card-hint">{block}</p>}
    </>
  );
}

export function LetteredPanel(p: PanelProps) {
  const v = p.params as LetteredParams;
  const metal = METALS.find((m) => m.id === v.metal);

  const word = (onEnter?: () => void) => (
    <div className="word-field">
      <input
        className="word"
        value={v.text}
        maxLength={TEXT_MAX}
        placeholder="TYPE HERE"
        autoComplete="off"
        spellCheck={false}
        aria-label="Your word"
        onChange={(e) => p.update({ text: cleanText(e.target.value) })}
        onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) onEnter(); }}
      />
      <div className="word-meta">
        <span>Letters, numbers and &amp; + - # / @ $</span>
        <span>{v.text.length}/{TEXT_MAX}</span>
      </div>
    </div>
  );
  const metals = (
    <>
      <Swatches label="Metal" options={METALS} value={v.metal} onChange={(m) => p.update({ metal: m })} />
      <div className="gap-top"><Segmented label="Finish" options={FINISHES} value={v.finish} onChange={(finish) => p.update({ finish })} /></div>
    </>
  );

  if (p.phase === 'guide') {
    const next = () => p.setStep(Math.min(2, p.step + 1));
    const steps: GuideStep[] = [
      {
        key: 'word', title: 'Your word', hint: 'A name, a date or initials. Type here, or click the letters on the ring.',
        body: (<>{word(next)}<Chips items={SUGGESTIONS} onPick={(s) => p.update({ text: s.text, repeat: !!s.repeat })} /></>),
      },
      { key: 'metal', title: 'Metal', hint: metal ? metal.label : 'Choose your metal.', body: metals },
      {
        key: 'review', title: 'Your ring', hint: 'Made to order, cast and finished by hand.',
        body: (
          <div className="review">
            <dl>
              <div><dt>Word</dt><dd>{v.text.trim() || 'Plain band'}</dd></div>
              <div><dt>Metal</dt><dd>{metal?.label}{v.finish !== 'polished' ? `, ${v.finish}` : ''}</dd></div>
            </dl>
            {p.ring && !p.ring.ok && <p className="warn">Some letters don’t touch, so this ring would come apart. Set <b>Between words</b> to Touch, or add a connector, when you explore the options.</p>}
            <div className="buy">
              <div className={`price${p.pricePending ? ' is-pending' : ''}`}>{p.price != null ? formatPrice(p.price) : '—'}
                <small>{p.grams != null ? `≈ ${p.grams.toFixed(1)} g` : 'Calculating'}</small></div>
              <button type="button" className="btn primary" disabled={!p.canBuy || p.adding} onClick={p.onAddToBag}>{p.adding ? 'Adding…' : 'Add to bag'}</button>
            </div>
            <p className="fine">You’ll choose your ring size in the bag.</p>
          </div>
        ),
      },
    ];
    return <Guide steps={steps} step={p.step} onStep={p.setStep} onFinish={p.finishGuide} onSkip={p.finishGuide} finishLabel="Explore every option" />;
  }

  return <FullPanel {...p} v={v} word={word()} metals={metals} metalLabel={metal?.label ?? ''} />;
}

function FullPanel(p: PanelProps & { v: LetteredParams; word: ReactNode; metals: ReactNode; metalLabel: string }) {
  const { v } = p;
  const [stlQ, setStlQ] = useState<(typeof STL_QUALITY)[number]['id']>('0.08');
  const r = p.ring;
  const s = p.structure;
  const shankApplies = !v.repeat && r?.mode === 'shank';
  const bodyRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<TabId>('design');
  useEffect(() => {
    if (!p.focus) return;
    const t = SEC_TAB[p.focus.section];
    if (t) setTab(t);
  }, [p.focus]);
  /* The Strength tab shows the stress colours on the ring while it is open (unless the customer turns them off),
     and hands the view back as it was when they leave. */
  const { update } = p;
  const autoHeat = useRef(false);
  const heatOn = v.heat;
  const heatRef = useRef(heatOn);
  useEffect(() => { heatRef.current = heatOn; }, [heatOn]);
  useEffect(() => {
    if (tab !== 'strength') return;
    if (!heatRef.current) { autoHeat.current = true; update({ heat: true }); }
    return () => { if (autoHeat.current) { autoHeat.current = false; update({ heat: false }); } };
  }, [tab, update]);
  const setHeat = (heat: boolean) => { autoHeat.current = false; update({ heat }); };
  useEffect(() => {
    if (!p.focus) return;
    const el = bodyRef.current?.querySelector<HTMLElement>(`[data-sec="${p.focus.section}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('is-focus');
    const t = setTimeout(() => el.classList.remove('is-focus'), 1600);
    return () => clearTimeout(t);
  }, [p.focus]);

  const barsHint = !s || s.mode === 'plain' || s.joints === 0 ? 'No letter joints to reinforce'
    : v.bars ? (s.bars ? `${s.bars} thin joint${s.bars > 1 ? 's' : ''} reinforced from inside` : 'Every joint is already solid')
    : s.weak ? `${s.weak} thin joint${s.weak > 1 ? 's' : ''} found` : 'Every joint is already solid';

  let stlText: ReactNode = 'Watertight, 1:1, millimetres.';
  if (p.stl?.phase === 'progress') stlText = `Building the solid… ${Math.round(p.stl.progress * 100)}%`;
  else if (p.stl?.phase === 'error') stlText = `Export failed: ${p.stl.message}`;
  else if (p.stl?.phase === 'done') {
    const d = p.stl.delivery;
    stlText = d.how === 'declined' ? 'Save cancelled.' : d.how === 'blocked' ? 'This viewer would not save the file.'
      : `${d.how === 'saved' ? 'Saved' : 'Downloaded'} ${d.name ?? p.stl.stats.file}${d.how === 'saved' ? ' (unzip for the .stl)' : ''} · ${p.stl.stats.grams.toFixed(1)} g`;
  }
  const stlBusy = p.stl?.phase === 'progress';
  const removeConn = (i: number) => update({ conns: v.conns.filter((_, j) => j !== i) });
  const removed = (r?.bars ?? []).filter((b) => b.removed && !b.conn);
  const restoreBar = (key: string) => update({ noBars: v.noBars.filter((k) => k !== key) });

  let i = 0;
  return (
    <>
      <div className="panel-head">
        <h1 className="product-name">Lettered</h1>
        <p className="product-tag">Rings built from the letters themselves</p>
      </div>

      <div className="tabs" role="tablist" aria-label="Options">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <div className="panel-body" ref={bodyRef} key={tab}>
        {tab === 'design' && (<Section id="word" title="Word" index={i++}>
          {p.word}
          <Toggle label="Repeat around the ring" checked={v.repeat} onChange={(repeat) => p.update({ repeat })} />
          {v.text.trim().includes(' ') && (
            <div className="row-label">
              <span>Between words</span>
              <Segmented label="Between words" options={GAPS} value={v.gap} onChange={(gap) => p.update({ gap })} />
            </div>
          )}
          {r && r.letterScale < 99 && <p className="note">Letters scaled to {r.letterScale}% to fit.</p>}
        </Section>)}

        {tab === 'design' && (<Section id="metal" title="Metal" aside={p.metalLabel} index={i++}>{p.metals}</Section>)}

        {tab === 'strength' && (<Section id="stress" title="Strength" index={i++}>
          <Toggle label="Show stress on the ring" hint="Warm colours bend first" checked={v.heat} onChange={setHeat} />
          {v.heat && (<div className="legend" aria-hidden><i /><div><span>Low</span><span>Yield</span></div></div>)}
          <Slider label="Force" min={5} max={80} step={5} value={v.load} onChange={(load) => p.update({ load })} display={`${v.load} N`} />
          <p className="fine left">Indicative only, not an engineering guarantee.</p>
        </Section>)}

        {tab === 'strength' && (<Section id="supports" title="Supports" index={i++}>
          <Toggle label="Reinforce thin joints" hint={barsHint} checked={v.bars} onChange={(bars) => p.update({ bars })} />
          {v.bars && removed.length > 0 && (
            <ul className="conn-list">
              {removed.map((b) => (
                <li key={b.key} className="is-off">
                  <span>{pairText(b.a, b.b, 'Bar')}</span>
                  <small>bar removed</small>
                  <button type="button" className="btn xs" onClick={() => restoreBar(b.key)}>Restore</button>
                </li>
              ))}
            </ul>
          )}
          <Toggle label="Mark the seams" hint="A fine line where letters meet" checked={v.bevel} onChange={(bevel) => p.update({ bevel })} />
          <div className="conn-block">
            <div className="row-label"><span>Connectors</span><small>{v.conns.length ? `${v.conns.length} added` : 'Bars between two letters'}</small></div>
            {v.conns.length > 0 && (
              <ul className="conn-list">
                {v.conns.map((c, j) => {
                  const placed = r?.conns?.[j];
                  return (
                    <li key={`${'k' in c ? c.k : `l${c.l}`}:${j}`} className={placed && !placed.ok ? 'is-off' : ''}>
                      <span>{pairText(placed?.a, placed?.b)}</span>
                      <small>{placed ? (placed.ok ? `${placed.y >= 0 ? '+' : ''}${placed.y.toFixed(1)} mm` : CONN_WHY[placed.why ?? 'room']) : ''}</small>
                      <button type="button" className="icon-x" aria-label={`Remove connector ${pairText(placed?.a, placed?.b)}`} onClick={() => removeConn(j)}>×</button>
                    </li>
                  );
                })}
              </ul>
            )}
            <ConnectorTool v={v} ring={r} tool={p.tool} setTool={p.setTool} />
          </div>
        </Section>)}

        {tab === 'strength' && (<Section id="proportions" title="Proportions" index={i++}>
          <Slider label="Letter height" {...RANGES.width} value={v.width} onChange={(width) => p.update({ width })} display={mm(v.width)} />
          <Slider label="Letter depth" {...RANGES.thick} value={v.thick} onChange={(thick) => p.update({ thick })} display={mm(v.thick)} />
          <Slider label="Band width" {...RANGES.shank} value={v.shank} onChange={(shank) => p.update({ shank })} display={mm(bandMM(v, r))}
            disabled={!shankApplies} hint={shankApplies ? undefined : 'Only when the word doesn’t fill the ring'} />
        </Section>)}

        {tab === 'studio' && (<Section id="studio" title="Studio" index={i++}>
          <div className="row-label">
            <span>Surface</span>
            <Swatches label="Surface" options={SURFACES} value={v.surface} onChange={(surface) => p.update({ surface })} />
          </div>
          {v.lens === 'fisheye' && (
            <Slider label="Angle of view" {...FOV_RANGE} value={v.fov} onChange={(fov) => p.update({ fov })} display={`${v.fov}°`} />
          )}
          <div className="row-label">
            <span>Pose</span>
            <Segmented label="Pose" options={POSES} value={v.pose} onChange={(pose) => p.update({ pose })} />
          </div>
          <Slider label="Light" min={0.4} max={2.2} step={0.05} value={v.exposure} onChange={(exposure) => p.update({ exposure })} display={`${v.exposure.toFixed(2)}×`} />
        </Section>)}

        {tab === 'studio' && (<Section id="share" title="Share & 3D file" index={i++}>
          <div className="btn-row">
            <button type="button" className="btn sm" onClick={p.actions.saveImage}>Save image</button>
            <button type="button" className="btn sm" onClick={p.actions.copyLink}>Copy link</button>
          </div>
          <div className="row-label gap-top">
            <span>STL</span>
            <Segmented label="STL quality" options={STL_QUALITY} value={stlQ} onChange={setStlQ} />
          </div>
          <button type="button" className="btn sm block" disabled={stlBusy} onClick={() => p.actions.downloadSTL(+stlQ)}>{stlBusy ? 'Building…' : 'Download STL'}</button>
          <p className="note" role="status">{stlText}</p>
        </Section>)}
      </div>

      <div className="panel-foot">
        {r && !r.ok && (
          <p className="warn">Some letters don’t touch, so this ring would come apart. Try <b>Touch</b> between words, a wider band, or a connector (Strength › Supports).</p>
        )}
        <div className="buy">
          <div className={`price${p.pricePending ? ' is-pending' : ''}`} aria-live="polite">
            {p.price != null ? formatPrice(p.price) : '—'}
            <small>{p.grams != null ? `≈ ${p.grams.toFixed(1)} g · size chosen in the bag` : 'Calculating'}</small>
          </div>
          <button type="button" className="btn primary" disabled={!p.canBuy || p.adding} onClick={p.onAddToBag}>
            {p.adding ? 'Adding…' : 'Add to bag'}
          </button>
        </div>
      </div>
    </>
  );
}

/** Card beside the part of the ring the customer clicked: the lettering, the plain back band, a connector, or an
    automatic bar. */
export function LetteredPartCard(p: PartCardProps) {
  const v = p.params as LetteredParams;
  const shankApplies = !v.repeat && p.ring?.mode === 'shank';
  if (p.part === 'bar') {
    const key = p.barKey, next = key ? removeBar(v.noBars ?? [], key, p.ring?.bars) : null;
    const remove = (thenPlace: boolean) => {
      if (!next) return;
      p.update({ noBars: next });
      p.onClose();
      if (thenPlace && v.conns.length < MAX_CONNECTORS) p.setTool('connector');
    };
    return (
      <PartCardFrame title="Bar" onClose={p.onClose}>
        <p className="card-hint">Added automatically: {p.pair ? `${pieceName(p.pair.a)} and ${pieceName(p.pair.b)}` : 'these two pieces'} only touch over a short distance, so a bar inside the ring holds them together.</p>
        {next ? (
          <div className="btn-row">
            <button type="button" className="btn sm" onClick={() => remove(false)}>Remove</button>
            {v.conns.length < MAX_CONNECTORS && <button type="button" className="btn sm" onClick={() => remove(true)}>Place my own</button>}
          </div>
        ) : (
          <p className="card-hint">Up to {MAX_REMOVED_BARS} bars can be removed one by one. Turn off Reinforce thin joints (Strength › Supports) to remove them all.</p>
        )}
      </PartCardFrame>
    );
  }
  if (p.part === 'conn') {
    const i = p.index ?? -1, placed = p.ring?.conns?.[i], c = v.conns[i];
    const pair = p.pair ?? (placed ? { a: placed.a, b: placed.b } : null);
    if (!c) return null;
    const y = placed?.ok ? placed.y : c.y;
    return (
      <PartCardFrame title="Connector" onClose={p.onClose}>
        <p className="card-hint">{'l' in c ? `Bridges the open space inside ${placed?.a ? pieceName(placed.a) : 'the letter'}.` : pair && pair.a && pair.b ? `Joins ${pieceName(pair.a)} and ${pieceName(pair.b)}.` : 'A bar between two letters.'} Drag the arrows on the ring to move it up or down.</p>
        <div className="row-label gap-top"><span>Height</span><b className="num">{`${y >= 0 ? '+' : ''}${y.toFixed(2)} mm`}</b></div>
        {placed && !placed.ok && <p className="card-hint">{placed.why === 'joined' ? 'The letters already join here, so it isn’t needed with the current word.'
          : placed.why === 'twice' ? 'Another connector already holds this gap.' : placed.why === 'closed' ? 'That space inside the letter is closed now, so it can’t take a bar.'
          : 'No room for it here with the current letters.'}</p>}
        <div className="btn-row">
          <button type="button" className="btn sm" onClick={() => { p.update({ conns: v.conns.filter((_, j) => j !== i) }); p.onClose(); }}>Remove</button>
          {!connBlock(v, p.ring) && <button type="button" className="btn sm" onClick={() => p.setTool('connector')}>Add another</button>}
        </div>
      </PartCardFrame>
    );
  }
  if (p.part === 'letters') {
    return (
      <PartCardFrame title="Lettering" onClose={p.onClose}>
        <p className="card-hint">{p.tool ? 'Placing a connector.' : p.editing ? 'Type to change the word on the ring.' : 'Click the letters to type.'}</p>
        <Slider label="Letter height" {...RANGES.width} value={v.width} onChange={(width) => p.update({ width })} display={mm(v.width)} />
        <Slider label="Letter depth" {...RANGES.thick} value={v.thick} onChange={(thick) => p.update({ thick })} display={mm(v.thick)} />
        {v.text.trim().includes(' ') && (
          <div className="row-label">
            <span>Between words</span>
            <Segmented label="Between words" options={GAPS} value={v.gap} onChange={(gap) => p.update({ gap })} />
          </div>
        )}
        <div className="gap-top"><Toggle label="Repeat around the ring" checked={v.repeat} onChange={(repeat) => p.update({ repeat })} /></div>
        <div className="gap-top"><ConnectorTool v={v} ring={p.ring} tool={p.tool} setTool={p.setTool} /></div>
      </PartCardFrame>
    );
  }
  return (
    <PartCardFrame title="Band" onClose={p.onClose}>
      <Slider label="Band width" {...RANGES.shank} value={v.shank} onChange={(shank) => p.update({ shank })} display={mm(bandMM(v, p.ring))}
        disabled={!shankApplies} hint={shankApplies ? undefined : 'Only when the word doesn’t fill the ring'} />
      <Slider label="Depth" {...RANGES.thick} value={v.thick} onChange={(thick) => p.update({ thick })} display={mm(v.thick)} />
      <p className="card-hint">Or drag the arrows on the ring.</p>
    </PartCardFrame>
  );
}
