'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export interface GuideStep { key: string; title: string; hint: string; body: ReactNode }

/** One step at a time: progress, title, hint, the control, Back / Next. */
export function Guide({ steps, step, onStep, onFinish, onSkip, finishLabel = 'Done' }: { steps: GuideStep[]; step: number; onStep: (i: number) => void; onFinish: () => void; onSkip: () => void; finishLabel?: string }) {
  const s = steps[step];
  const last = step === steps.length - 1;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Move focus to the step's first control so keyboard users can carry straight on.
    const el = ref.current?.querySelector<HTMLElement>('input, [role=radio][tabindex="0"], button');
    el?.focus({ preventScroll: true });
  }, [step]);
  return (
    <div className="guide">
      <div className="guide-top">
        <span>Step {step + 1} of {steps.length}</span>
        <button type="button" className="link" onClick={onSkip}>Skip</button>
      </div>
      <div className="guide-bar" aria-hidden>
        {steps.map((x, i) => <i key={x.key} className={i <= step ? 'on' : ''} />)}
      </div>
      <div className="guide-step" key={s.key} ref={ref}>
        <h2 className="guide-title">{s.title}</h2>
        <p className="guide-hint">{s.hint}</p>
        <div className="guide-body">{s.body}</div>
      </div>
      <div className="guide-nav">
        <button type="button" className="btn" disabled={step === 0} onClick={() => onStep(step - 1)}>Back</button>
        <button type="button" className="btn primary" onClick={() => (last ? onFinish() : onStep(step + 1))}>{last ? finishLabel : 'Next'}</button>
      </div>
    </div>
  );
}
