'use client';

import { useEffect, useRef, useState } from 'react';
import { formatPrice } from '@/lib/money';
import { DEPLOY_TARGET } from '@/lib/site';
import { CloseIcon } from '@/components/site/Icons';
import { useBag } from './BagProvider';

export function BagDrawer() {
  const bag = useBag();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const total = bag.items.reduce((s, x) => s + x.price, 0);

  useEffect(() => {
    if (!bag.isOpen) return;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && bag.close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bag.isOpen, bag.close]);

  useEffect(() => {
    if (!bag.isOpen) setNote(null);
  }, [bag.isOpen]);

  async function checkout() {
    if (DEPLOY_TARGET === 'static') {
      setNote('Checkout is switched off in this preview. It runs on the live site once payments are connected.');
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: bag.items.map(({ ringId, ringVersion, design, volumeMm3 }) => ({ ringId, ringVersion, design, volumeMm3 })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setNote(data.message || 'Checkout is unavailable right now. Please try again in a moment.');
    } catch {
      setNote('Checkout could not be reached. Check your connection and try again.');
    }
    setBusy(false);
  }

  return (
    <>
      <div className={`bag-scrim${bag.isOpen ? ' is-open' : ''}`} onClick={bag.close} aria-hidden />
      <aside className={`bag${bag.isOpen ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label="Your bag" aria-hidden={!bag.isOpen} inert={!bag.isOpen}>
        <div className="bag-head">
          <h2>Your bag</h2>
          <button ref={closeRef} type="button" className="icon-btn plain" onClick={bag.close} aria-label="Close bag"><CloseIcon /></button>
        </div>
        <div className="bag-list">
          {bag.items.length === 0 && <p className="bag-empty">Your bag is empty.</p>}
          {bag.items.map((item) => (
            <article className="bag-item" key={item.id}>
              {item.thumb ? <img src={item.thumb} alt="" /> : <span className="bag-thumb" />}
              <div>
                <h3>{item.title}</h3>
                <p>{item.details.join(' · ')}</p>
                <button type="button" className="link" onClick={() => bag.remove(item.id)}>Remove</button>
              </div>
              <span className="amt">{formatPrice(item.price)}</span>
            </article>
          ))}
        </div>
        {bag.items.length > 0 && (
          <div className="bag-foot">
            <div className="bag-total"><span>Subtotal</span><b>{formatPrice(total)}</b></div>
            <button type="button" className="btn primary block" onClick={checkout} disabled={busy}>{busy ? 'Opening checkout…' : 'Checkout'}</button>
            {note ? <p className="bag-note" role="status">{note}</p> : <p className="fine">Each ring is cast and hand-finished to order.</p>}
          </div>
        )}
      </aside>
    </>
  );
}
