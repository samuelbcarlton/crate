'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode, RefObject } from 'react';
import { useShopState } from './shop-state';
import { Checkout, Counter, Crates, ListeningBooth, StaffPicks } from './workspaces';

const areas = [
  { id: 'shop', name: 'The Shop', nav: 'Shop', icon: 'record', description: '' },
  { id: 'crates', name: 'The Crates', nav: 'Crates', icon: 'crates', description: 'Flip through the bins and make a collection.' },
  { id: 'listening-booth', name: 'Listening Booth', nav: 'Listening Booth', icon: 'headphones', description: 'Compare two takes and pick what moves you.' },
  { id: 'counter', name: 'The Counter', nav: 'Counter', icon: 'speech', description: 'Ask Walt about a deep cut or a great live take.' },
  { id: 'staff-picks', name: 'Staff Picks', nav: 'Staff Picks', icon: 'board', description: 'Browse a few records pulled from the demo bins.' },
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
    board: <path d="M4 5h16v14H4zm4 4h2m3 0h3m-8 4h8m-8 3h5"/>,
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

const stationNames = {
  crates: 'Record crates',
  'listening-booth': 'Listening rig',
  counter: 'Walt’s counter',
  'staff-picks': 'Staff-picks board',
  checkout: 'Mixtape station',
  shop: 'The shop',
} satisfies Record<Area['id'], string>;

function Turntable() {
  return (
    <section className="turntable" aria-labelledby="turntable-title">
      <div className="turntable-face">
        <div className="turntable-platter" aria-hidden="true"><span /></div>
        <div>
          <h2 id="turntable-title">On the Turntable</h2>
          <p className="turntable-status">No audio source connected</p>
        </div>
      </div>
      <div className="turntable-controls">
        <button type="button" disabled aria-label="Playback unavailable"><ShopIcon name="play" size={17} /></button>
        <p>Opt-in playback is planned.</p>
      </div>
    </section>
  );
}

function ShopFront({ headingRef, paused, togglePause }: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  paused: boolean;
  togglePause: () => void;
}) {
  const reduced = useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);
  return (
    <>
      <section className="after-hours" data-motion={paused || reduced ? 'paused' : 'playing'} aria-labelledby="area-title">
        <div className="after-hours-layout">
          <div className="after-hours-copy">
            <p className="eyebrow">Crate Record Lounge</p>
            <h1 id="area-title" ref={headingRef} tabIndex={-1}>After <br />Hours<span>.</span></h1>
            <p>Dig through the bins, settle in at the listening rig, or ask Walt what he pulled tonight.</p>
            <a className="button button-brass" href="#crates">Browse the crates <ShopIcon name="arrow" size={19} /></a>
          </div>
          <div className="after-hours-frame">
            <div className="after-hours-stage">
              <Image className="room-plate" src="/after-hours/room.webp" alt="" preload unoptimized width={512} height={341} />
              <div className="room-effects" aria-hidden="true">
                <span className="room-effect effect-walt" />
                <span className="room-effect effect-reels" />
                <span className="room-effect effect-vinyl" />
                <span className="room-effect effect-meters" />
                <span className="room-effect effect-haze" />
                <span className="room-effect effect-lamp" />
              </div>
              <nav aria-label="Shop hotspots">
                {areas.slice(1).map((area) => (
                  <a className={`hotspot hotspot-${area.id}`} key={area.id} href={`#${area.id}`}>
                    <ShopIcon name={area.icon} size={16} /><span>{stationNames[area.id]}</span>
                  </a>
                ))}
              </nav>
            </div>
            <div className="stage-controls">
              <button className="motion-button" type="button" onClick={togglePause} disabled={reduced}>
                <ShopIcon name={paused || reduced ? 'play' : 'pause'} size={14} />
                {reduced ? 'Reduced motion on' : paused ? 'Resume motion' : 'Pause motion'}
              </button>
            </div>
          </div>
        </div>
      </section>
      <div className="lounge-stations">
        <nav aria-label="Around the lounge">
          <h2>Around the lounge</h2>
          <ul className="station-directory">
            {areas.slice(1).map((area) => (
              <li key={area.id}>
                <a href={`#${area.id}`}>
                  <ShopIcon name={area.icon} size={20} /><span>{stationNames[area.id]}</span><ShopIcon name="arrow" size={16} />
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Turntable />
      </div>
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
        <div className="shop-sign"><ShopClock /><span>Record lounge</span></div>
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
            {current === 'staff-picks' && <StaffPicks onCompare={startComparison} />}
            {current === 'checkout' && <Checkout {...shop} notify={setStatus} />}
          </section>
        )}
      </main>
      <p className="sr-only" role="status" aria-live="polite">{status}</p>
      <footer className="shop-footer">
        <span>Crate Record Lounge</span>
        <div className="footer-controls">
          <span>Fictional demo catalog</span>
          <label><input type="checkbox" checked={counterEnabled} onChange={(event) => setCounterEnabled(event.target.checked)} /> Enable Walt</label>
        </div>
      </footer>
    </div>
  );
}
