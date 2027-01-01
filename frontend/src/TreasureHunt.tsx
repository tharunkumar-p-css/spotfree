import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

export interface TreasureHuntProps {
  apiBaseUrl: string;
  onBackToSpecial?: () => void;
}

interface TreasureLocation {
  id: number;
  slug: string;
  title: string;
  souvenir: string;
  souvenir_emoji: string;
  type: 'mcq' | 'discover';
  clue: string;
  options: string[];
  unlocked: boolean;
  completed: boolean;
  memory: string | null;
}

interface TreasureHeartsState {
  h1: { reply: string; confirmed_positive: boolean; saved_at: string | null };
  h2: { reply: string; saved_at: string | null };
  h3: { words: string; saved_at: string | null };
}

interface TreasurePublicState {
  started: boolean;
  completed: number[];
  completed_count: number;
  total_locations: number;
  all_locations_completed: boolean;
  discovered_cloud_items: string[];
  chest_unlocked: boolean;
  chest_opened: boolean;
  locations: TreasureLocation[];
  hearts: TreasureHeartsState;
  drafts: { h1: string; h2: string; h3: string };
}

type View = 'intro' | 'map' | 'loc' | 'chest' | 'heart' | 'gallery';

const CLOUD_ITEMS = [
  { key: 'stickers', label: 'Bubu & Dudu Stickers', emoji: '🧸', x: '12%', y: '18%' },
  { key: 'reels', label: 'Instagram Reels', emoji: '🎬', x: '58%', y: '14%' },
  { key: 'snapchat', label: 'Snapchat Chatting', emoji: '💬', x: '34%', y: '34%' },
  { key: 'drawings', label: 'My Drawings', emoji: '🎨', x: '74%', y: '32%' },
  { key: 'songs', label: 'Your Songs', emoji: '🎵', x: '14%', y: '52%' },
  { key: 'busstop', label: 'Bus-Stop Waiting', emoji: '🚏', x: '56%', y: '54%' },
  { key: 'prediction', label: 'Bus Prediction', emoji: '🚌', x: '30%', y: '72%' },
  { key: 'nicknames', label: 'Special Nicknames', emoji: '🏷️', x: '70%', y: '72%' },
];

const MAP_NODES = [
  { id: 1, x: 165, y: 120, color: '#d97706', glow: 'rgba(251,191,36,0.55)', emoji: '🥤', short: 'First Sip Village' },
  { id: 2, x: 560, y: 145, color: '#fb7185', glow: 'rgba(251,113,133,0.58)', emoji: '☕', short: 'Café Carnival' },
  { id: 3, x: 260, y: 290, color: '#22c55e', glow: 'rgba(74,222,128,0.55)', emoji: '🚂', short: 'Endless Pathways' },
  { id: 4, x: 640, y: 315, color: '#c084fc', glow: 'rgba(192,132,252,0.58)', emoji: '☁️', short: 'Cloud of Little Things' },
  { id: 5, x: 380, y: 455, color: '#f97316', glow: 'rgba(249,115,22,0.6)', emoji: '🏍️', short: 'One Day Boulevard' },
];

const CHEST_BURST_HEARTS = Array.from({ length: 68 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 68 + (i % 3 - 1) * 0.14;
  const dist = 90 + (i % 6) * 52;
  const chars = ['💞', '❤️', '💗', '💖', '💝', '✨'];
  return {
    id: i,
    tx: Math.round(Math.cos(angle) * dist),
    ty: Math.round(Math.sin(angle) * dist - 45),
    tr: Math.round(((i % 2 === 0 ? 1 : -1) * (15 + (i % 5) * 14))),
    char: chars[i % chars.length],
    size: 16 + (i % 4) * 7,
    dur: `${1.3 + (i % 5) * 0.28}s`,
    delay: `${(i % 8) * 0.045}s`,
  };
});

function createTreasureSound() {
  let ctx: AudioContext | null = null;
  const ensure = () => {
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      if (!ctx) ctx = new Ctor();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch {
      return null;
    }
  };
  const tone = (f: number, delay: number, dur: number, vol = 0.05, type: OscillatorType = 'sine') => {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.04);
  };
  return {
    bookOpen() { [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => tone(f, i * 0.1, 1.3, 0.045)); },
    tap() { tone(660, 0, 0.14, 0.03, 'triangle'); },
    correct() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.08, 0.8, 0.055)); },
    wrong() { tone(210, 0, 0.22, 0.035, 'sine'); },
    chestOpen() {
      [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.085, 1.8, 0.06));
      tone(95, 0.15, 0.25, 0.08, 'triangle');
    },
    heartSpark() { [587.33, 739.99, 880, 1174.66].forEach((f, i) => tone(f, i * 0.06, 0.9, 0.05)); },
  };
}

// Custom adorable Bubu & Dudu SVG holding ONE large glowing pink heart with dynamic text INSIDE
function BubuDuduHeartHolder({
  words,
  animateTyping = false,
  compact = false,
}: {
  words: string;
  animateTyping?: boolean;
  compact?: boolean;
}) {
  const [visibleCount, setVisibleCount] = useState<number>(animateTyping ? 0 : words.length);

  useEffect(() => {
    if (!animateTyping) {
      setVisibleCount(words.length);
      return;
    }
    setVisibleCount(0);
    const stepMs = words.length > 260 ? 14 : words.length > 120 ? 22 : 34;
    let idx = 0;
    const timer = window.setInterval(() => {
      idx += 1;
      setVisibleCount(idx);
      if (idx >= words.length) window.clearInterval(timer);
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [words, animateTyping]);

  const shownText = words.slice(0, visibleCount);
  const len = words.length;
  const fontClass =
    len > 280
      ? 'text-[11px] sm:text-xs leading-snug'
      : len > 160
      ? 'text-xs sm:text-sm leading-snug'
      : len > 70
      ? 'text-sm sm:text-base leading-relaxed'
      : 'text-base sm:text-xl leading-relaxed';

  return (
    <div className={`relative w-full mx-auto flex flex-col items-center ${compact ? 'max-w-[360px]' : 'max-w-[540px]'}`}>
      {/* Floating ambient 💝 sparkles around the bears */}
      <div className="pointer-events-none absolute inset-0 overflow-visible z-20">
        {[
          { left: '6%', top: '12%', delay: '0s', dur: '3.2s' },
          { left: '90%', top: '14%', delay: '0.7s', dur: '3.6s' },
          { left: '3%', top: '62%', delay: '1.3s', dur: '3.0s' },
          { left: '92%', top: '64%', delay: '0.4s', dur: '3.8s' },
          { left: '48%', top: '-4%', delay: '1.1s', dur: '2.9s' },
        ].map((p, i) => (
          <span
            key={i}
            className="absolute text-base sm:text-xl th-cup-bob"
            style={{ left: p.left, top: p.top, ['--dur' as string]: p.dur, ['--delay' as string]: p.delay }}
          >
            💝
          </span>
        ))}
      </div>

      {/* Unified Composition: Dudu (left) + LARGE GLOWING HEART (center, words inside) + Bubu (right) */}
      <div className="relative w-full flex items-end justify-center pt-4 pb-2">
        {/* Dudu (Brown Bear in Black Leather Jacket) — Left */}
        <svg
          viewBox="0 0 130 165"
          className={`${compact ? 'w-16 sm:w-20 -mr-5' : 'w-20 sm:w-28 md:w-32 -mr-6 sm:-mr-9'} shrink-0 z-20 drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]`}
          aria-label="Dudu holding the heart"
        >
          {/* Ears */}
          <circle cx="34" cy="30" r="14" fill="#9c6234" />
          <circle cx="34" cy="30" r="7" fill="#c88d5c" />
          <circle cx="96" cy="30" r="14" fill="#9c6234" />
          <circle cx="96" cy="30" r="7" fill="#c88d5c" />
          {/* Head */}
          <ellipse cx="65" cy="60" rx="40" ry="34" fill="#a86a3a" />
          {/* Aviator goggles */}
          <path d="M27 42 Q65 28 103 42" stroke="#3b2618" strokeWidth="6" fill="none" />
          <circle cx="48" cy="38" r="9.5" fill="#4b5563" stroke="#1f2937" strokeWidth="2.5" />
          <circle cx="46" cy="36" r="4" fill="#bae6fd" opacity="0.7" />
          <circle cx="82" cy="38" r="9.5" fill="#4b5563" stroke="#1f2937" strokeWidth="2.5" />
          <circle cx="80" cy="36" r="4" fill="#bae6fd" opacity="0.7" />
          {/* Face */}
          <ellipse cx="65" cy="69" rx="16" ry="12" fill="#e6be98" />
          <circle cx="52" cy="58" r="3.6" fill="#1c1917" />
          <circle cx="78" cy="58" r="3.6" fill="#1c1917" />
          <circle cx="53" cy="57" r="1.2" fill="#fff" />
          <circle cx="79" cy="57" r="1.2" fill="#fff" />
          <ellipse cx="38" cy="68" rx="8" ry="5" fill="#f472b6" opacity="0.45" />
          <ellipse cx="92" cy="68" rx="8" ry="5" fill="#f472b6" opacity="0.45" />
          <ellipse cx="65" cy="65" rx="5.5" ry="3.8" fill="#1c1917" />
          <path d="M58 72 Q65 78 72 72" stroke="#3b2618" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* Body / Black leather jacket */}
          <path d="M30 96 C30 88 100 88 100 96 L106 146 C106 154 24 154 24 146 Z" fill="#1f242c" />
          <path d="M46 92 L65 112 L84 92" fill="#78350f" />
          <path d="M50 92 L65 108 L80 92" stroke="#3f3f46" strokeWidth="4" fill="none" />
          {/* Arm reaching in to hold heart */}
          <path d="M90 106 Q116 112 124 102" stroke="#1f242c" strokeWidth="18" strokeLinecap="round" fill="none" />
          <circle cx="122" cy="102" r="9.5" fill="#a86a3a" />
          {/* Boots */}
          <rect x="34" y="146" width="24" height="14" rx="7" fill="#5c3a21" />
          <rect x="72" y="146" width="24" height="14" rx="7" fill="#5c3a21" />
        </svg>

        {/* ONE LARGE GLOWING PINK HEART HELD BETWEEN THEM — Her exact words INSIDE */}
        <div
          className={`relative z-10 shrink-0 flex items-center justify-center ${
            compact ? 'w-[225px] h-[205px] sm:w-[255px] sm:h-[232px]' : 'w-[245px] h-[225px] sm:w-[325px] sm:h-[296px] md:w-[365px] md:h-[330px]'
          }`}
        >
          <div
            className="hp-aura-breath pointer-events-none absolute inset-[-10%] rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(244,114,182,0.52) 0%, rgba(251,113,133,0.18) 50%, transparent 74%)',
            }}
          />
          <svg
            viewBox="0 0 320 290"
            className="absolute inset-0 w-full h-full drop-shadow-[0_14px_30px_rgba(236,72,153,0.55)]"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="th-bd-heart-grad" cx="42%" cy="32%" r="72%">
                <stop offset="0%" stopColor="#ffd1e6" />
                <stop offset="32%" stopColor="#f472b6" />
                <stop offset="72%" stopColor="#e11d48" />
                <stop offset="100%" stopColor="#9f1239" />
              </radialGradient>
            </defs>
            <path
              d="M 160 270 C 154 266 18 180 18 92 C 18 40 58 12 106 12 C 134 12 150 30 160 52 C 170 30 186 12 214 12 C 262 12 302 40 302 92 C 302 180 166 266 160 270 Z"
              fill="url(#th-bd-heart-grad)"
              stroke="rgba(255,241,242,0.75)"
              strokeWidth="3.5"
            />
            <ellipse cx="98" cy="68" rx="40" ry="22" transform="rotate(-24 98 68)" fill="rgba(255,255,255,0.28)" />
          </svg>

          {/* Exact message cleanly contained INSIDE the heart lobes with scroll fallback for long notes */}
          <div className="relative z-10 w-[72%] h-[58%] mb-[8%] flex items-center justify-center overflow-y-auto px-2 py-1 scrollbar-thin">
            <p className={`special-script text-white text-center whitespace-pre-wrap break-words drop-shadow-[0_1px_6px_rgba(76,5,25,0.65)] ${fontClass}`}>
              {shownText}
            </p>
          </div>
        </div>

        {/* Bubu (White Bear in Cream Knitted Sweater with Red Bow) — Right */}
        <svg
          viewBox="0 0 130 165"
          className={`${compact ? 'w-16 sm:w-20 -ml-5' : 'w-20 sm:w-28 md:w-32 -ml-6 sm:-ml-9'} shrink-0 z-20 drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]`}
          aria-label="Bubu holding the heart"
        >
          {/* Ears */}
          <circle cx="34" cy="30" r="13.5" fill="#f5f5f4" />
          <circle cx="34" cy="30" r="6.5" fill="#fecdd3" />
          <circle cx="96" cy="30" r="13.5" fill="#f5f5f4" />
          <circle cx="96" cy="30" r="6.5" fill="#fecdd3" />
          {/* Head */}
          <ellipse cx="65" cy="60" rx="39" ry="33" fill="#fafaf9" />
          <circle cx="52" cy="58" r="3.6" fill="#1c1917" />
          <circle cx="78" cy="58" r="3.6" fill="#1c1917" />
          <circle cx="53" cy="57" r="1.2" fill="#fff" />
          <circle cx="79" cy="57" r="1.2" fill="#fff" />
          <ellipse cx="38" cy="68" rx="8.5" ry="5" fill="#fda4af" opacity="0.58" />
          <ellipse cx="92" cy="68" rx="8.5" ry="5" fill="#fda4af" opacity="0.58" />
          <ellipse cx="65" cy="65" rx="5" ry="3.5" fill="#1c1917" />
          <path d="M58 72 Q65 78 72 72" stroke="#44403c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* Cream knitted sweater */}
          <path d="M30 96 C30 88 100 88 100 96 L106 146 C106 154 24 154 24 146 Z" fill="#efe6d5" />
          <path d="M38 108 H92 M36 122 H94 M34 136 H96" stroke="#d6c6a8" strokeWidth="2" strokeDasharray="5 4" />
          {/* Cute red bow */}
          <path d="M65 98 L54 91 L54 105 Z" fill="#e11d48" />
          <path d="M65 98 L76 91 L76 105 Z" fill="#e11d48" />
          <circle cx="65" cy="98" r="3.5" fill="#be123c" />
          {/* Arm reaching in to hold heart */}
          <path d="M40 106 Q14 112 6 102" stroke="#efe6d5" strokeWidth="18" strokeLinecap="round" fill="none" />
          <circle cx="8" cy="102" r="9.5" fill="#fafaf9" />
          {/* Boots */}
          <rect x="34" y="146" width="24" height="14" rx="7" fill="#9c7a5b" />
          <rect x="72" y="146" width="24" height="14" rx="7" fill="#9c7a5b" />
        </svg>
      </div>
    </div>
  );
}

export default function TreasureHunt({ apiBaseUrl, onBackToSpecial }: TreasureHuntProps) {
  const [state, setState] = useState<TreasurePublicState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [view, setView] = useState<View>('intro');
  const [activeLocId, setActiveLocId] = useState<number>(1);
  const [activeHeart, setActiveHeart] = useState<'h1' | 'h2' | 'h3'>('h1');
  const [soundOn, setSoundOn] = useState<boolean>(true);

  // Opening cinematic sequence phase
  const [introStep, setIntroStep] = useState<number>(0);

  // Map pan & zoom (mobile-friendly!)
  const [mapZoom, setMapZoom] = useState<number>(1);
  const [mapPan, setMapPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const mapDragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  // Location interaction state
  const [glassesTapped, setGlassesTapped] = useState<number[]>([]);
  const [mcqFeedback, setMcqFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [mcqBusy, setMcqBusy] = useState<boolean>(false);
  const [carnivalStage, setCarnivalStage] = useState<number>(1);

  // Final chest & heart explosion state
  const [chestOpening, setChestOpening] = useState<boolean>(false);
  const [chestBurst, setChestBurst] = useState<boolean>(false);
  const [showThreeHearts, setShowThreeHearts] = useState<boolean>(false);

  // Special Hearts inputs & drafts
  const [h1Input, setH1Input] = useState<string>('');
  const [h1AwaitingConfirm, setH1AwaitingConfirm] = useState<boolean>(false);
  const [h1Burst, setH1Burst] = useState<boolean>(false);
  const [h2Input, setH2Input] = useState<string>('');
  const [h2Burst, setH2Burst] = useState<boolean>(false);
  const [h3Input, setH3Input] = useState<string>('');
  const [h3Editing, setH3Editing] = useState<boolean>(false);
  const [heartBusy, setHeartBusy] = useState<boolean>(false);
  const [heartNotice, setHeartNotice] = useState<string | null>(null);

  const soundRef = useRef<ReturnType<typeof createTreasureSound> | null>(null);
  if (!soundRef.current && typeof window !== 'undefined') soundRef.current = createTreasureSound();

  const loadState = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/state`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: TreasurePublicState = await res.json();
      setState(data);
      setH1Input(data.drafts.h1 || data.hearts.h1.reply || '');
      setH2Input(data.drafts.h2 || data.hearts.h2.reply || '');
      setH3Input(data.drafts.h3 || data.hearts.h3.words || '');
      if (data.chest_opened) setShowThreeHearts(true);
      if (data.started) setView('map');
    } catch {
      setErrorMsg('Could not load your treasure map right now. Please check your connection.');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Cinematic opening book sequence
  useEffect(() => {
    if (view !== 'intro') return;
    setIntroStep(0);
    const t1 = window.setTimeout(() => setIntroStep(1), 650);  // book appears
    const t2 = window.setTimeout(() => setIntroStep(2), 1650); // book opens + golden light
    const t3 = window.setTimeout(() => setIntroStep(3), 2650); // map & 5 destinations emerge
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [view]);

  // Comfortable initial zoom on small mobile screens
  useEffect(() => {
    if (view === 'map' && typeof window !== 'undefined') {
      if (window.innerWidth < 640) {
        setMapZoom(1.32);
        setMapPan({ x: 80, y: 10 });
      } else {
        setMapZoom(1);
        setMapPan({ x: 0, y: 0 });
      }
    }
  }, [view]);

  // Auto-reveal happy paragraph after funny paragraph in Location 02
  useEffect(() => {
    if (view === 'loc' && activeLocId === 2) {
      const loc = state?.locations.find((l) => l.id === 2);
      if (loc?.completed) {
        setCarnivalStage(1);
        const t = window.setTimeout(() => setCarnivalStage(2), 1800);
        return () => window.clearTimeout(t);
      }
    }
  }, [view, activeLocId, state?.completed]);

  const activeLoc = useMemo(
    () => state?.locations.find((l) => l.id === activeLocId) || null,
    [state, activeLocId]
  );

  const handleStartAdventure = async () => {
    if (soundOn) soundRef.current?.bookOpen();
    setView('map');
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/start`, { method: 'POST' });
      if (res.ok) {
        const d = await res.json();
        if (d.state) setState(d.state);
      }
    } catch {}
  };

  const openLocation = (locId: number) => {
    const loc = state?.locations.find((l) => l.id === locId);
    if (!loc || !loc.unlocked) return;
    if (soundOn) soundRef.current?.tap();
    setActiveLocId(locId);
    setMcqFeedback(null);
    setGlassesTapped([]);
    setCarnivalStage(loc.completed ? 1 : 0);
    setView('loc');
  };

  const handleSubmitMcq = async (locId: number, option: string) => {
    if (mcqBusy) return;
    setMcqBusy(true);
    setMcqFeedback(null);
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location_id: locId, answer: option }),
      });
      const data = await res.json();
      if (res.ok && data.state) setState(data.state);
      if (data.correct) {
        if (soundOn) soundRef.current?.correct();
        setMcqFeedback({ text: data.message || 'Correct! ❤️', ok: true });
      } else {
        if (soundOn) soundRef.current?.wrong();
        setMcqFeedback({ text: data.message || 'Try again! 💭', ok: false });
      }
    } catch {
      setMcqFeedback({ text: 'Network error. Please try again.', ok: false });
    } finally {
      setMcqBusy(false);
    }
  };

  const handleDiscoverCloudItem = async (itemKey: string) => {
    if (soundOn) soundRef.current?.tap();
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/discover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_key: itemKey }),
      });
      const data = await res.json();
      if (res.ok && data.state) {
        const wasDone = state?.locations.find((l) => l.id === 4)?.completed;
        const nowDone = data.state.locations.find((l: TreasureLocation) => l.id === 4)?.completed;
        setState(data.state);
        if (!wasDone && nowDone && soundOn) soundRef.current?.correct();
      }
    } catch {}
  };

  const handleOpenChest = async () => {
    if (!state?.chest_unlocked || chestOpening) return;
    setChestOpening(true);
    setChestBurst(true);
    if (soundOn) soundRef.current?.chestOpen();
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/chest`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.state) setState(data.state);
    } catch {}
    window.setTimeout(() => {
      setShowThreeHearts(true);
    }, 1500);
    window.setTimeout(() => {
      setChestBurst(false);
      setChestOpening(false);
    }, 2800);
  };

  const saveHeartDraft = async (heart: 'h1' | 'h2' | 'h3', val: string) => {
    try {
      await fetch(`${apiBaseUrl}/special/treasure/heart`, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          heart === 'h3' ? { heart, words: val, is_draft: true } : { heart, reply: val, is_draft: true }
        ),
      });
    } catch {}
  };

  const handleSaveHeart1 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!h1Input.trim()) {
      setHeartNotice('Please type your reply first ❤️');
      return;
    }
    setHeartBusy(true);
    setHeartNotice(null);
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/heart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heart: 'h1', reply: h1Input.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.state) setState(data.state);
      setH1AwaitingConfirm(true);
      setHeartNotice('Your reply is saved ❤️ Confirm below if it was a happy yes!');
    } catch {
      setHeartNotice('Could not save right now. Please try again.');
    } finally {
      setHeartBusy(false);
    }
  };

  const handleConfirmHeart1Positive = async (positive: boolean) => {
    setHeartBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/heart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heart: 'h1', confirmed_positive: positive }),
      });
      const data = await res.json();
      if (res.ok && data.state) setState(data.state);
      setH1AwaitingConfirm(false);
      if (positive) {
        if (soundOn) soundRef.current?.chestOpen();
        setH1Burst(true);
        window.setTimeout(() => setH1Burst(false), 2200);
        setHeartNotice('Ennodaiya Angry Bird ❤️');
      } else {
        setHeartNotice('Your exact reply has been saved with love 💌');
      }
    } catch {
      setHeartNotice('Could not save confirmation.');
    } finally {
      setHeartBusy(false);
    }
  };

  const handleSaveHeart2 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!h2Input.trim()) {
      setHeartNotice('Un answer inga ezhuthu ❤️');
      return;
    }
    setHeartBusy(true);
    setHeartNotice(null);
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/heart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heart: 'h2', reply: h2Input.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.state) setState(data.state);
      if (soundOn) soundRef.current?.heartSpark();
      setH2Burst(true);
      window.setTimeout(() => setH2Burst(false), 1800);
      setHeartNotice('Saved forever in this heart 💞');
    } catch {
      setHeartNotice('Could not save right now. Please try again.');
    } finally {
      setHeartBusy(false);
    }
  };

  const handleSaveHeart3 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!h3Input.trim()) {
      setHeartNotice('Un manasula irukkuradha ezhuthu 💝');
      return;
    }
    setHeartBusy(true);
    setHeartNotice(null);
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/heart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heart: 'h3', words: h3Input.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.state) setState(data.state);
      if (soundOn) soundRef.current?.chestOpen();
      setH3Editing(false);
      setHeartNotice('Kept safely inside Bubu & Dudu’s heart forever 💝');
    } catch {
      setHeartNotice('Could not save right now. Please try again.');
    } finally {
      setHeartBusy(false);
    }
  };

  const allHeartsDone = Boolean(
    state?.hearts.h1.saved_at && state?.hearts.h2.saved_at && state?.hearts.h3.words
  );

  // Loading & Error screens
  if (loading) {
    return (
      <div className="th-intro-bg min-h-[75dvh] w-full flex flex-col items-center justify-center p-6 text-center text-amber-100 gap-4">
        <div className="w-12 h-12 rounded-full border-2 border-amber-300/30 border-t-amber-300 animate-spin" />
        <p className="special-serif italic text-base">Opening Angry Bird&apos;s Treasure Book...</p>
      </div>
    );
  }

  if (errorMsg || !state) {
    return (
      <div className="th-intro-bg min-h-[75dvh] w-full flex flex-col items-center justify-center p-6 text-center text-rose-100 gap-4">
        <span className="text-4xl">📖</span>
        <p className="text-sm sm:text-base max-w-sm">{errorMsg || 'Unable to load treasure hunt.'}</p>
        <button
          type="button"
          onClick={loadState}
          className="px-6 py-2.5 rounded-full bg-amber-500/80 hover:bg-amber-400 text-black font-bold text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full min-h-[calc(100dvh-7rem)] overflow-x-hidden flex flex-col">
      {/* Persistent Discreet Top Bar Controls */}
      <div className="fixed lg:sticky top-14 lg:top-0 z-40 w-full flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-black/45 backdrop-blur-md border-b border-amber-200/15">
        <div className="flex items-center gap-2 min-w-0">
          {onBackToSpecial && (
            <button
              type="button"
              onClick={onBackToSpecial}
              className="min-h-[34px] px-3 py-1 rounded-full bg-white/8 hover:bg-white/15 border border-amber-200/25 text-amber-100 text-xs font-semibold whitespace-nowrap touch-manipulation"
            >
              ← Special
            </button>
          )}
          {view !== 'map' && view !== 'intro' && (
            <button
              type="button"
              onClick={() => setView('map')}
              className="min-h-[34px] px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/35 text-amber-100 text-xs font-semibold whitespace-nowrap touch-manipulation"
            >
              🗺️ Map
            </button>
          )}
          <span className="hidden sm:inline text-xs text-amber-100/85 font-medium truncate">
            Angry Bird&apos;s Treasure Hunt • {state.completed_count}/5 Memories
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {view !== 'intro' && (
            <button
              type="button"
              onClick={() => setView('intro')}
              className="min-h-[34px] px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/15 border border-amber-200/20 text-amber-100/90 text-[11px] font-medium touch-manipulation"
              title="Replay opening animation"
            >
              ✨ Intro
            </button>
          )}
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="min-h-[34px] min-w-[34px] rounded-full bg-white/8 hover:bg-white/15 border border-amber-200/20 text-amber-100 text-xs flex items-center justify-center touch-manipulation"
            aria-label={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>
      </div>

      {/* ================================================================
          1. CINEMATIC OPENING ANIMATION (Magical Treasure Book -> Map)
         ================================================================ */}
      {view === 'intro' && (
        <div className="th-intro-bg relative flex-1 min-h-[82dvh] flex flex-col items-center justify-center px-4 py-10 overflow-hidden text-center">
          {/* Floating Golden Particles */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 24 }, (_, i) => (
              <span
                key={i}
                className="hp-particle absolute bottom-[-6%] rounded-full"
                style={{
                  left: `${4 + ((i * 39) % 92)}%`,
                  width: i % 3 === 0 ? 5 : 3,
                  height: i % 3 === 0 ? 5 : 3,
                  backgroundColor: i % 2 === 0 ? '#fde68a' : '#fda4af',
                  boxShadow: i % 2 === 0 ? '0 0 12px #f59e0b' : '0 0 10px #f472b6',
                  ['--hp-dur' as string]: `${10 + (i % 6) * 1.9}s`,
                  ['--hp-delay' as string]: `${(i * 0.6) % 9}s`,
                  ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 16}px`,
                }}
              />
            ))}
          </div>

          <div className="relative z-10 max-w-2xl w-full flex flex-col items-center gap-6">
            {/* Magical Old Treasure Book -> Opens -> Golden Light -> 5 Emerging Destinations */}
            <div className="relative w-64 h-44 sm:w-80 sm:h-52 flex items-center justify-center" style={{ perspective: '1000px' }}>
              {/* Warm golden light emerging */}
              {introStep >= 2 && (
                <div
                  className="th-golden-burst pointer-events-none absolute inset-0 rounded-full"
                  style={{ background: 'radial-gradient(circle, rgba(253,230,138,0.62) 0%, rgba(244,114,182,0.22) 48%, transparent 72%)' }}
                />
              )}

              {/* Ornate Treasure Book */}
              <div className={`relative w-52 h-36 sm:w-64 sm:h-44 rounded-r-xl rounded-l-md shadow-[0_24px_55px_rgba(0,0,0,0.75)] ${introStep >= 1 ? 'th-book-appear' : 'opacity-0'}`}>
                {/* Open Parchment Pages inside */}
                <div className="absolute inset-0 rounded-r-xl rounded-l-md bg-gradient-to-br from-[#fef3c7] via-[#fde68a] to-[#e7c288] border-2 border-[#78350f] overflow-hidden flex items-center justify-center">
                  {introStep >= 3 && (
                    <svg viewBox="0 0 260 170" className="w-full h-full p-2">
                      <path
                        d="M36 44 Q95 26 140 52 T222 44 M54 110 Q120 82 158 118 T214 118"
                        fill="none"
                        stroke="#b45309"
                        strokeWidth="2.2"
                        className="th-path-dash"
                      />
                      {[
                        [36, 44, '🥤'],
                        [134, 48, '☕'],
                        [222, 44, '🚂'],
                        [82, 114, '☁️'],
                        [198, 122, '🏍️'],
                      ].map(([cx, cy, em], idx) => (
                        <g key={idx}>
                          <circle cx={cx as number} cy={cy as number} r="13" fill="#fffbeb" stroke="#d97706" strokeWidth="1.8" />
                          <text x={cx as number} y={(cy as number) + 5} textAnchor="middle" fontSize="13">{em}</text>
                        </g>
                      ))}
                    </svg>
                  )}
                </div>

                {/* Front Ornate Leather Cover (swings open!) */}
                <div
                  className={`absolute inset-0 rounded-r-xl rounded-l-md border-2 border-amber-400/70 bg-gradient-to-br from-[#451a03] via-[#2c0d16] to-[#1c070d] flex flex-col items-center justify-center text-amber-200 ${
                    introStep >= 2 ? 'th-book-cover' : ''
                  }`}
                >
                  <div className="absolute inset-2.5 border border-amber-400/45 rounded-lg pointer-events-none" />
                  <span className="text-3xl mb-1 drop-shadow-[0_0_12px_rgba(251,191,36,0.7)]">❤️</span>
                  <span className="special-serif text-[11px] uppercase tracking-[0.22em] text-amber-200/90 font-semibold">
                    Our Memories
                  </span>
                </div>
              </div>
            </div>

            {/* Title, Subtitle & CTA */}
            <div className={`space-y-3 transition-all duration-700 ${introStep >= 1 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
              <h1 className="special-serif text-3xl sm:text-5xl md:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-rose-100 to-amber-200 drop-shadow-[0_4px_24px_rgba(251,191,36,0.35)] leading-tight">
                Angry Bird&apos;s Treasure Hunt
              </h1>
              <p className="special-serif italic text-sm sm:text-xl text-amber-100/85 max-w-lg mx-auto">
                Five Memories, One Journey, A Special Treasure Awaits...
              </p>
            </div>

            <button
              type="button"
              onClick={handleStartAdventure}
              className="hp-btn-magic min-h-[54px] px-8 sm:px-10 py-3.5 rounded-full text-sm sm:text-base font-bold tracking-[0.08em] text-white hover:scale-[1.04] active:scale-[0.97] transition-transform touch-manipulation"
            >
              Start Our Adventure →
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          2. INTERACTIVE FIVE-DESTINATION FANTASY MAP (Touch Pan & Zoom)
         ================================================================ */}
      {view === 'map' && (
        <div className="th-map-bg flex-1 px-3 sm:px-6 py-5 sm:py-7 flex flex-col items-center gap-5">
          {/* Header & Progress */}
          <div className="max-w-4xl w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-center sm:text-left">
            <div>
              <h2 className="special-serif text-2xl sm:text-3xl font-bold text-amber-100">
                Angry Bird&apos;s Treasure Map 🗺️
              </h2>
              <p className="text-xs sm:text-sm text-pink-200/80">
                {state.all_locations_completed
                  ? 'All 5 memories unlocked! Open the Golden Treasure Chest ✨'
                  : `Progress: ${state.completed_count}/5 memories discovered`}
              </p>
            </div>
            {/* Souvenir Collection Shelf */}
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {state.locations.map((loc) => (
                <div
                  key={loc.id}
                  title={loc.completed ? `${loc.souvenir} Collected!` : `Locked: ${loc.title}`}
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center text-lg transition-all ${
                    loc.completed
                      ? 'bg-amber-400/25 border-amber-300/70 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                      : 'bg-black/35 border-white/15 opacity-45 grayscale'
                  }`}
                >
                  {loc.completed ? loc.souvenir_emoji : '🔒'}
                </div>
              ))}
            </div>
          </div>

          {/* Pan & Zoom Fantasy Map Canvas */}
          <div className="relative max-w-4xl w-full rounded-3xl border border-amber-300/30 bg-[#1a1021]/90 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden">
            {/* Map Zoom Controls */}
            <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMapZoom((z) => Math.min(2.1, Number((z + 0.25).toFixed(2))))}
                className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 border border-amber-200/35 text-amber-100 text-base font-bold touch-manipulation"
                aria-label="Zoom in map"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => setMapZoom((z) => Math.max(0.85, Number((z - 0.25).toFixed(2))))}
                className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 border border-amber-200/35 text-amber-100 text-base font-bold touch-manipulation"
                aria-label="Zoom out map"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => {
                  setMapZoom(1);
                  setMapPan({ x: 0, y: 0 });
                }}
                className="h-9 px-3 rounded-full bg-black/60 hover:bg-black/80 border border-amber-200/35 text-amber-100 text-xs font-semibold touch-manipulation"
              >
                Fit
              </button>
            </div>

            <div
              className="relative w-full h-[390px] sm:h-[470px] overflow-hidden cursor-grab active:cursor-grabbing"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                mapDragRef.current = { sx: e.clientX, sy: e.clientY, ox: mapPan.x, oy: mapPan.y };
              }}
              onPointerMove={(e) => {
                if (!mapDragRef.current) return;
                const dx = e.clientX - mapDragRef.current.sx;
                const dy = e.clientY - mapDragRef.current.sy;
                setMapPan({
                  x: Math.max(-240, Math.min(240, mapDragRef.current.ox + dx)),
                  y: Math.max(-180, Math.min(180, mapDragRef.current.oy + dy)),
                });
              }}
              onPointerUp={() => { mapDragRef.current = null; }}
              onPointerCancel={() => { mapDragRef.current = null; }}
              onPointerLeave={() => { mapDragRef.current = null; }}
            >
              <div
                className="w-full h-full flex items-center justify-center transition-transform duration-150 ease-out"
                style={{ transform: `translate3d(${mapPan.x}px, ${mapPan.y}px, 0) scale(${mapZoom})` }}
              >
                <svg viewBox="0 0 800 540" className="w-full h-full select-none">
                  {/* Atmospheric Fantasy Continent Silhouettes */}
                  <defs>
                    <radialGradient id="th-map-halo" cx="50%" cy="50%" r="55%">
                      <stop offset="0%" stopColor="rgba(251,191,36,0.18)" />
                      <stop offset="100%" stopColor="rgba(20,10,30,0)" />
                    </radialGradient>
                  </defs>
                  <rect width="800" height="540" fill="url(#th-map-halo)" />
                  <ellipse cx="170" cy="128" rx="95" ry="62" fill="rgba(217,119,6,0.16)" />
                  <ellipse cx="565" cy="148" rx="108" ry="64" fill="rgba(251,113,133,0.16)" />
                  <ellipse cx="260" cy="296" rx="108" ry="62" fill="rgba(34,197,94,0.15)" />
                  <ellipse cx="640" cy="318" rx="108" ry="62" fill="rgba(192,132,252,0.17)" />
                  <ellipse cx="395" cy="455" rx="135" ry="56" fill="rgba(249,115,22,0.18)" />

                  {/* Glowing Dotted Pathways Connecting All 5 Destinations + Final Chest */}
                  {[
                    ['M165 120 Q365 80 560 145', 1],
                    ['M560 145 Q420 225 260 290', 2],
                    ['M260 290 Q450 260 640 315', 3],
                    ['M640 315 Q525 405 380 455', 4],
                    ['M380 455 Q520 475 660 455', 5],
                  ].map(([d, req], idx) => {
                    const lit = state.completed.includes(req as number);
                    return (
                      <path
                        key={idx}
                        d={d as string}
                        fill="none"
                        stroke={lit ? '#fde68a' : 'rgba(255,255,255,0.22)'}
                        strokeWidth={lit ? 4 : 2.5}
                        className="th-path-dash"
                      />
                    );
                  })}

                  {/* 5 Destination Portals */}
                  {MAP_NODES.map((n) => {
                    const loc = state.locations.find((l) => l.id === n.id)!;
                    return (
                      <foreignObject key={n.id} x={n.x - 82} y={n.y - 46} width="164" height="106">
                        <div className="w-full h-full flex flex-col items-center justify-center">
                          <button
                            type="button"
                            onClick={() => openLocation(n.id)}
                            disabled={!loc.unlocked}
                            className={`w-14 h-14 rounded-full border-2 flex items-center justify-center text-2xl transition-all touch-manipulation ${
                              loc.completed
                                ? 'bg-amber-400/35 border-amber-200 shadow-[0_0_24px_rgba(251,191,36,0.75)] hover:scale-110'
                                : loc.unlocked
                                ? 'th-portal-pulse bg-black/55 border-pink-200 hover:scale-110'
                                : 'bg-black/60 border-white/20 opacity-45 cursor-not-allowed'
                            }`}
                            style={{ boxShadow: loc.unlocked ? `0 0 22px ${n.glow}` : undefined }}
                          >
                            {loc.unlocked ? n.emoji : '🔒'}
                          </button>
                          <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-black/70 border border-white/15 text-[10px] font-bold text-amber-50 whitespace-nowrap">
                            0{n.id} • {n.short} {loc.completed ? '✓' : ''}
                          </span>
                        </div>
                      </foreignObject>
                    );
                  })}

                  {/* Final Golden Treasure Chest Portal */}
                  <foreignObject x={595} y={405} width="150" height="105">
                    <div className="w-full h-full flex flex-col items-center justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (!state.chest_unlocked) return;
                          if (soundOn) soundRef.current?.tap();
                          setView(state.chest_opened && allHeartsDone ? 'gallery' : 'chest');
                        }}
                        disabled={!state.chest_unlocked}
                        className={`w-16 h-16 rounded-2xl border-2 flex items-center justify-center text-3xl transition-all touch-manipulation ${
                          state.chest_unlocked
                            ? 'th-portal-pulse bg-gradient-to-br from-amber-400/45 to-pink-500/45 border-amber-200 hover:scale-110'
                            : 'bg-black/60 border-white/20 opacity-40 cursor-not-allowed'
                        }`}
                      >
                        {state.chest_unlocked ? '🎁' : '🔒'}
                      </button>
                      <span className="mt-1 px-2.5 py-0.5 rounded-full bg-black/75 border border-amber-300/35 text-[10px] font-bold text-amber-100 whitespace-nowrap">
                        Final Treasure
                      </span>
                    </div>
                  </foreignObject>
                </svg>
              </div>
            </div>
            <p className="text-center text-[11px] text-amber-100/65 pb-2.5">
              Drag to pan • Use + / − to zoom • Tap a glowing portal to enter
            </p>
          </div>

          {/* Mobile-Friendly Quick Destination Switcher */}
          <div className="max-w-4xl w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {state.locations.map((loc) => (
              <button
                key={loc.id}
                type="button"
                disabled={!loc.unlocked}
                onClick={() => openLocation(loc.id)}
                className={`min-h-[54px] px-4 py-3 rounded-2xl border text-left flex items-center gap-3 transition-all touch-manipulation ${
                  loc.completed
                    ? 'bg-amber-400/15 border-amber-300/45 text-amber-50 hover:bg-amber-400/20'
                    : loc.unlocked
                    ? 'bg-pink-500/20 border-pink-300/45 text-rose-50 hover:bg-pink-500/30'
                    : 'bg-black/30 border-white/10 text-zinc-500 cursor-not-allowed'
                }`}
              >
                <span className="text-2xl shrink-0">{loc.unlocked ? loc.souvenir_emoji : '🔒'}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate">0{loc.id} • {loc.title}</p>
                  <p className="text-[11px] opacity-80">{loc.completed ? 'Unlocked • Tap to revisit' : loc.unlocked ? 'Ready to explore →' : 'Complete previous stop'}</p>
                </div>
              </button>
            ))}

            <button
              type="button"
              disabled={!state.chest_unlocked}
              onClick={() => setView(state.chest_opened && allHeartsDone ? 'gallery' : 'chest')}
              className={`min-h-[54px] px-4 py-3 rounded-2xl border text-left flex items-center gap-3 transition-all touch-manipulation ${
                state.chest_unlocked
                  ? 'hp-btn-magic border-amber-200/70 text-white'
                  : 'bg-black/30 border-white/10 text-zinc-500 cursor-not-allowed'
              }`}
            >
              <span className="text-2xl shrink-0">{state.chest_unlocked ? '💞' : '🔒'}</span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate">Final Treasure Chest</p>
                <p className="text-[11px] opacity-85">{state.chest_unlocked ? 'Open your surprise ✨' : 'Unlock all 5 memories'}</p>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          3–7. FIVE DISTINCT ILLUSTRATED FULL-SCREEN DESTINATIONS
         ================================================================ */}
      {view === 'loc' && activeLoc && (
        <div
          className={`flex-1 px-4 sm:px-6 py-6 sm:py-9 flex flex-col items-center justify-start gap-6 overflow-hidden relative ${
            activeLoc.id === 1 ? 'th-loc-1 text-[#3e2112]' :
            activeLoc.id === 2 ? 'th-loc-2 text-[#451a03]' :
            activeLoc.id === 3 ? 'th-loc-3 text-[#052e16]' :
            activeLoc.id === 4 ? 'th-loc-4 text-[#3b0764]' :
            'th-loc-5 text-amber-50'
          }`}
        >
          {/* Destination Heading */}
          <div className="text-center space-y-1 max-w-2xl z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/20 backdrop-blur-sm text-xs font-bold uppercase tracking-wider">
              <span>{activeLoc.souvenir_emoji}</span>
              <span>Location 0{activeLoc.id}</span>
            </span>
            <h2 className="special-serif text-2xl sm:text-4xl font-bold drop-shadow-sm">
              {activeLoc.title}
            </h2>
          </div>

          {/* ── LOCATION 01: THE FIRST SIP VILLAGE ─────────────────── */}
          {activeLoc.id === 1 && (
            <div className="relative z-10 w-full max-w-2xl flex flex-col items-center gap-5">
              {/* Hand-painted Café Village Scene */}
              <div className="relative w-full rounded-3xl overflow-hidden border border-[#78350f]/35 shadow-2xl bg-[#f5e1c3]">
                <svg viewBox="0 0 640 240" className="w-full h-auto block">
                  {/* Warm morning sky + sun */}
                  <circle cx="520" cy="58" r="36" fill="#fef08a" opacity="0.85" />
                  {/* Café village buildings */}
                  <rect x="40" y="102" width="135" height="108" fill="#8b5a2b" rx="4" />
                  <polygon points="28,104 108,56 188,104" fill="#5c3317" />
                  <rect x="78" y="138" width="58" height="44" rx="6" fill="#fef3c7" stroke="#451a03" strokeWidth="3" />
                  <rect x="210" y="88" width="175" height="122" fill="#a06a3b" rx="4" />
                  <polygon points="196,90 298,42 400,90" fill="#6b3e1e" />
                  <rect x="242" y="128" width="110" height="46" rx="8" fill="#fde68a" stroke="#5c3317" strokeWidth="3" />
                  <text x="297" y="114" textAnchor="middle" fill="#fef3c7" fontSize="13" fontWeight="bold" fontFamily="serif">☕ Café Village</text>
                  <rect x="425" y="110" width="160" height="100" fill="#7c4a21" rx="4" />
                  <polygon points="412,112 505,66 598,112" fill="#4a2810" />
                  {/* Street lamp */}
                  <rect x="396" y="118" width="5" height="92" fill="#3b2314" />
                  <circle cx="398.5" cy="112" r="10" fill="#fef08a" opacity="0.9" />
                  {/* Cobble ground */}
                  <rect x="0" y="208" width="640" height="32" fill="#5c3317" />
                </svg>

                {/* Two Interactive Animated Jigarthanda Glasses */}
                <div className="flex items-center justify-center gap-8 sm:gap-14 py-5 bg-[#4a2810]/15">
                  {[0, 1].map((gIdx) => {
                    const tapped = glassesTapped.includes(gIdx) || activeLoc.completed;
                    return (
                      <button
                        key={gIdx}
                        type="button"
                        onClick={() => {
                          if (soundOn) soundRef.current?.tap();
                          setGlassesTapped((prev) => (prev.includes(gIdx) ? prev : [...prev, gIdx]));
                        }}
                        className={`relative flex flex-col items-center gap-1 transition-transform duration-300 touch-manipulation ${
                          activeLoc.completed ? 'th-cup-bob' : tapped ? 'scale-110' : 'hover:scale-105 animate-pulse'
                        }`}
                        style={{ ['--delay' as string]: `${gIdx * 0.4}s` }}
                      >
                        <div className="relative">
                          <span className="th-steam pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 text-xs text-white/80">✦</span>
                          <svg viewBox="0 0 60 88" className="w-16 h-24 drop-shadow-xl">
                            <path d="M12 18 L18 82 L42 82 L48 18 Z" fill="#fef3c7" stroke="#78350f" strokeWidth="2.5" />
                            <path d="M15 44 L18 80 L42 80 L45 44 Z" fill="#be123c" opacity="0.72" />
                            <path d="M14 28 L16 48 L44 48 L46 28 Z" fill="#e6be98" />
                            <circle cx="30" cy="18" r="11" fill="#fffbeb" stroke="#d97706" strokeWidth="1.5" />
                            <line x1="36" y1="6" x2="32" y2="30" stroke="#991b1b" strokeWidth="2.5" strokeLinecap="round" />
                          </svg>
                        </div>
                        <span className="text-[11px] font-bold text-[#3e2112] bg-[#fef3c7]/85 px-2.5 py-0.5 rounded-full">
                          {tapped ? (gIdx === 0 ? 'His Glass ✓' : 'Her Glass ✓') : 'Tap Glass'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {!activeLoc.completed && glassesTapped.length < 2 && (
                <p className="text-sm font-semibold bg-[#fef3c7]/80 border border-[#78350f]/25 rounded-full px-5 py-2 shadow">
                  Tap both Jigarthanda glasses ({glassesTapped.length}/2) to reveal the clue!
                </p>
              )}
            </div>
          )}

          {/* ── LOCATION 02: THE CAFÉ CARNIVAL STREET ─────────────── */}
          {activeLoc.id === 2 && (
            <div className="relative z-10 w-full max-w-3xl flex flex-col items-center gap-4">
              {/* Four Visually Distinct Storefronts */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
                {[
                  { name: 'Arasan', awning: 'bg-coral-400 bg-rose-400', body: 'bg-amber-50', icon: '🍛', tag: 'Paneer?' },
                  { name: 'Namma Chai', awning: 'bg-amber-400', body: 'bg-orange-50', icon: '🫖', tag: 'Hot Chai' },
                  { name: 'Darling Bakery', awning: 'bg-emerald-400', body: 'bg-teal-50', icon: '🥐', tag: 'Bakes' },
                  { name: 'Lassi House', awning: 'bg-yellow-300', body: 'bg-pink-50', icon: '🥤', tag: 'Shakes' },
                ].map((shop, idx) => (
                  <div
                    key={shop.name}
                    className="rounded-2xl overflow-hidden border-2 border-[#7c2d12]/25 shadow-lg flex flex-col"
                  >
                    <div className={`${shop.awning} py-2 text-center border-b-2 border-dashed border-white/60`}>
                      <span className="text-xs font-extrabold text-[#451a03] tracking-wide">{shop.name}</span>
                    </div>
                    <div className={`${shop.body} py-4 flex flex-col items-center gap-1`}>
                      <span
                        className="text-3xl th-cup-bob"
                        style={{ ['--dur' as string]: `${3.0 + idx * 0.4}s`, ['--delay' as string]: `${idx * 0.3}s` }}
                      >
                        {shop.icon}
                      </span>
                      <span className="text-[10px] font-bold text-[#7c2d12]/80">{shop.tag}</span>
                    </div>
                  </div>
                ))}
              </div>
              {activeLoc.completed && (
                <div className="flex items-center justify-center gap-5 text-3xl py-1">
                  {['☕', '🫖', '🥤', '🧋', '🍹'].map((c, i) => (
                    <span key={i} className="th-cup-bob" style={{ ['--delay' as string]: `${i * 0.25}s` }}>{c}</span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── LOCATION 03: THE ENDLESS PATHWAYS ─────────────────── */}
          {activeLoc.id === 3 && (
            <div className="relative z-10 w-full max-w-3xl rounded-3xl overflow-hidden border-2 border-emerald-900/30 shadow-2xl bg-gradient-to-b from-sky-300 via-sky-200 to-emerald-600">
              <div className="relative h-56 sm:h-64 w-full overflow-hidden">
                {/* Sun */}
                <div className="absolute top-5 right-8 w-14 h-14 rounded-full bg-amber-200 shadow-[0_0_40px_rgba(253,224,71,0.9)]" />
                {/* Campus Main Gate Landmark */}
                <div className="absolute bottom-[68px] left-1/2 -translate-x-1/2 flex flex-col items-center">
                  <div className="px-4 py-1 rounded-t-xl bg-amber-100 border-2 border-emerald-900/50 text-[10px] font-extrabold text-emerald-950 tracking-wider uppercase">
                    Main Gate
                  </div>
                  <div className="flex gap-14">
                    <div className="w-4 h-14 bg-amber-100 border border-emerald-900/40" />
                    <div className="w-4 h-14 bg-amber-100 border border-emerald-900/40" />
                  </div>
                </div>
                {/* Trees */}
                <span className="absolute bottom-[74px] left-6 text-4xl sm:text-5xl">🌳</span>
                <span className="absolute bottom-[74px] right-8 text-4xl sm:text-5xl">🌳</span>
                <span className="absolute bottom-[72px] left-24 text-2xl">🪑</span>

                {/* Railway track & Animated Train */}
                <div className="absolute bottom-[42px] inset-x-0 h-2 bg-stone-700/80 border-y border-stone-900/60" />
                <div className="th-train-move absolute bottom-[44px] left-0 flex items-end gap-1 whitespace-nowrap">
                  <span className="text-3xl sm:text-4xl">🚂</span>
                  <span className="text-2xl sm:text-3xl">🚃</span>
                  <span className="text-2xl sm:text-3xl">🚃</span>
                  {activeLoc.completed && (
                    <span className="ml-2 px-2.5 py-0.5 rounded-full bg-white text-emerald-900 text-[10px] font-bold shadow">
                      Enga poguthu? 😂
                    </span>
                  )}
                </div>

                {/* Walking path + cute silhouettes after unlock */}
                <div className="absolute bottom-0 inset-x-0 h-11 bg-[#d6c29f] border-t-2 border-emerald-900/30 flex items-center justify-center gap-3">
                  {activeLoc.completed && (
                    <div className="flex items-center gap-1 th-walk-bob text-xl">
                      <span>🧑‍🤝‍🧑</span>
                      <span className="text-[11px] font-bold text-emerald-950 bg-white/85 px-2.5 py-0.5 rounded-full">
                        Walking together ❤️
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── LOCATION 04: THE CLOUD OF LITTLE THINGS ───────────── */}
          {activeLoc.id === 4 && (
            <div className="relative z-10 w-full max-w-3xl space-y-4">
              <div className="relative h-[340px] sm:h-[360px] rounded-3xl border border-white/55 bg-white/25 backdrop-blur-sm shadow-2xl overflow-hidden">
                {/* Floating pastel memory objects */}
                {CLOUD_ITEMS.map((item, idx) => {
                  const found = state.discovered_cloud_items.includes(item.key) || activeLoc.completed;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleDiscoverCloudItem(item.key)}
                      style={{ left: item.x, top: item.y, ['--dur' as string]: `${5 + (idx % 3)}s`, ['--delay' as string]: `${idx * 0.4}s` }}
                      className={`th-cloud-drift absolute px-3 py-2 rounded-2xl border flex items-center gap-1.5 text-xs font-bold shadow-lg transition-all touch-manipulation ${
                        found
                          ? 'bg-white/95 border-pink-400 text-purple-900 scale-105 shadow-[0_0_20px_rgba(244,114,182,0.55)]'
                          : 'bg-white/60 border-white text-purple-800 hover:bg-white/90 animate-pulse'
                      }`}
                    >
                      <span className="text-lg">{item.emoji}</span>
                      <span className="hidden sm:inline">{item.label}</span>
                      {found && <span className="text-pink-500">✓</span>}
                    </button>
                  );
                })}

                {/* Unlocked Bubu & Dudu + Nickname Tags */}
                {activeLoc.completed && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-wrap items-center justify-center gap-2 px-3">
                    <span className="px-3 py-1 rounded-full bg-rose-500 text-white text-xs font-bold shadow">Angry Bird 🐦❤️</span>
                    <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold shadow">Spotify Premium 🎧</span>
                    <span className="px-3 py-1 rounded-full bg-purple-700 text-white text-xs font-bold shadow">Bubu &amp; Dudu 🧸</span>
                  </div>
                )}
              </div>
              {!activeLoc.completed && (
                <div className="text-center space-y-2">
                  <p className="text-xs sm:text-sm font-bold text-purple-950">
                    Tap the floating clouds to discover little memories ({state.discovered_cloud_items.length}/8)
                  </p>
                  {state.discovered_cloud_items.length >= 4 && (
                    <button
                      type="button"
                      onClick={() => handleDiscoverCloudItem('nicknames')}
                      className="text-xs underline font-semibold text-purple-900"
                    >
                      Keep tapping remaining clouds to unlock the full memory ✨
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── LOCATION 05: THE ONE DAY BOULEVARD ────────────────── */}
          {activeLoc.id === 5 && (
            <div className="relative z-10 w-full max-w-3xl rounded-3xl overflow-hidden border border-amber-300/35 shadow-2xl">
              <div className="relative h-56 sm:h-64 bg-gradient-to-b from-[#3b0a24] via-[#c2410c] to-[#f59e0b] overflow-hidden">
                {/* Golden Sunset Orb */}
                <div className="absolute bottom-14 left-1/2 -translate-x-1/2 w-28 h-28 rounded-full bg-gradient-to-t from-amber-200 to-yellow-100 shadow-[0_0_80px_rgba(253,186,116,0.9)]" />
                {/* Layered mountains */}
                <svg viewBox="0 0 640 160" className="absolute bottom-8 inset-x-0 w-full h-36" preserveAspectRatio="none">
                  <path d="M0 160 L120 68 L260 132 L390 54 L520 120 L640 76 L640 160 Z" fill="#4c0519" opacity="0.65" />
                  <path d="M0 160 L180 96 L320 142 L480 86 L640 130 L640 160 Z" fill="#2a0a18" opacity="0.85" />
                </svg>
                {/* Darling Bakery Meeting Sign */}
                <div className="absolute bottom-12 left-5 sm:left-10 px-3 py-1.5 rounded-lg bg-[#2a0a18]/90 border border-amber-300/60 text-amber-100 text-[10px] sm:text-xs font-bold shadow-lg">
                  🥐 Darling Bakery Opp.
                </div>
                {/* Winding Road & Animated Motorcycle */}
                <div className="absolute bottom-0 inset-x-0 h-12 bg-[#1c070f] border-t-2 border-amber-400/50 flex items-center justify-center">
                  <div className="w-full h-0.5 border-t-2 border-dashed border-amber-300/55" />
                </div>
                <div className={`absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1 ${activeLoc.completed ? 'th-bike-glide' : ''}`}>
                  <span className="text-4xl sm:text-5xl drop-shadow-[0_0_16px_rgba(253,186,116,0.85)]">🏍️</span>
                </div>
              </div>
            </div>
          )}

          {/* ── CLUE PANEL (MCQ for Locs 1, 2, 3, 5) ─────────────── */}
          {!activeLoc.completed && activeLoc.type === 'mcq' && (activeLoc.id !== 1 || glassesTapped.length >= 2) && (
            <div className="relative z-10 w-full max-w-xl rounded-3xl bg-white/95 text-stone-900 border border-amber-300/60 p-5 sm:p-7 shadow-2xl space-y-4">
              <p className="text-[11px] uppercase tracking-[0.2em] font-bold text-rose-600 text-center">
                Unlock Memory 0{activeLoc.id}
              </p>
              <p className="special-serif text-base sm:text-xl font-bold text-center leading-snug">
                {activeLoc.clue}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeLoc.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={mcqBusy}
                    onClick={() => handleSubmitMcq(activeLoc.id, opt)}
                    className="min-h-[48px] px-4 py-2.5 rounded-2xl border-2 border-rose-200 bg-rose-50/70 hover:bg-rose-100 hover:border-rose-400 text-stone-900 font-bold text-sm transition-all active:scale-[0.98] disabled:opacity-50 touch-manipulation"
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {mcqFeedback && (
                <p className={`text-xs sm:text-sm font-semibold text-center rounded-xl px-3.5 py-2 ${mcqFeedback.ok ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                  {mcqFeedback.text}
                </p>
              )}
            </div>
          )}

          {/* ── EXACT VERBATIM MEMORY LETTER (AFTER UNLOCK) ───────── */}
          {activeLoc.completed && activeLoc.memory && (
            <div className="th-memory-letter hp-stage-enter relative z-10 w-full max-w-2xl rounded-3xl p-5 sm:p-8 text-[#3e2112] space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-amber-700/20 pb-3">
                <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-rose-700">
                  {activeLoc.souvenir_emoji} {activeLoc.souvenir} Collected
                </span>
                <span className="text-xs font-bold text-amber-800">Memory 0{activeLoc.id}</span>
              </div>

              {activeLoc.id === 2 ? (
                <div className="space-y-4 special-serif text-sm sm:text-base leading-relaxed">
                  <p>{activeLoc.memory.split('\n\n')[0]}</p>
                  {carnivalStage >= 2 && (
                    <p className="hp-stage-enter pt-3 border-t border-rose-300/40 text-rose-950 font-medium">
                      {activeLoc.memory.split('\n\n')[1]}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3.5 special-serif text-sm sm:text-base leading-relaxed whitespace-pre-line">
                  {activeLoc.memory}
                </div>
              )}

              <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setView('map')}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-amber-900/10 hover:bg-amber-900/20 text-amber-950 text-xs sm:text-sm font-bold touch-manipulation"
                >
                  ← Back to Map
                </button>
                {activeLoc.id < 5 ? (
                  <button
                    type="button"
                    onClick={() => openLocation(activeLoc.id + 1)}
                    className="hp-btn-magic min-h-[44px] px-6 py-2 rounded-full text-white text-xs sm:text-sm font-bold touch-manipulation"
                  >
                    Next Destination →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setView('chest')}
                    className="hp-btn-magic min-h-[44px] px-6 py-2 rounded-full text-white text-xs sm:text-sm font-bold touch-manipulation"
                  >
                    Open Final Treasure Chest 💞
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          8. FINAL DESTINATION – THE HEART EXPLOSION ZONE 💞
         ================================================================ */}
      {view === 'chest' && (
        <div className="th-explosion-bg relative flex-1 min-h-[82dvh] px-4 py-10 flex flex-col items-center justify-center text-center gap-6 overflow-hidden">
          <div className="space-y-2 max-w-xl z-10">
            <p className="text-[11px] uppercase tracking-[0.26em] text-amber-200/85 font-semibold">
              Final Destination • The Heart Explosion Zone
            </p>
            <h2 className="special-serif text-3xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-200 to-rose-200">
              {showThreeHearts ? 'Three Special Hearts Await 💞' : 'Your Golden Treasure Awaits ✨'}
            </h2>
          </div>

          {/* Golden Treasure Chest + 68+ Heart Explosion */}
          {!showThreeHearts && (
            <div className="relative flex flex-col items-center justify-center py-6">
              {chestBurst && (
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-30">
                  {CHEST_BURST_HEARTS.map((h) => (
                    <span
                      key={h.id}
                      className="th-heart-shower absolute select-none"
                      style={{
                        fontSize: h.size,
                        ['--tx' as string]: `${h.tx}px`,
                        ['--ty' as string]: `${h.ty}px`,
                        ['--tr' as string]: `${h.tr}deg`,
                        ['--dur' as string]: h.dur,
                        ['--delay' as string]: h.delay,
                      }}
                    >
                      {h.char}
                    </span>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleOpenChest}
                className="group relative w-44 h-36 sm:w-56 sm:h-44 flex flex-col items-center justify-end cursor-pointer transition-transform hover:scale-105 active:scale-95 touch-manipulation"
                style={{ perspective: '900px' }}
                aria-label="Open the golden treasure chest"
              >
                {/* Blinding pink-gold glow */}
                <div
                  className="pointer-events-none absolute inset-[-28%] rounded-full"
                  style={{
                    background: chestOpening
                      ? 'radial-gradient(circle, rgba(253,230,138,0.85), rgba(244,114,182,0.55) 45%, transparent 72%)'
                      : 'radial-gradient(circle, rgba(251,191,36,0.35), transparent 68%)',
                  }}
                />
                {/* Chest Lid */}
                <div
                  className={`relative z-20 w-full h-16 rounded-t-[2rem] border-4 border-amber-300 bg-gradient-to-b from-amber-500 via-amber-700 to-amber-900 shadow-lg flex items-center justify-center ${
                    chestOpening ? 'th-chest-lid-open' : ''
                  }`}
                >
                  <div className="w-8 h-8 rounded-full bg-amber-200 border-2 border-amber-800 shadow flex items-center justify-center text-sm">
                    ❤️
                  </div>
                </div>
                {/* Chest Base */}
                <div className="relative z-10 w-full h-24 rounded-b-2xl border-4 border-t-0 border-amber-400 bg-gradient-to-b from-amber-800 via-[#5c2c0e] to-[#2e1405] shadow-[0_24px_60px_rgba(0,0,0,0.75)] flex items-center justify-center">
                  <div className="w-10 h-12 rounded-b-lg bg-amber-300 border-2 border-amber-900 flex items-center justify-center text-lg">
                    🔒
                  </div>
                </div>
              </button>

              <p className="mt-5 text-sm sm:text-base text-pink-100/90 font-medium">
                Tap the golden treasure chest to unlock! ✨
              </p>
            </div>
          )}

          {/* Three Large Individually Tappable Special Hearts */}
          {showThreeHearts && (
            <div className="hp-stage-enter w-full max-w-3xl space-y-6 z-10">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6">
                {[
                  {
                    id: 'h1' as const,
                    emoji: '❤️',
                    title: 'Special Heart 01',
                    subtitle: state.hearts.h1.saved_at ? 'Replied ✓' : 'One Sweet Question',
                    cls: 'from-rose-500/45 to-pink-600/45 border-rose-200/70',
                  },
                  {
                    id: 'h2' as const,
                    emoji: '💞',
                    title: 'Special Heart 02',
                    subtitle: state.hearts.h2.saved_at ? 'Replied ✓' : 'Tap to Open',
                    cls: 'from-amber-400/40 to-rose-500/45 border-amber-200/70',
                  },
                  {
                    id: 'h3' as const,
                    emoji: '💝',
                    title: 'Special Heart 03',
                    subtitle: state.hearts.h3.words ? 'Words Saved ✓' : 'Your Own Words',
                    cls: 'from-fuchsia-500/45 to-purple-600/45 border-pink-200/70',
                  },
                ].map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      if (soundOn) soundRef.current?.heartSpark();
                      setActiveHeart(h.id);
                      setHeartNotice(null);
                      setH1AwaitingConfirm(false);
                      setH3Editing(!state.hearts.h3.words);
                      setView('heart');
                    }}
                    className={`rounded-3xl border-2 bg-gradient-to-br ${h.cls} p-6 flex flex-col items-center gap-3 shadow-[0_0_38px_rgba(244,114,182,0.35)] hover:scale-105 active:scale-95 transition-transform touch-manipulation`}
                  >
                    <span className="text-5xl hp-heartbeat">{h.emoji}</span>
                    <span className="special-serif text-lg font-bold text-white">{h.title}</span>
                    <span className="text-xs text-pink-100/85 font-semibold">{h.subtitle}</span>
                  </button>
                ))}
              </div>

              {allHeartsDone && (
                <button
                  type="button"
                  onClick={() => setView('gallery')}
                  className="hp-btn-magic min-h-[50px] px-8 py-3 rounded-full text-white font-bold text-sm sm:text-base touch-manipulation"
                >
                  View Our Final Heart Collection 💝
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          9, 10, 11. SPECIAL HEARTS 01, 02 & 03
         ================================================================ */}
      {view === 'heart' && (
        <div className="th-explosion-bg relative flex-1 min-h-[82dvh] px-4 py-8 flex flex-col items-center justify-center text-center gap-5 overflow-hidden">
          <button
            type="button"
            onClick={() => setView('chest')}
            className="min-h-[38px] px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/30 text-pink-100 text-xs font-semibold touch-manipulation"
          >
            ← Back to 3 Special Hearts
          </button>

          {/* ── SPECIAL HEART 01: ENNODAIYA ANGRY BIRD ❤️ ──────── */}
          {activeHeart === 'h1' && (
            <div className="relative max-w-xl w-full rounded-3xl border-2 border-rose-200/60 bg-gradient-to-br from-rose-950/90 via-pink-950/85 to-[#2b0618] p-6 sm:p-8 shadow-[0_0_65px_rgba(244,63,94,0.48)] space-y-5">
              {h1Burst && (
                <div className="pointer-events-none absolute left-1/2 top-1/3 z-30">
                  {CHEST_BURST_HEARTS.slice(0, 34).map((h) => (
                    <span
                      key={h.id}
                      className="th-heart-shower absolute"
                      style={{
                        fontSize: h.size,
                        ['--tx' as string]: `${h.tx}px`,
                        ['--ty' as string]: `${h.ty}px`,
                        ['--tr' as string]: `${h.tr}deg`,
                        ['--dur' as string]: h.dur,
                        ['--delay' as string]: h.delay,
                      }}
                    >
                      {h.char}
                    </span>
                  ))}
                </div>
              )}

              <div className="mx-auto w-24 h-24 rounded-full bg-rose-500/30 border-2 border-rose-200/70 flex items-center justify-center text-5xl hp-heartbeat shadow-[0_0_32px_rgba(244,63,94,0.65)]">
                ❤️
              </div>
              <p className="special-serif text-xl sm:text-2xl font-bold text-rose-50 leading-snug">
                &ldquo;ipoo sollam la enodiya angry bird nu&rdquo;
              </p>

              <form onSubmit={handleSaveHeart1} className="space-y-3">
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={h1Input}
                  onChange={(e) => {
                    const v = e.target.value;
                    setH1Input(v);
                    saveHeartDraft('h1', v);
                  }}
                  placeholder="Type your reply here..."
                  className="w-full rounded-2xl bg-black/45 border border-rose-200/40 px-4 py-3 text-sm text-rose-50 placeholder-pink-200/45 focus:outline-none focus:border-pink-200 resize-none"
                />
                <button
                  type="submit"
                  disabled={heartBusy}
                  className="hp-btn-magic w-full min-h-[48px] rounded-full text-white font-bold text-sm disabled:opacity-50 touch-manipulation"
                >
                  {heartBusy ? 'Saving...' : 'Send My Reply ❤️'}
                </button>
              </form>

              {h1AwaitingConfirm && (
                <div className="rounded-2xl bg-white/10 border border-pink-200/40 p-4 space-y-3">
                  <p className="text-xs sm:text-sm text-amber-100 font-medium">
                    Was your reply a happy &ldquo;yes&rdquo; to reveal the special surprise? ❤️
                  </p>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleConfirmHeart1Positive(true)}
                      className="min-h-[40px] px-5 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs sm:text-sm font-bold touch-manipulation"
                    >
                      Yes, open the surprise ❤️
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmHeart1Positive(false)}
                      className="min-h-[40px] px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-pink-100 text-xs sm:text-sm font-semibold touch-manipulation"
                    >
                      Keep just my reply
                    </button>
                  </div>
                </div>
              )}

              {state.hearts.h1.confirmed_positive && (
                <div className="hp-stage-enter rounded-2xl bg-rose-500/25 border border-amber-200/50 py-4 px-5 shadow-[0_0_32px_rgba(244,63,94,0.5)]">
                  <p className="special-script text-3xl sm:text-5xl text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-100 to-rose-200 font-bold hp-heartbeat">
                    Ennodaiya Angry Bird ❤️
                  </p>
                </div>
              )}

              {state.hearts.h1.reply && (
                <p className="text-xs text-pink-100/85 bg-black/35 rounded-xl px-4 py-2">
                  Saved reply: &ldquo;{state.hearts.h1.reply}&rdquo;
                </p>
              )}
              {heartNotice && <p className="text-xs text-amber-200 font-medium">{heartNotice}</p>}
            </div>
          )}

          {/* ── SPECIAL HEART 02: EN LIFE AH HAPPY AH CHANGE PANNAVA NEENU ── */}
          {activeHeart === 'h2' && (
            <div className="relative max-w-xl w-full rounded-3xl border-2 border-amber-200/65 bg-gradient-to-br from-[#3b150e] via-[#4f1927] to-[#230916] p-6 sm:p-8 shadow-[0_0_65px_rgba(251,191,36,0.38)] space-y-5">
              {h2Burst && (
                <div className="pointer-events-none absolute left-1/2 top-1/3 z-30">
                  {CHEST_BURST_HEARTS.slice(0, 28).map((h) => (
                    <span
                      key={h.id}
                      className="th-heart-shower absolute"
                      style={{
                        fontSize: h.size,
                        ['--tx' as string]: `${h.tx}px`,
                        ['--ty' as string]: `${h.ty}px`,
                        ['--tr' as string]: `${h.tr}deg`,
                        ['--dur' as string]: h.dur,
                        ['--delay' as string]: h.delay,
                      }}
                    >
                      {h.char}
                    </span>
                  ))}
                </div>
              )}

              <div className="mx-auto w-24 h-24 rounded-full bg-amber-400/25 border-2 border-amber-200/75 flex items-center justify-center text-5xl hp-heartbeat shadow-[0_0_32px_rgba(251,191,36,0.55)]">
                💞
              </div>
              <p className="special-serif text-xl sm:text-2xl font-bold text-amber-50 leading-snug">
                en life ah happy ah change pannava neenu
              </p>

              <form onSubmit={handleSaveHeart2} className="space-y-3">
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={h2Input}
                  onChange={(e) => {
                    const v = e.target.value;
                    setH2Input(v);
                    saveHeartDraft('h2', v);
                  }}
                  placeholder="Un answer inga sollu... ❤️"
                  className="w-full rounded-2xl bg-black/45 border border-amber-200/40 px-4 py-3 text-sm text-amber-50 placeholder-amber-100/45 focus:outline-none focus:border-amber-200 resize-none"
                />
                <button
                  type="submit"
                  disabled={heartBusy}
                  className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-amber-500 via-rose-500 to-pink-500 text-white font-bold text-sm shadow-lg hover:scale-[1.02] transition-transform disabled:opacity-50 touch-manipulation"
                >
                  {heartBusy ? 'Saving...' : 'Save My Answer 💞'}
                </button>
              </form>

              {state.hearts.h2.reply && (
                <div className="rounded-2xl bg-amber-400/15 border border-amber-200/40 p-4">
                  <p className="special-script text-xl sm:text-2xl text-amber-100">&ldquo;{state.hearts.h2.reply}&rdquo;</p>
                </div>
              )}
              {heartNotice && <p className="text-xs text-amber-200 font-medium">{heartNotice}</p>}
            </div>
          )}

          {/* ── SPECIAL HEART 03: HER OWN WORDS (BUBU & DUDU HOLDING HEART) ─ */}
          {activeHeart === 'h3' && (
            <div className="relative max-w-2xl w-full rounded-3xl border-2 border-pink-200/60 bg-gradient-to-br from-[#290935] via-[#3c0b30] to-[#190420] p-5 sm:p-8 shadow-[0_0_70px_rgba(236,72,153,0.42)] space-y-5">
              {!state.hearts.h3.words || h3Editing ? (
                <>
                  <span className="text-5xl inline-block hp-heartbeat">💝</span>
                  <p className="special-serif text-lg sm:text-2xl font-bold text-rose-50 leading-snug max-w-lg mx-auto">
                    Ippo ennoda turn illa... un turn. Enakku edhavadhu sollanum nu thonuchuna, inga sollu. ❤️
                  </p>
                  <form onSubmit={handleSaveHeart3} className="space-y-3">
                    <textarea
                      rows={5}
                      maxLength={1500}
                      value={h3Input}
                      onChange={(e) => {
                        const v = e.target.value;
                        setH3Input(v);
                        saveHeartDraft('h3', v);
                      }}
                      placeholder="Un manasula irukkuradha inga ezhuthu... ❤️"
                      className="w-full rounded-2xl bg-black/45 border border-pink-200/45 px-4 py-3 text-sm sm:text-base text-rose-50 placeholder-pink-200/45 focus:outline-none focus:border-pink-200 resize-none"
                    />
                    <button
                      type="submit"
                      disabled={heartBusy}
                      className="hp-btn-magic w-full min-h-[50px] rounded-full text-white font-bold text-sm sm:text-base disabled:opacity-50 touch-manipulation"
                    >
                      {heartBusy ? 'Keeping your words...' : 'Keep My Words 💝'}
                    </button>
                  </form>
                </>
              ) : (
                <div className="space-y-4">
                  {/* Bubu & Dudu holding ONE large glowing pink heart with HER EXACT WORDS INSIDE */}
                  <BubuDuduHeartHolder words={state.hearts.h3.words} animateTyping />
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setH3Input(state.hearts.h3.words);
                        setH3Editing(true);
                      }}
                      className="min-h-[40px] px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/35 text-pink-100 text-xs font-semibold touch-manipulation"
                    >
                      ✏️ Edit My Words
                    </button>
                    {allHeartsDone && (
                      <button
                        type="button"
                        onClick={() => setView('gallery')}
                        className="hp-btn-magic min-h-[40px] px-6 py-2 rounded-full text-white text-xs font-bold touch-manipulation"
                      >
                        View Heart Collection →
                      </button>
                    )}
                  </div>
                </div>
              )}
              {heartNotice && <p className="text-xs text-amber-200 font-medium">{heartNotice}</p>}
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          12. FINAL HEART COLLECTION GALLERY
         ================================================================ */}
      {view === 'gallery' && (
        <div className="th-explosion-bg relative flex-1 min-h-[82dvh] px-4 sm:px-6 py-8 sm:py-10 flex flex-col items-center gap-7">
          <div className="text-center space-y-2 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.26em] text-amber-200/85 font-semibold">
              Our Forever Keepsake Gallery
            </p>
            <h2 className="special-serif text-3xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-200 to-rose-200">
              Three Hearts, Forever Ours 💝
            </h2>
          </div>

          <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Heart 01 */}
            <div className="rounded-3xl border-2 border-rose-200/55 bg-gradient-to-br from-rose-900/65 to-pink-950/75 p-6 text-center space-y-3 shadow-[0_0_40px_rgba(244,63,94,0.3)] flex flex-col justify-center">
              <span className="text-5xl hp-heartbeat">❤️</span>
              <h3 className="special-script text-3xl sm:text-4xl text-rose-50 font-bold">
                Ennodaiya Ashu ❤️
              </h3>
              {state.hearts.h1.reply && (
                <p className="text-sm text-pink-100/90 italic">&ldquo;{state.hearts.h1.reply}&rdquo;</p>
              )}
            </div>

            {/* Heart 02 */}
            <div className="rounded-3xl border-2 border-amber-200/55 bg-gradient-to-br from-[#4f1927]/80 to-[#2f0f15]/85 p-6 text-center space-y-3 shadow-[0_0_40px_rgba(251,191,36,0.28)] flex flex-col justify-center">
              <span className="text-5xl hp-heartbeat">💞</span>
              <h3 className="special-serif text-xl sm:text-2xl text-amber-50 font-bold">
                en life ah happy ah change pannava neenu
              </h3>
              {state.hearts.h2.reply && (
                <p className="text-sm text-amber-100/95 italic">&ldquo;{state.hearts.h2.reply}&rdquo;</p>
              )}
            </div>
          </div>

          {/* Heart 03 — Bubu & Dudu Holding One Heart with Her Exact Words */}
          <div className="max-w-2xl w-full rounded-3xl border-2 border-pink-200/55 bg-gradient-to-br from-[#290935]/85 to-[#190420]/90 p-5 sm:p-8 text-center space-y-3 shadow-[0_0_55px_rgba(236,72,153,0.35)]">
            <p className="text-[11px] uppercase tracking-[0.22em] text-pink-200/80 font-semibold">
              Heart 03 • Her Own Words
            </p>
            <BubuDuduHeartHolder words={state.hearts.h3.words || 'Write your words inside Heart 03 💝'} compact />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setView('chest')}
              className="min-h-[42px] px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/35 text-pink-100 text-xs sm:text-sm font-semibold touch-manipulation"
            >
              Edit Special Hearts
            </button>
            <button
              type="button"
              onClick={() => setView('map')}
              className="min-h-[42px] px-5 py-2 rounded-full bg-amber-500/25 hover:bg-amber-500/35 border border-amber-300/45 text-amber-100 text-xs sm:text-sm font-semibold touch-manipulation"
            >
              🗺️ Revisit All 5 Memories
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
