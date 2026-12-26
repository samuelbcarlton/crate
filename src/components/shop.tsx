'use client';

import Image from 'next/image';
import { flushSync } from 'react-dom';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MouseEvent, ReactNode, RefObject } from 'react';
import { CatalogLab } from './catalog-lab';
import { useLibraryState } from './library-state';
import { ReferenceCheckout } from './reference-checkout';
import { ReferenceCrates, ReferenceListeningBooth, ReferenceStaffPicks } from './reference-workspaces';
import { WaltRequest } from './walt-request';
import { useShopState } from './shop-state';
import { Checkout, Counter, Crates, ListeningBooth, StaffPicks } from './workspaces';

const areas = [
  { id: 'shop', name: 'The Shop', nav: 'Shop', icon: 'record', description: '' },
  { id: 'crates', name: 'The Crates', nav: 'Crates', icon: 'crates', description: 'Flip through the bins and make a collection.' },
  { id: 'listening-booth', name: 'Listening Booth', nav: 'Listening Booth', icon: 'headphones', description: 'Compare recording metadata and save your preference. Audio playback is unavailable.' },
  { id: 'counter', name: 'The Counter', nav: 'Counter', icon: 'speech', description: 'Ask Walt about a deep cut or a great live take.' },
  { id: 'staff-picks', name: 'Staff Picks', nav: 'Staff Picks', icon: 'board', description: 'Browse collections assembled from the reference bins.' },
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
  window.addEventListener('popstate', callback);
  return () => {
    window.removeEventListener('hashchange', callback);
    window.removeEventListener('popstate', callback);
  };
}

function getArea() {
  return areas.find(({ id }) => '#' + id === window.location.hash)?.id ?? 'shop';
}

type CatalogContext = 'reference' | 'fictional' | 'research';
const contextKey = 'crate-catalog-context';

function readContext(): CatalogContext {
  try {
    const saved = window.sessionStorage.getItem(contextKey);
    return saved === 'fictional' || saved === 'research' ? saved : 'reference';
  } catch {
    return 'reference';
  }
}

function subscribeContext(callback: () => void) {
  window.addEventListener(contextKey, callback);
  return () => window.removeEventListener(contextKey, callback);
}

function CatalogContextSwitch({ context, researchAvailable, onSelect }: {
  context: CatalogContext;
  researchAvailable: boolean;
  onSelect: (value: CatalogContext) => void;
}) {
  return <div className="catalog-context">
    <div className="comparison-actions" role="group" aria-label="Catalog context">
      <button type="button" className="button button-outline" aria-pressed={context === 'reference'}
        onClick={() => onSelect('reference')}>Reference catalog</button>
      <button type="button" className="button button-outline" aria-pressed={context === 'fictional'}
        onClick={() => onSelect('fictional')}>Fictional demonstration</button>
      {researchAvailable && <button type="button" className="button button-outline" aria-pressed={context === 'research'}
        onClick={() => onSelect('research')}>Research catalog</button>}
    </div>
    {context === 'fictional' && <p>Fictional recordings, comparisons, and drafts are isolated from the reference library.</p>}
    {context === 'research' && <p>Milestone 2 research catalog with provisional identities and separate drafts.</p>}
  </div>;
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

const stations = areas.filter((area) => area.id !== 'shop');

type Navigate = (event: MouseEvent<HTMLAnchorElement>, destination: Area['id']) => void;

const cameraAnchors: Record<Area['id'], string> = {
  shop: '50% 50%',
  crates: '20% 76%',
  'listening-booth': '53% 36%',
  counter: '84% 35%',
  'staff-picks': '30% 30%',
  checkout: '86% 79%',
};

function ShopFront({ headingRef, paused, reduced, togglePause, onNavigate, greeted, finishGreeting }: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  paused: boolean;
  reduced: boolean;
  togglePause: () => void;
  onNavigate: Navigate;
  greeted: boolean;
  finishGreeting: () => void;
}) {
  return (
    <section className="immersive-lounge" data-motion={paused || reduced ? 'paused' : 'playing'} aria-labelledby="area-title">
      <h1 className="sr-only" id="area-title" ref={headingRef} tabIndex={-1}>Crate After Hours</h1>
      <div className="lounge-frame">
        <div className="after-hours-stage">
          <Image className="room-plate" src="/after-hours/room.webp" alt="" preload unoptimized width={512} height={341} />
          <div className="room-effects" aria-hidden="true">
            <span className="room-effect effect-walt" />
            <span className="room-effect effect-reels" />
            <span className="room-effect effect-vinyl" />
            <span className="room-effect effect-meters" />
            <span className="room-effect effect-haze" />
            <span className="room-effect effect-lamp" />
            {!greeted && !reduced && <span className="room-effect effect-greeting" onAnimationEnd={finishGreeting} />}
          </div>
          <nav aria-label="Shop hotspots">
            {stations.map((area) => (
              <a className={`hotspot hotspot-${area.id}`} key={area.id} href={`#${area.id}`}
                onClick={(event) => onNavigate(event, area.id)}>
                <ShopIcon name={area.icon} size={15} /><span>{stationNames[area.id]}</span>
              </a>
            ))}
          </nav>
        </div>
        <div className="lounge-controls">
          <div className="turntable-status" role="group" aria-label="On the Turntable">
            <ShopIcon name="record" size={17} />
            <span>Turntable</span><span className="turntable-state">No audio source connected</span>
          </div>
          <button className="motion-button" type="button" onClick={togglePause} disabled={reduced}>
            <ShopIcon name={paused || reduced ? 'play' : 'pause'} size={14} />
            {reduced ? 'Reduced motion on' : paused ? 'Resume motion' : 'Pause motion'}
          </button>
        </div>
      </div>
    </section>
  );
}

function clearCamera() {
  delete document.documentElement.dataset.loungeTravel;
  document.documentElement.style.removeProperty('--camera-focus');
}

export function Shop() {
  const current = useSyncExternalStore<Area['id']>(subscribeHash, getArea, () => 'shop');
  const area = areas.find(({ id }) => id === current) ?? areas[0];
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const firstArea = useRef(true);
  const [comparisonSeed, setComparisonSeed] = useState<string | null>(null);
  const [collectionSeed, setCollectionSeed] = useState<string | null>(null);
  const [contextOverride, setContextOverride] = useState<CatalogContext | null>(null);
  const savedContext = useSyncExternalStore<CatalogContext>(subscribeContext, readContext, () => 'reference');
  const catalogContext = contextOverride ?? savedContext;
  const context = catalogContext === 'research' && current !== 'staff-picks' ? 'reference' : catalogContext;
  const [status, setStatus] = useState('');
  const [counterEnabled, setCounterEnabled] = useState(true);
  const [paused, setPaused] = useState(false);
  const [greeted, setGreeted] = useState(false);
  const reduced = useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);
  const activeTransition = useRef<ViewTransition | null>(null);
  const navigationVersion = useRef(0);
  const shop = useShopState();
  const library = useLibraryState();

  function setContext(value: CatalogContext) {
    try {
      window.sessionStorage.setItem(contextKey, value);
      setContextOverride(null);
      window.dispatchEvent(new Event(contextKey));
    } catch {
      setContextOverride(value);
    }
  }

  useEffect(() => {
    if (firstArea.current && !window.location.hash) {
      firstArea.current = false;
      return;
    }
    firstArea.current = false;
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [current]);

  useEffect(() => {
    function cancelPendingTravel() {
      navigationVersion.current++;
      activeTransition.current?.skipTransition();
      activeTransition.current = null;
      clearCamera();
    }
    window.addEventListener('popstate', cancelPendingTravel);
    return () => window.removeEventListener('popstate', cancelPendingTravel);
  }, []);

  function navigate(event: MouseEvent<HTMLAnchorElement>, destination: Area['id']) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    const version = ++navigationVersion.current;
    const origin = window.location.href;
    activeTransition.current?.skipTransition();
    activeTransition.current = null;
    clearCamera();
    if (current === destination) return;

    const change = () => {
      if (version !== navigationVersion.current || window.location.href !== origin) return;
      if (current === 'shop') setGreeted(true);
      window.history.pushState(null, '', `#${destination}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
    if (paused || reduced || !document.startViewTransition || (current !== 'shop' && destination !== 'shop')) {
      change();
      return;
    }

    document.documentElement.style.setProperty('--camera-focus', cameraAnchors[current === 'shop' ? destination : current]);
    document.documentElement.dataset.loungeTravel = current === 'shop' ? 'in' : 'out';
    const animation = document.startViewTransition(() => flushSync(change));
    activeTransition.current = animation;
    const cleanUp = () => {
      if (activeTransition.current !== animation) return;
      activeTransition.current = null;
      clearCamera();
    };
    void animation.finished.then(cleanUp, cleanUp);
  }

  function startComparison(recordingId: string) {
    setComparisonSeed(recordingId);
    window.location.hash = 'listening-booth';
  }

  function openCollection(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    setCollectionSeed(id);
    setContext('reference');
    navigate(event, 'checkout');
  }

  return (
    <div className="site immersive-site">
      <a href="#main-content" className="skip-link" onClick={(event) => {
        event.preventDefault();
        mainRef.current?.focus();
      }}>Skip to content</a>
      <header className="masthead">
        <a href="#shop" className="wordmark" aria-label="Crate home" onClick={(event) => navigate(event, 'shop')}>
          <span className="wordmark-icon"><ShopIcon name="record" size={28} /></span>
          <span>crate<span className="wordmark-stop">.</span></span>
        </a>
        <nav className="primary-nav" aria-label="Main navigation">
          {areas.map((item) => (
            <a href={`#${item.id}`} key={item.id} onClick={(event) => navigate(event, item.id)} aria-current={current === item.id ? 'page' : undefined}>{item.nav}</a>
          ))}
        </nav>
        <div className="shop-sign"><ShopClock /><span>After Hours</span></div>
      </header>
      <main id="main-content" ref={mainRef} tabIndex={-1}>
        {current === 'shop' ? (
          <ShopFront headingRef={headingRef} paused={paused} reduced={reduced} togglePause={() => setPaused((value) => !value)}
            onNavigate={navigate} greeted={greeted} finishGreeting={() => setGreeted(true)} />
        ) : (
          <section className="workspace station-workspace" data-station={current} aria-labelledby="area-title">
            <header className="workspace-header">
              <div>
                <a className="return-link" href="#shop" onClick={(event) => navigate(event, 'shop')}>← Back to lounge</a>
                <h1 id="area-title" ref={headingRef} tabIndex={-1}>{area.name}</h1>
                <p>{area.description}</p>
              </div>
              <div className="station-closeup" aria-hidden="true" />
            </header>
            <CatalogContextSwitch context={context} researchAvailable={current === 'staff-picks'} onSelect={setContext} />
            {context === 'reference' && library.storageError && <p role="status">{library.storageError}</p>}
            {current === 'crates' && (context === 'fictional'
              ? <Crates {...shop} notify={setStatus} onCompare={startComparison} />
              : <ReferenceCrates {...library} notify={setStatus} onCompare={startComparison} />)}
            {current === 'listening-booth' && (context === 'fictional'
              ? <ListeningBooth {...shop} notify={setStatus} comparisonSeed={comparisonSeed} />
              : <ReferenceListeningBooth {...library} notify={setStatus} comparisonSeed={comparisonSeed} />)}
            {current === 'counter' && <>
              {context === 'fictional' ? <Counter state={shop.state} enabled={counterEnabled} /> :
                <section className="walt-dialogue" aria-labelledby="reference-walt-speaker">
                  <div className="walt-portrait" aria-hidden="true" />
                  <div className="walt-dialogue-body">
                    <div className="walt-speaker">
                      <h2 id="reference-walt-speaker">Walt</h2><span>Mock execution</span>
                    </div>
                    <p className="walt-line">Evening. What are you digging for?</p>
                  </div>
                </section>}
              <label className="counter-control">
                <input type="checkbox" checked={counterEnabled} onChange={(event) => setCounterEnabled(event.target.checked)} /> Enable Walt
              </label>
              {counterEnabled && context !== 'fictional' && <WaltRequest {...library} notify={setStatus} onOpenCollection={openCollection} />}
            </>}
            {current === 'staff-picks' && (context === 'fictional' ? <StaffPicks onCompare={startComparison} /> :
              context === 'research' ? <CatalogLab /> :
                <ReferenceStaffPicks {...library} notify={setStatus} onCompare={startComparison} />)}
            {current === 'checkout' && (context === 'fictional'
              ? <Checkout {...shop} notify={setStatus} />
              : <ReferenceCheckout {...library} notify={setStatus} collectionSeed={collectionSeed} />)}
          </section>
        )}
      </main>
      <p className="sr-only" role="status" aria-live="polite">{status}</p>
    </div>
  );
}
