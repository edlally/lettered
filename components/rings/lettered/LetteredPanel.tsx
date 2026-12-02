'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PanelProps, PartCardProps } from '@/components/configurator/types';
import { PartCardFrame } from '@/components/ui/PartCard';
import { Chips, Section, Segmented, Slider, Swatches, Tiles, Toggle } from '@/components/ui/controls';
import { Guide, type GuideStep } from '@/components/ui/Guide';
import { formatPrice } from '@/lib/money';
import { cleanText, FINISHES, FONTS, GAPS, METALS, RANGES, ringDiameter, SUGGESTIONS, TEXT_MAX } from '@/lib/rings/lettered';
import { FOV_RANGE, type LENSES, POSES, SURFACES, type SurfaceId } from '@/lib/studio';

type Id<T extends readonly { id: string }[]> = T[number]['id'];
/** Everything the Lettered engine takes: the product (see LetteredDesign) plus the studio view. */
type LetteredParams = {
  text: string; repeat: boolean; font: Id<typeof FONTS>; gap: Id<typeof GAPS>; us: number; width: number; thick: number; shank: number;
  metal: Id<typeof METALS>; finish: Id<typeof FINISHES>; bars: boolean; bevel: boolean;
  surface: SurfaceId; pose: Id<typeof POSES>; exposure: number; dof: number; turn: boolean; heat: boolean; load: number;
  lens: Id<typeof LENSES>; fov: number;
};

const fontOf = (id: string) => `"RF-${id}", system-ui, sans-serif`;
const sizeLabel = (us: number) => `US ${us} · Ø ${ringDiameter(us).toFixed(1)} mm`;
type TabId = 'design' | 'material' | 'fit' | 'studio' | 'share';
const TABS: { id: TabId; label: string }[] = [
  { id: 'design', label: 'Design' }, { id: 'material', label: 'Metal & size' }, { id: 'fit', label: 'Fit' },
  { id: 'studio', label: 'Studio' }, { id: 'share', label: 'Share' },
];
const SEC_TAB: Record<string, TabId> = { word: 'design', lettering: 'design', metal: 'material', size: 'material', fit: 'fit', strength: 'fit', studio: 'studio', share: 'share' };
const STL_QUALITY = [
  { id: '0.12', label: 'Draft' },
  { id: '0.08', label: 'Standard' },
  { id: '0.055', label: 'Fine' },
] as const;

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
        <span>Letters, numbers and &amp; + - # &apos; / @ $</span>
        <span>{v.text.length}/{TEXT_MAX}</span>
      </div>
    </div>
  );
  const fonts = <Tiles label="Lettering style" options={FONTS} value={v.font} onChange={(font) => p.update({ font })} sample="ABC" fontOf={fontOf} />;
  const metals = <Swatches label="Metal" options={METALS} value={v.metal} onChange={(m) => p.update({ metal: m })} />;
  const size = <Slider label="Ring size" {...RANGES.us} value={v.us} onChange={(us) => p.update({ us })} display={sizeLabel(v.us)} />;

  if (p.phase === 'guide') {
    const next = () => p.setStep(Math.min(4, p.step + 1));
    const steps: GuideStep[] = [
      {
        key: 'word', title: 'Your word', hint: 'A name, a date or initials. Type here, or click the letters on the ring.',
        body: (<>{word(next)}<Chips items={SUGGESTIONS} onPick={(s) => p.update({ text: s.text, repeat: !!s.repeat })} /></>),
      },
      { key: 'style', title: 'Lettering', hint: 'Pick the style of your letters.', body: fonts },
      {
        key: 'metal', title: 'Metal', hint: metal ? metal.label : 'Choose your metal.',
        body: (<>{metals}<div className="gap-top"><Segmented label="Finish" options={FINISHES} value={v.finish} onChange={(finish) => p.update({ finish })} /></div></>),
      },
      { key: 'size', title: 'Size', hint: 'US ring size, with the inner diameter.', body: size },
      {
        key: 'review', title: 'Your ring', hint: 'Made to order, cast and finished by hand.',
        body: (
          <div className="review">
            <dl>
              <div><dt>Word</dt><dd>{v.text.trim() || 'Plain band'}</dd></div>
              <div><dt>Style</dt><dd>{FONTS.find((f) => f.id === v.font)?.label}</dd></div>
              <div><dt>Metal</dt><dd>{metal?.label}{v.finish !== 'polished' ? `, ${v.finish}` : ''}</dd></div>
              <div><dt>Size</dt><dd>{sizeLabel(v.us)}</dd></div>
            </dl>
            {p.ring && !p.ring.ok && <p className="warn">Some letters don’t touch, so this ring would come apart. Try another style.</p>}
            <div className="buy">
              <div className={`price${p.pricePending ? ' is-pending' : ''}`}>{p.price != null ? formatPrice(p.price) : '—'}
                <small>{p.grams != null ? `≈ ${p.grams.toFixed(1)} g` : 'Calculating'}</small></div>
              <button type="button" className="btn primary" disabled={!p.canBuy || p.adding} onClick={p.onAddToBag}>{p.adding ? 'Adding…' : 'Add to bag'}</button>
            </div>
          </div>
        ),
      },
    ];
    return <Guide steps={steps} step={p.step} onStep={p.setStep} onFinish={p.finishGuide} onSkip={p.finishGuide} finishLabel="Explore every option" />;
  }

  return <FullPanel {...p} v={v} word={word()} fonts={fonts} metals={metals} size={size} metalLabel={metal?.label ?? ''} />;
}

function FullPanel(p: PanelProps & { v: LetteredParams; word: ReactNode; fonts: ReactNode; metals: ReactNode; size: ReactNode; metalLabel: string }) {
  const { v } = p;
  const [stlQ, setStlQ] = useState<(typeof STL_QUALITY)[number]['id']>('0.08');
  const r = p.ring;
  const a = p.analysis && p.analysis.state === 'done' ? p.analysis : null;
  const s = p.structure;
  const shankApplies = !v.repeat && r?.mode === 'shank';
  const bodyRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<TabId>('design');
  useEffect(() => {
    if (!p.focus) return;
    const t = SEC_TAB[p.focus.section];
    if (t) setTab(t);
  }, [p.focus]);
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

  const verdict = !a ? 'Analysing…'
    : a.verdict === 'broken' ? 'The letters are not all connected.'
    : a.verdict === 'good' ? `Comfortably strong at ${a.load} N.`
    : a.verdict === 'marginal' ? `Close to its limit at ${a.load} N — fine for light wear.`
    : `Would bend at ${a.load} N. Deeper letters help.`;

  let stlText: ReactNode = 'Watertight, 1:1, millimetres.';
  if (p.stl?.phase === 'progress') stlText = `Building the solid… ${Math.round(p.stl.progress * 100)}%`;
  else if (p.stl?.phase === 'error') stlText = `Export failed: ${p.stl.message}`;
  else if (p.stl?.phase === 'done') {
    const d = p.stl.delivery;
    stlText = d.how === 'declined' ? 'Save cancelled.' : d.how === 'blocked' ? 'This viewer would not save the file.'
      : `${d.how === 'saved' ? 'Saved' : 'Downloaded'} ${d.name ?? p.stl.stats.file}${d.how === 'saved' ? ' (unzip for the .stl)' : ''} · ${p.stl.stats.grams.toFixed(1)} g`;
  }
  const stlBusy = p.stl?.phase === 'progress';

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
          {r && r.letterScale < 99 && <p className="note">Letters scaled to {r.letterScale}% to fit.</p>}
        </Section>)}

        {tab === 'design' && (<Section id="lettering" title="Lettering" index={i++}>
          {p.fonts}
          {v.text.trim().includes(' ') && (
            <div className="row-label">
              <span>Between words</span>
              <Segmented label="Between words" options={GAPS} value={v.gap} onChange={(gap) => p.update({ gap })} />
            </div>
          )}
        </Section>)}

        {tab === 'material' && (<Section id="metal" title="Metal" aside={p.metalLabel} index={i++}>
          {p.metals}
          <div className="gap-top"><Segmented label="Finish" options={FINISHES} value={v.finish} onChange={(finish) => p.update({ finish })} /></div>
        </Section>)}

        {tab === 'material' && (<Section id="size" title="Size" index={i++}>{p.size}</Section>)}

        {tab === 'fit' && (<Section id="fit" title="Fit" index={i++}>
          <Slider label="Band width" {...RANGES.width} value={v.width} onChange={(width) => p.update({ width })} display={`${v.width.toFixed(1)} mm`} />
          <Slider label="Letter depth" {...RANGES.thick} value={v.thick} onChange={(thick) => p.update({ thick })} display={`${v.thick.toFixed(1)} mm`} />
          <Slider label="Back band" {...RANGES.shank} value={v.shank} onChange={(shank) => p.update({ shank })} display={`${v.shank}%`}
            disabled={!shankApplies} hint={shankApplies ? undefined : 'Only when the word doesn’t fill the ring'} />
        </Section>)}

        {tab === 'fit' && (<Section id="strength" title="Strength" index={i++}>
          <Toggle label="Reinforce thin joints" hint={barsHint} checked={v.bars} onChange={(bars) => p.update({ bars })} />
          <Toggle label="Mark the seams" hint="A fine line where letters meet" checked={v.bevel} onChange={(bevel) => p.update({ bevel })} />
          <Toggle label="Stress preview" hint="Simulated squeeze test" checked={v.heat} onChange={(heat) => p.update({ heat })} />
          {v.heat && (
            <div className="stress">
              <div className="legend" aria-hidden><i /><div><span>Low</span><span>Yield</span></div></div>
              <Slider label="Squeeze" min={5} max={80} step={5} value={v.load} onChange={(load) => p.update({ load })} display={`${v.load} N`} />
              <p className={`note verdict-${a?.verdict ?? 'busy'}`}>
                {verdict}
                {a?.worst && !a.broken ? ` Highest at ${a.worst.a}–${a.worst.b.trim() || 'space'}.` : ''}
              </p>
              <p className="fine left">Indicative only, not an engineering guarantee.</p>
            </div>
          )}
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
          <Slider label="Focus blur" min={0} max={1.5} step={0.05} value={v.dof} onChange={(dof) => p.update({ dof })} display={v.dof === 0 ? 'Off' : v.dof.toFixed(2)} />
          <div className="btn-row">
            <button type="button" className="btn sm" onClick={p.actions.saveImage}>Save image</button>
          </div>
        </Section>)}

        {tab === 'share' && (<Section id="share" title="Share & 3D file" index={i++}>
          <div className="btn-row">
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
          <p className="warn">Some letters don’t touch, so this ring would come apart. Try <b>Touch</b> spacing or a bolder style.</p>
        )}
        <div className="buy">
          <div className={`price${p.pricePending ? ' is-pending' : ''}`} aria-live="polite">
            {p.price != null ? formatPrice(p.price) : '—'}
            <small>{p.grams != null ? `≈ ${p.grams.toFixed(1)} g · made to order` : 'Calculating'}</small>
          </div>
          <button type="button" className="btn primary" disabled={!p.canBuy || p.adding} onClick={p.onAddToBag}>
            {p.adding ? 'Adding…' : 'Add to bag'}
          </button>
        </div>
      </div>
    </>
  );
}

/** Card beside the part of the ring the customer clicked: the lettering, or the plain back band. */
export function LetteredPartCard(p: PartCardProps) {
  const v = p.params as LetteredParams;
  const shankApplies = !v.repeat && p.ring?.mode === 'shank';
  if (p.part === 'letters') {
    return (
      <PartCardFrame title="Lettering" onClose={p.onClose}>
        <p className="card-hint">{p.editing ? 'Type to change the word on the ring.' : 'Click the letters to type.'}</p>
        <Tiles label="Lettering style" options={FONTS} value={v.font} onChange={(font) => p.update({ font })} sample="ABC" fontOf={fontOf} />
        {v.text.trim().includes(' ') && (
          <div className="row-label">
            <span>Between words</span>
            <Segmented label="Between words" options={GAPS} value={v.gap} onChange={(gap) => p.update({ gap })} />
          </div>
        )}
        <div className="gap-top"><Toggle label="Repeat around the ring" checked={v.repeat} onChange={(repeat) => p.update({ repeat })} /></div>
        <Slider label="Letter depth" {...RANGES.thick} value={v.thick} onChange={(thick) => p.update({ thick })} display={`${v.thick.toFixed(1)} mm`} />
      </PartCardFrame>
    );
  }
  return (
    <PartCardFrame title="Band" onClose={p.onClose}>
      <Slider label="Back band" {...RANGES.shank} value={v.shank} onChange={(shank) => p.update({ shank })} display={`${v.shank}%`}
        disabled={!shankApplies} hint={shankApplies ? undefined : 'Only when the word doesn’t fill the ring'} />
      <Slider label="Band width" {...RANGES.width} value={v.width} onChange={(width) => p.update({ width })} display={`${v.width.toFixed(1)} mm`} />
      <Slider label="Depth" {...RANGES.thick} value={v.thick} onChange={(thick) => p.update({ thick })} display={`${v.thick.toFixed(1)} mm`} />
      <p className="card-hint">Or drag the arrows on the ring to change the width.</p>
    </PartCardFrame>
  );
}
