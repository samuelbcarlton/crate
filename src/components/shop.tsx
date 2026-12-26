'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode, RefObject } from 'react';
import { useShopState } from './shop-state';
import { Checkout, Counter, Crates, ListeningBooth } from './workspaces';

const areas = [
  { id: 'shop', name: 'The Shop', nav: 'Shop', icon: 'record', description: '' },
  { id: 'crates', name: 'The Crates', nav: 'Crates', icon: 'crates', description: 'Flip through the bins and make a collection.' },
  { id: 'listening-booth', name: 'Listening Booth', nav: 'Listening Booth', icon: 'headphones', description: 'Compare two takes and pick what moves you.' },
  { id: 'counter', name: 'The Counter', nav: 'Counter', icon: 'speech', description: 'Ask Walt about a deep cut or a great live take.' },
  { id: 'checkout', name: 'Checkout', nav: 'Checkout', icon: 'receipt', description: 'Sequence a draft and take your list home.' },
] as const;

type Area = (typeof areas)[number];
type Icon = Area['icon'] | 'arrow' | 'pause' | 'play';

export function ShopIcon({ name, size = 22 }: { name: Icon; size?: number }) {
  const icons: Record<Icon, ReactNode> = {
    record: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M6 12a6 6 0 0 1 6-6m0 12a6 6 0 0 0 6-6"/></>,
    crates: <><path d="M3 10h18v10H3zm2 0V6h14v4M8 6V3h8v3"/><path d="M8 14h8m-6 3h4"/></>,
    headphones: <><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h2a2 2 0 0 1 2 2v3H6a2 2 0 0 1-2-2zm16 0h-2a2 2 0 0 0-2 2v3h2a2 2 0 0 0 2-2z"/></>,
    speech: <><path d="M3 5h18v12H9l-5 4v-4H3zM7 9h10M7 13h6"/></>,
    receipt: <><path d="M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM8 9h8m-8 4h8m-8 4h5"/></>,
    arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
    pause: <path d="M9 5v14m6-14v14"/>,
    play: <path d="m8 5 12 7-12 7z"/>,
  };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.55"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[name]}
    </svg>
  );
}

function subscribeHash(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function getArea() {
  return areas.find(({ id }) => '#' + id === window.location.hash)?.id ?? 'shop';
}

function subscribeClock(callback: () => void) {
  const timer = window.setInterval(callback, 1000);
  return () => window.clearInterval(timer);
}

function clockMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function ShopClock() {
  const minutes = useSyncExternalStore(subscribeClock, clockMinutes, () => 10 * 60 + 10);
  return (
    <span className="shop-clock" aria-hidden="true">
      <span className="clock-hand clock-hour" style={{ transform: `rotate(${minutes / 2}deg)` }} />
      <span className="clock-hand clock-minute" style={{ transform: `rotate(${(minutes % 60) * 6}deg)` }} />
    </span>
  );
}

function subscribeMotion(callback: () => void) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function ShopFront({ headingRef, paused, togglePause }: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  paused: boolean;
  togglePause: () => void;
}) {
  const reduced = useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);
  return (
    <>
      <section className="shop-scene" data-motion={paused || reduced ? 'paused' : 'playing'} aria-labelledby="area-title">
        <picture>
          <source media="(max-width: 700px)" srcSet="/shop-interior-mobile.webp" />
          <img className="scene-photo" src="/shop-interior.webp" alt="" fetchPriority="high" width={1440} height={960} />
        </picture>
        <div className="scene-shade" aria-hidden="true" />
        <div className="scene-glow" aria-hidden="true" />
        <div className="scene-content">
          <p className="eyebrow scene-eyebrow"><span /> Independent record shop <span className="scene-year">Est. 1984</span></p>
          <h1 id="area-title" ref={headingRef} tabIndex={-1}>There’s always <br />another record.</h1>
          <p>Flip through the bins, compare a couple of takes, and leave with a collection of your own.</p>
          <a className="button button-brass" href="#crates">Browse the crates <ShopIcon name="arrow" size={19} /></a>
        </div>
        <nav className="scene-hotspots" aria-label="Shop hotspots">
          {areas.slice(1).map((area) => (
            <a className={`hotspot hotspot-${area.id}`} key={area.id} href={`#${area.id}`}>
              <ShopIcon name={area.icon} size={17} /><span>{area.name}</span>
            </a>
          ))}
        </nav>
        <div className="scene-controls">
          <span className="scene-record" aria-hidden="true"><ShopIcon name="record" size={21} /></span>
          <button className="motion-button" type="button" onClick={togglePause} disabled={reduced}>
            <ShopIcon name={paused || reduced ? 'play' : 'pause'} size={15} />
            {reduced ? 'Reduced motion on' : paused ? 'Resume motion' : 'Pause motion'}
          </button>
        </div>
      </section>
      <nav aria-label="Around the shop" className="shop-directory">
        <h2>Around the shop</h2>
        <div className="directory-grid">
          {areas.slice(1).map((area) => (
            <a className="directory-card" key={area.id} href={`#${area.id}`}>
              <span className="directory-icon"><ShopIcon name={area.icon} /></span>
              <span className="directory-text"><strong>{area.name}</strong><span>{area.description}</span></span>
              <ShopIcon name="arrow" size={17} />
            </a>
          ))}
        </div>
      </nav>
    </>
  );
}

export function Shop() {
  const current = useSyncExternalStore<Area['id']>(subscribeHash, getArea, () => 'shop');
  const area = areas.find(({ id }) => id === current) ?? areas[0];
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const firstArea = useRef(true);
  const [comparisonSeed, setComparisonSeed] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [counterEnabled, setCounterEnabled] = useState(true);
  const [paused, setPaused] = useState(false);
  const shop = useShopState();

  useEffect(() => {
    if (firstArea.current && !window.location.hash) {
      firstArea.current = false;
      return;
    }
    firstArea.current = false;
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [current]);

  function startComparison(recordingId: string) {
    setComparisonSeed(recordingId);
    window.location.hash = 'listening-booth';
  }

  return (
    <div className="site">
      <a href="#main-content" className="skip-link" onClick={(event) => {
        event.preventDefault();
        mainRef.current?.focus();
      }}>Skip to content</a>
      <header className="masthead">
        <a href="#shop" className="wordmark" aria-label="Crate home">
          <span className="wordmark-icon"><ShopIcon name="record" size={28} /></span>
          <span>crate<span className="wordmark-stop">.</span></span>
        </a>
        <nav className="primary-nav" aria-label="Main navigation">
          {areas.map((item) => (
            <a href={`#${item.id}`} key={item.id} aria-current={current === item.id ? 'page' : undefined}>{item.nav}</a>
          ))}
        </nav>
        <div className="shop-sign"><ShopClock /><span>Record shop</span></div>
      </header>
      <main id="main-content" ref={mainRef} tabIndex={-1}>
        {current === 'shop' ? <ShopFront headingRef={headingRef} paused={paused} togglePause={() => setPaused((value) => !value)} /> : (
          <section className="workspace" aria-labelledby="area-title">
            <header className="workspace-header">
              <div>
                <a className="return-link" href="#shop">← Back to the shop</a>
                <h1 id="area-title" ref={headingRef} tabIndex={-1}>{area.name}</h1>
                <p>{area.description}</p>
              </div>
              <span className="workspace-icon"><ShopIcon name={area.icon} size={39} /></span>
            </header>
            {current === 'crates' && <Crates {...shop} notify={setStatus} onCompare={startComparison} />}
            {current === 'listening-booth' && <ListeningBooth {...shop} notify={setStatus} comparisonSeed={comparisonSeed} />}
            {current === 'counter' && <Counter state={shop.state} enabled={counterEnabled} />}
            {current === 'checkout' && <Checkout {...shop} notify={setStatus} />}
          </section>
        )}
      </main>
      <p className="sr-only" role="status" aria-live="polite">{status}</p>
      <footer className="shop-footer">
        <span>Crate Record Shop</span>
        <div className="footer-controls">
          <span>Fictional demo catalog</span>
          <label><input type="checkbox" checked={counterEnabled} onChange={(event) => setCounterEnabled(event.target.checked)} /> Enable Walt</label>
        </div>
      </footer>
    </div>
  );
}
