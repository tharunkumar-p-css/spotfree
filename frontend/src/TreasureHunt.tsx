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
  { id: 1, x: 215, y: 175, color: '#d97706', glow: 'rgba(251,191,36,0.72)', emoji: '🥤', short: 'First Sip Village' },
  { id: 2, x: 660, y: 165, color: '#fb7185', glow: 'rgba(251,113,133,0.72)', emoji: '☕', short: 'Café Carnival' },
  { id: 3, x: 235, y: 365, color: '#22c55e', glow: 'rgba(74,222,128,0.68)', emoji: '🚂', short: 'Endless Pathways' },
  { id: 4, x: 730, y: 345, color: '#c084fc', glow: 'rgba(192,132,252,0.72)', emoji: '☁️', short: 'Cloud of Little Things' },
  { id: 5, x: 465, y: 505, color: '#f97316', glow: 'rgba(249,115,22,0.75)', emoji: '🏍️', short: 'One Day Boulevard' },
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

// Realistic 3D Bubu & Dudu couple holding ONE glowing translucent crystal-rose heart with her exact words INSIDE
function BubuDuduHeartHolder({
  words,
  animateTyping = false,
  compact = false,
  apiBaseUrl,
}: {
  words: string;
  animateTyping?: boolean;
  compact?: boolean;
  apiBaseUrl?: string;
}) {
  const [visibleCount, setVisibleCount] = useState<number>(animateTyping ? 0 : words.length);
  const [expanded, setExpanded] = useState<boolean>(false);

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
  const fontClass = compact
    ? len > 180
      ? 'text-[9px] sm:text-[10px] leading-tight'
      : len > 90
      ? 'text-[10px] sm:text-[11px] leading-tight'
      : len > 40
      ? 'text-[11px] sm:text-xs leading-snug'
      : 'text-xs sm:text-sm leading-snug'
    : len > 260
    ? 'text-[10px] sm:text-xs leading-tight'
    : len > 150
    ? 'text-[11px] sm:text-[13px] leading-snug'
    : len > 70
    ? 'text-xs sm:text-sm md:text-[15px] leading-snug'
    : len > 32
    ? 'text-sm sm:text-base md:text-lg leading-snug'
    : 'text-base sm:text-xl md:text-2xl leading-snug';

  const mediaUrl = `${(apiBaseUrl || '').replace(/\/+$/, '')}/special/treasure/media/bubu_dudu_heart.jpg`;

  return (
    <div className={`relative w-full mx-auto flex flex-col items-center gap-2.5 ${compact ? 'max-w-[420px]' : 'max-w-[600px]'}`}>
      {/* Ambient soft rose glow around the portrait */}
      <div
        className="hp-aura-breath pointer-events-none absolute -inset-4 rounded-[36px] -z-0"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(244,114,182,0.38) 0%, rgba(190,24,93,0.12) 56%, transparent 76%)',
        }}
      />

      {/* Realistic 3D Bubu & Dudu Portrait with Her Words INSIDE the Crystal-Rose Heart */}
      <div className="relative z-10 w-full aspect-[4/3] rounded-[26px] overflow-hidden border border-pink-200/45 shadow-[0_24px_65px_rgba(0,0,0,0.68),0_0_40px_rgba(244,114,182,0.28)] bg-[#230b1f]">
        <img
          src={mediaUrl}
          alt="Dudu and Bubu holding one glowing pink heart together"
          className="w-full h-full object-cover select-none pointer-events-none"
        />

        {/* Soft edge sparkle accents (kept strictly outside the heart center!) */}
        {[
          { left: '8%', top: '14%', delay: '0s', dur: '3.2s' },
          { left: '90%', top: '16%', delay: '0.8s', dur: '3.6s' },
          { left: '6%', top: '82%', delay: '1.2s', dur: '3.1s' },
          { left: '92%', top: '80%', delay: '0.5s', dur: '3.9s' },
        ].map((p, i) => (
          <span
            key={i}
            className="pointer-events-none absolute text-sm sm:text-lg th-cup-bob drop-shadow-[0_0_10px_rgba(253,164,175,0.9)]"
            style={{ left: p.left, top: p.top, ['--dur' as string]: p.dur, ['--delay' as string]: p.delay }}
          >
            💝
          </span>
        ))}

        {/* Dynamic Words Cleanly Positioned INSIDE the Glowing Pink Heart held by Dudu & Bubu */}
        <div
          className="absolute left-1/2 -translate-x-1/2 flex items-center justify-center overflow-y-auto th-heart-scrollbar px-1.5 py-1"
          style={{
            top: '45.5%',
            width: '30.5%',
            height: '31%',
          }}
        >
          <p
            className={`special-script text-white text-center whitespace-pre-wrap break-words font-semibold tracking-[0.01em] ${fontClass}`}
            style={{
              textShadow:
                '0 1px 4px rgba(136,19,55,0.85), 0 0 12px rgba(190,18,60,0.65), 0 0 22px rgba(255,228,230,0.35)',
            }}
          >
            {shownText}
          </p>
        </div>

        {/* Gentle subtle vignette framing */}
        <div className="pointer-events-none absolute inset-0 rounded-[26px] ring-1 ring-inset ring-white/20" />
      </div>

      {/* For very long messages on small phones, offer a soft tap-to-read-bigger toggle */}
      {len > 110 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="relative z-10 min-h-[32px] px-3.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/35 text-pink-100 text-[11px] font-medium touch-manipulation"
        >
          {expanded ? 'Hide enlarged view' : '🔍 Read heart message larger'}
        </button>
      )}
      {expanded && (
        <div className="relative z-10 w-full rounded-2xl bg-[#2a0c26]/92 border border-pink-200/40 px-5 py-4 text-center shadow-2xl hp-stage-enter">
          <p className="special-script text-lg sm:text-xl text-rose-50 whitespace-pre-wrap break-words leading-relaxed">
            {words}
          </p>
        </div>
      )}
    </div>
  );
}

export default function TreasureHunt({ apiBaseUrl, onBackToSpecial }: TreasureHuntProps) {
  // Short-name entry gate (verified server-side; keeps Little New World private & personal)
  const [gateChecked, setGateChecked] = useState<boolean>(false);
  const [gateUnlocked, setGateUnlocked] = useState<boolean>(false);
  const [gateInput, setGateInput] = useState<string>('');
  const [gateBusy, setGateBusy] = useState<boolean>(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateShake, setGateShake] = useState<boolean>(false);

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

  // Map-under-heart MCQ modal state
  const [mapMcqLocId, setMapMcqLocId] = useState<number | null>(null);
  const [mapMcqBurst, setMapMcqBurst] = useState<boolean>(false);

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

  const checkGate = useCallback(async () => {
    try {
      const savedTok = typeof window !== 'undefined' ? window.localStorage.getItem('spotfree_lnw_token') : null;
      const res = await fetch(`${apiBaseUrl}/special/treasure/gate`, {
        headers: savedTok ? { 'X-LNW-Token': savedTok } : {},
      });
      if (res.ok) {
        const d = await res.json();
        setGateUnlocked(Boolean(d.unlocked));
      } else {
        setGateUnlocked(false);
      }
    } catch {
      setGateUnlocked(false);
    } finally {
      setGateChecked(true);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    checkGate();
  }, [checkGate]);

  useEffect(() => {
    if (gateUnlocked) {
      loadState();
    } else {
      setLoading(false);
    }
  }, [gateUnlocked, loadState]);

  const handleUnlockGate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = gateInput.trim();
    if (!trimmed) {
      setGateError('Please enter your short name first! 💭');
      setGateShake(true);
      window.setTimeout(() => setGateShake(false), 480);
      return;
    }
    setGateBusy(true);
    setGateError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/special/treasure/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (res.ok && data.unlocked) {
        if (data.token && typeof window !== 'undefined') {
          window.localStorage.setItem('spotfree_lnw_token', data.token);
        }
        if (soundOn) soundRef.current?.bookOpen();
        setGateInput('');
        setGateUnlocked(true);
      } else {
        if (soundOn) soundRef.current?.wrong();
        setGateError(data.message || "Hmm, that's not it... try your short name! 💭");
        setGateShake(true);
        window.setTimeout(() => setGateShake(false), 480);
      }
    } catch {
      setGateError('Could not verify right now. Please try again.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleLockGate = async () => {
    try {
      await fetch(`${apiBaseUrl}/special/treasure/lock`, { method: 'POST' });
    } catch {}
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('spotfree_lnw_token');
    }
    setGateUnlocked(false);
    setGateError(null);
    setGateInput('');
  };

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
        if (mapMcqLocId === locId) {
          setMapMcqBurst(true);
          window.setTimeout(() => setMapMcqBurst(false), 1800);
        }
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

  const mediaBase = `${apiBaseUrl.replace(/\/+$/, '')}/special/treasure/media`;

  const allHeartsDone = Boolean(
    state?.hearts.h1.saved_at && state?.hearts.h2.saved_at && state?.hearts.h3.words
  );

  // Short-Name Gate Screen (shown before Little New World opens)
  if (!gateChecked) {
    return (
      <div className="th-intro-bg min-h-[82dvh] w-full flex flex-col items-center justify-center p-6 text-center text-amber-100 gap-4">
        <div className="w-11 h-11 rounded-full border-2 border-amber-300/30 border-t-amber-300 animate-spin" />
        <p className="special-serif italic text-base">Opening Little New World...</p>
      </div>
    );
  }

  if (!gateUnlocked) {
    return (
      <div className="th-intro-bg relative min-h-[84dvh] w-full flex flex-col items-center justify-center px-4 py-12 overflow-hidden text-center">
        {/* Softly blurred dreamy backdrop so it feels mysterious without spoiling the book */}
        <img
          src={`${mediaBase}/intro_book.jpg`}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-35 blur-md scale-110 select-none pointer-events-none"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(251,191,36,0.12) 0%, rgba(18,7,26,0.72) 58%, rgba(6,2,12,0.94) 100%)',
          }}
        />

        {/* Floating Golden Embers */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 18 }, (_, i) => (
            <span
              key={i}
              className="hp-particle absolute bottom-[-6%] rounded-full"
              style={{
                left: `${5 + ((i * 41) % 90)}%`,
                width: i % 3 === 0 ? 5 : 3,
                height: i % 3 === 0 ? 5 : 3,
                backgroundColor: i % 2 === 0 ? '#fde68a' : '#fda4af',
                boxShadow: i % 2 === 0 ? '0 0 12px #f59e0b' : '0 0 10px #f472b6',
                ['--hp-dur' as string]: `${10 + (i % 6) * 2}s`,
                ['--hp-delay' as string]: `${(i * 0.7) % 8}s`,
                ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 16}px`,
              }}
            />
          ))}
        </div>

        <div
          className={`relative z-10 max-w-md w-full rounded-[2rem] border border-amber-200/35 bg-[#1b091c]/75 backdrop-blur-xl p-7 sm:p-9 shadow-[0_24px_80px_rgba(0,0,0,0.78),0_0_50px_rgba(244,114,182,0.22)] space-y-6 ${
            gateShake ? 'th-shake' : 'hp-stage-enter'
          }`}
        >
          <div className="flex flex-col items-center gap-3">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-300/25 via-rose-400/25 to-purple-500/25 border border-amber-200/50 flex items-center justify-center text-4xl shadow-[0_0_32px_rgba(251,191,36,0.35)] hp-heartbeat">
              🌙
            </div>
            <h1 className="special-serif text-3xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-rose-100 to-amber-200">
              Little New World
            </h1>
            <p className="special-serif italic text-sm sm:text-base text-amber-100/85">
              Enter your short name to open... ❤️
            </p>
          </div>

          <form onSubmit={handleUnlockGate} className="space-y-4">
            <input
              type="text"
              autoComplete="off"
              autoCapitalize="words"
              value={gateInput}
              onChange={(e) => {
                setGateInput(e.target.value);
                if (gateError) setGateError(null);
              }}
              placeholder="Your short name..."
              className="w-full min-h-[52px] rounded-2xl bg-black/50 border border-amber-200/40 px-4 py-3 text-center text-base sm:text-lg font-medium text-amber-50 placeholder-amber-100/40 focus:outline-none focus:border-pink-200 focus:ring-2 focus:ring-pink-300/25"
            />

            {gateError && (
              <p className="text-xs sm:text-sm font-medium text-rose-200 bg-rose-500/20 border border-rose-300/35 rounded-xl px-3.5 py-2">
                {gateError}
              </p>
            )}

            <button
              type="submit"
              disabled={gateBusy}
              className="hp-btn-magic w-full min-h-[52px] rounded-full text-sm sm:text-base font-bold tracking-[0.04em] text-white hover:scale-[1.02] active:scale-[0.98] transition-transform disabled:opacity-50 touch-manipulation"
            >
              {gateBusy ? 'Opening...' : 'Open Little New World ❤️'}
            </button>
          </form>

          {onBackToSpecial && (
            <button
              type="button"
              onClick={onBackToSpecial}
              className="text-xs text-amber-100/70 hover:text-amber-100 transition-colors touch-manipulation"
            >
              ← Back to Special Collection
            </button>
          )}
        </div>
      </div>
    );
  }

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
            onClick={handleLockGate}
            className="min-h-[34px] min-w-[34px] rounded-full bg-white/8 hover:bg-white/15 border border-amber-200/20 text-amber-100 text-xs flex items-center justify-center touch-manipulation"
            title="Lock Little New World"
            aria-label="Lock Little New World"
          >
            🔒
          </button>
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
          1. CINEMATIC OPENING ANIMATION (Realistic Magical Treasure Book)
         ================================================================ */}
      {view === 'intro' && (
        <div className="th-intro-bg relative flex-1 min-h-[84dvh] flex flex-col items-center justify-end sm:justify-center px-4 py-12 overflow-hidden text-center">
          {/* Full-Bleed Painted Magical Book Backdrop */}
          <img
            src={`${mediaBase}/intro_book.jpg`}
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-all duration-[1800ms] ease-out select-none pointer-events-none ${
              introStep >= 1 ? 'opacity-95 th-kb-soft' : 'opacity-40 scale-105'
            }`}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 38%, rgba(253,230,138,0.14) 0%, rgba(12,5,20,0.42) 56%, rgba(6,2,12,0.88) 100%)',
            }}
          />

          {/* Floating Golden Embers & Rose Bokeh */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 24 }, (_, i) => (
              <span
                key={i}
                className="hp-particle absolute bottom-[-6%] rounded-full"
                style={{
                  left: `${4 + ((i * 39) % 92)}%`,
                  width: i % 4 === 0 ? 7 : i % 2 === 0 ? 4 : 3,
                  height: i % 4 === 0 ? 7 : i % 2 === 0 ? 4 : 3,
                  backgroundColor: i % 2 === 0 ? '#fde68a' : '#fda4af',
                  boxShadow: i % 2 === 0 ? '0 0 14px #f59e0b' : '0 0 12px #f472b6',
                  opacity: i % 4 === 0 ? 0.6 : 0.9,
                  ['--hp-dur' as string]: `${10 + (i % 6) * 1.9}s`,
                  ['--hp-delay' as string]: `${(i * 0.6) % 9}s`,
                  ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 18}px`,
                }}
              />
            ))}
          </div>

          <div className="relative z-10 max-w-2xl w-full flex flex-col items-center gap-6 pt-16 sm:pt-28">
            {/* Emerging 5 Mini-Portals Arc inside the Golden Magic Light */}
            <div
              className={`flex items-center justify-center gap-2.5 sm:gap-4 transition-all duration-1000 ${
                introStep >= 2 ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-5 scale-90'
              }`}
            >
              {['🥤', '☕', '🚂', '☁️', '🏍️'].map((em, idx) => (
                <span
                  key={em}
                  className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/45 backdrop-blur-md border border-amber-200/55 flex items-center justify-center text-lg sm:text-xl shadow-[0_0_22px_rgba(251,191,36,0.45)] th-cup-bob"
                  style={{ ['--dur' as string]: `${3.2 + idx * 0.3}s`, ['--delay' as string]: `${idx * 0.25}s` }}
                >
                  {em}
                </span>
              ))}
            </div>

            {/* Title, Subtitle & CTA */}
            <div
              className={`space-y-3 rounded-3xl px-5 py-4 bg-black/30 backdrop-blur-sm border border-amber-200/20 shadow-[0_12px_40px_rgba(0,0,0,0.45)] transition-all duration-700 ${
                introStep >= 1 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
              }`}
            >
              <h1 className="special-serif text-3xl sm:text-5xl md:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-rose-100 to-amber-200 drop-shadow-[0_4px_24px_rgba(251,191,36,0.4)] leading-tight">
                Angry Bird&apos;s Treasure Hunt
              </h1>
              <p className="special-serif italic text-sm sm:text-xl text-amber-100/90 max-w-lg mx-auto">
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
                <svg viewBox="0 0 900 600" className="w-full h-full select-none">
                  {/* Hand-Painted Illustrated Fantasy World Map Artwork */}
                  <image
                    href={`${mediaBase}/map_parchment.jpg`}
                    x="0"
                    y="0"
                    width="900"
                    height="600"
                    preserveAspectRatio="xMidYMid slice"
                  />
                  {/* Soft warm vignette blending edges seamlessly */}
                  <rect width="900" height="600" fill="rgba(28,12,26,0.12)" />

                  {/* Glowing Dotted Pathways Connecting All 5 Destinations + Final Chest */}
                  {[
                    ['M215 175 Q440 105 660 165', 1],
                    ['M660 165 Q445 268 235 365', 2],
                    ['M235 365 Q480 285 730 345', 3],
                    ['M730 345 Q605 450 465 505', 4],
                    ['M465 505 Q595 525 720 495', 5],
                  ].map(([d, req], idx) => {
                    const lit = state.completed.includes(req as number);
                    return (
                      <path
                        key={idx}
                        d={d as string}
                        fill="none"
                        stroke={lit ? '#fef08a' : 'rgba(255,248,220,0.65)'}
                        strokeWidth={lit ? 5 : 3.2}
                        style={{ filter: lit ? 'drop-shadow(0 0 8px rgba(251,191,36,0.9))' : 'drop-shadow(0 1px 3px rgba(0,0,0,0.65))' }}
                        className="th-path-dash"
                      />
                    );
                  })}

                  {/* 5 Destination Portals */}
                  {MAP_NODES.map((n) => {
                    const loc = state.locations.find((l) => l.id === n.id)!;
                    return (
                      <foreignObject key={n.id} x={n.x - 86} y={n.y - 46} width="172" height="106">
                        <div className="w-full h-full flex flex-col items-center justify-center">
                          <button
                            type="button"
                            onClick={() => openLocation(n.id)}
                            disabled={!loc.unlocked}
                            className={`w-14 h-14 rounded-full border-2 flex items-center justify-center text-2xl transition-all touch-manipulation backdrop-blur-md ${
                              loc.completed
                                ? 'bg-amber-400/55 border-amber-100 shadow-[0_0_26px_rgba(251,191,36,0.85)] hover:scale-110'
                                : loc.unlocked
                                ? 'th-portal-pulse bg-[#231026]/80 border-amber-200 hover:scale-110'
                                : 'bg-black/65 border-white/30 opacity-65 cursor-not-allowed'
                            }`}
                            style={{ boxShadow: loc.unlocked ? `0 0 24px ${n.glow}, 0 6px 14px rgba(0,0,0,0.45)` : undefined }}
                          >
                            {loc.unlocked ? n.emoji : '🔒'}
                          </button>
                          <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-[#1e0d1d]/88 border border-amber-200/40 text-[10px] font-bold text-amber-50 whitespace-nowrap shadow-md">
                            0{n.id} • {n.short} {loc.completed ? '✓' : ''}
                          </span>
                        </div>
                      </foreignObject>
                    );
                  })}

                  {/* Final Golden Treasure Chest Portal */}
                  <foreignObject x={645} y={445} width="152" height="106">
                    <div className="w-full h-full flex flex-col items-center justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (!state.chest_unlocked) return;
                          if (soundOn) soundRef.current?.tap();
                          setView(state.chest_opened && allHeartsDone ? 'gallery' : 'chest');
                        }}
                        disabled={!state.chest_unlocked}
                        className={`w-16 h-16 rounded-2xl border-2 flex items-center justify-center text-3xl transition-all touch-manipulation backdrop-blur-md ${
                          state.chest_unlocked
                            ? 'th-portal-pulse bg-gradient-to-br from-amber-400/70 to-pink-500/70 border-amber-100 hover:scale-110'
                            : 'bg-black/65 border-white/30 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        {state.chest_unlocked ? '🎁' : '🔒'}
                      </button>
                      <span className="mt-1 px-2.5 py-0.5 rounded-full bg-[#1e0d1d]/90 border border-amber-300/50 text-[10px] font-bold text-amber-100 whitespace-nowrap shadow-md">
                        Final Treasure
                      </span>
                    </div>
                  </foreignObject>
                </svg>
              </div>
            </div>
          </div>

          {/* Ornate Crystal-Gold Heart Charms Row Under the Map (tap any heart for its MCQ!) */}
          <div className="relative max-w-2xl w-full flex items-center justify-center py-3 px-2">
            {/* Delicate glowing gold thread connecting all 6 hearts */}
            <div
              className="pointer-events-none absolute left-8 right-8 top-1/2 -translate-y-1/2 h-[2px] rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(251,191,36,0.38) 15%, rgba(244,114,182,0.52) 50%, rgba(251,191,36,0.38) 85%, transparent 100%)',
              }}
            />

            <div className="relative z-10 flex items-center justify-center gap-3 sm:gap-5 flex-wrap">
              {state.locations.map((loc, idx) => {
                const isDone = loc.completed;
                const isReady = loc.unlocked && !loc.completed;
                const gradId = `th-charm-g-${loc.id}`;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    disabled={!loc.unlocked}
                    onClick={() => {
                      if (!loc.unlocked) return;
                      if (soundOn) soundRef.current?.tap();
                      setMcqFeedback(null);
                      setMapMcqBurst(false);
                      setMapMcqLocId(loc.id);
                    }}
                    title={loc.title}
                    aria-label={loc.title}
                    className={`group relative w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center transition-all duration-300 touch-manipulation ${
                      isDone
                        ? 'hover:scale-115 active:scale-95'
                        : isReady
                        ? 'hp-heartbeat hover:scale-115 active:scale-95'
                        : 'opacity-45 cursor-not-allowed'
                    }`}
                    style={{
                      filter: isDone
                        ? 'drop-shadow(0 0 16px rgba(251,191,36,0.72)) drop-shadow(0 6px 14px rgba(0,0,0,0.55))'
                        : isReady
                        ? 'drop-shadow(0 0 18px rgba(244,63,94,0.82)) drop-shadow(0 6px 14px rgba(0,0,0,0.55))'
                        : 'drop-shadow(0 4px 10px rgba(0,0,0,0.55))',
                    }}
                  >
                    <svg
                      viewBox="0 0 80 74"
                      className="w-full h-full th-cup-bob"
                      style={{ ['--dur' as string]: `${3.6 + idx * 0.35}s`, ['--delay' as string]: `${idx * 0.28}s` }}
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id={gradId} cx="35%" cy="28%" r="74%">
                          {isDone ? (
                            <>
                              <stop offset="0%" stopColor="#fef9c3" />
                              <stop offset="30%" stopColor="#fb7185" />
                              <stop offset="72%" stopColor="#e11d48" />
                              <stop offset="100%" stopColor="#881337" />
                            </>
                          ) : isReady ? (
                            <>
                              <stop offset="0%" stopColor="#ffe4e6" />
                              <stop offset="34%" stopColor="#f472b6" />
                              <stop offset="76%" stopColor="#be123c" />
                              <stop offset="100%" stopColor="#4c0519" />
                            </>
                          ) : (
                            <>
                              <stop offset="0%" stopColor="#6b5c6e" />
                              <stop offset="55%" stopColor="#3c2c40" />
                              <stop offset="100%" stopColor="#1b1220" />
                            </>
                          )}
                        </radialGradient>
                      </defs>
                      {/* Ornate Outer Crystal Heart */}
                      <path
                        d="M40 68 C38 66 7 45 7 23 C7 11 16 4 27 4 C34 4 38 9 40 15 C42 9 46 4 53 4 C64 4 73 11 73 23 C73 45 42 66 40 68 Z"
                        fill={`url(#${gradId})`}
                        stroke={isDone ? '#fde68a' : isReady ? '#fecdd3' : 'rgba(255,255,255,0.32)'}
                        strokeWidth={isDone ? '3' : '2.2'}
                      />
                      {/* Delicate Inner Gold-Filigree Heart */}
                      <path
                        d="M40 59 C38 57 14 40 14 23 C14 15 20 10 27 10 C32 10 36 14 40 20 C44 14 48 10 53 10 C60 10 66 15 66 23 C66 40 42 57 40 59 Z"
                        fill="none"
                        stroke={isDone ? 'rgba(254,243,199,0.68)' : isReady ? 'rgba(255,241,242,0.52)' : 'rgba(255,255,255,0.16)'}
                        strokeWidth="1.2"
                      />
                      {/* Faceted Crystal Specular Glint */}
                      <ellipse cx="26" cy="18" rx="9" ry="5" transform="rotate(-28 26 18)" fill="rgba(255,255,255,0.42)" />
                      {/* Center Icon / Gem */}
                      <text
                        x="40"
                        y="42"
                        textAnchor="middle"
                        fontSize="19"
                        fontWeight="bold"
                        fill={isDone ? '#fef9c3' : isReady ? '#fff1f2' : '#cbd5e1'}
                        className="select-none"
                      >
                        {isDone ? '✓' : isReady ? '?' : '🔒'}
                      </text>
                    </svg>
                  </button>
                );
              })}

              {/* 6th Royal Final Treasure Heart Charm */}
              <button
                type="button"
                disabled={!state.chest_unlocked}
                onClick={() => {
                  if (!state.chest_unlocked) return;
                  if (soundOn) soundRef.current?.heartSpark();
                  setView(state.chest_opened && allHeartsDone ? 'gallery' : 'chest');
                }}
                title="Final Treasure"
                aria-label="Final Treasure"
                className={`group relative w-16 h-16 sm:w-[74px] sm:h-[74px] flex items-center justify-center transition-all duration-300 touch-manipulation ${
                  state.chest_unlocked
                    ? 'hp-heartbeat hover:scale-115 active:scale-95'
                    : 'opacity-40 cursor-not-allowed'
                }`}
                style={{
                  filter: state.chest_unlocked
                    ? 'drop-shadow(0 0 22px rgba(251,191,36,0.9)) drop-shadow(0 0 12px rgba(244,114,182,0.85))'
                    : 'drop-shadow(0 4px 10px rgba(0,0,0,0.55))',
                }}
              >
                <svg viewBox="0 0 84 78" className="w-full h-full" aria-hidden="true">
                  <defs>
                    <radialGradient id="th-charm-royal" cx="38%" cy="26%" r="74%">
                      {state.chest_unlocked ? (
                        <>
                          <stop offset="0%" stopColor="#fffbeb" />
                          <stop offset="32%" stopColor="#fcd34d" />
                          <stop offset="72%" stopColor="#ec4899" />
                          <stop offset="100%" stopColor="#831843" />
                        </>
                      ) : (
                        <>
                          <stop offset="0%" stopColor="#584c5c" />
                          <stop offset="100%" stopColor="#1b1220" />
                        </>
                      )}
                    </radialGradient>
                  </defs>
                  {/* Crown Jewel Crest when unlocked */}
                  {state.chest_unlocked && (
                    <polygon points="32,7 36,1 42,6 48,1 52,7" fill="#fde68a" stroke="#b45309" strokeWidth="1" />
                  )}
                  <path
                    d="M42 72 C40 70 8 48 8 25 C8 13 17 6 28 6 C35 6 40 11 42 17 C44 11 49 6 56 6 C67 6 76 13 76 25 C76 48 44 70 42 72 Z"
                    fill="url(#th-charm-royal)"
                    stroke={state.chest_unlocked ? '#fef08a' : 'rgba(255,255,255,0.28)'}
                    strokeWidth="2.8"
                  />
                  <ellipse cx="28" cy="20" rx="10" ry="5.5" transform="rotate(-28 28 20)" fill="rgba(255,255,255,0.46)" />
                  <text
                    x="42"
                    y="45"
                    textAnchor="middle"
                    fontSize="21"
                    fill="#fffbeb"
                    className="select-none"
                  >
                    {state.chest_unlocked ? '💝' : '🔒'}
                  </text>
                </svg>
              </button>
            </div>
          </div>

          {/* Interactive MCQ / Memory Modal Opened When Clicking Any Heart Under the Map */}
          {mapMcqLocId !== null && (() => {
            const mLoc = state.locations.find((l) => l.id === mapMcqLocId);
            if (!mLoc) return null;
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
                onClick={() => setMapMcqLocId(null)}
              >
                <div
                  className="hp-stage-enter relative w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-3xl border border-amber-200/45 bg-gradient-to-br from-[#2a0c22] via-[#3c112a] to-[#190517] p-5 sm:p-7 text-amber-50 shadow-[0_24px_80px_rgba(0,0,0,0.85),0_0_50px_rgba(244,114,182,0.3)] space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  {mapMcqBurst && (
                    <div className="pointer-events-none absolute left-1/2 top-1/3 z-30">
                      {CHEST_BURST_HEARTS.slice(0, 26).map((h) => (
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

                  <button
                    type="button"
                    onClick={() => setMapMcqLocId(null)}
                    className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-pink-100 text-sm font-bold flex items-center justify-center touch-manipulation"
                    aria-label="Close question"
                  >
                    ✕
                  </button>

                  <div className="flex flex-col items-center gap-1.5 text-center">
                    <span className="text-4xl hp-heartbeat">{mLoc.completed ? '💖' : mLoc.souvenir_emoji}</span>
                    <span className="text-[10px] uppercase tracking-[0.24em] text-amber-200/85 font-bold">
                      Heart 0{mLoc.id} • {mLoc.title}
                    </span>
                  </div>

                  {/* Unsolved MCQ Question */}
                  {!mLoc.completed && mLoc.type === 'mcq' && (
                    <div className="space-y-4">
                      <p className="special-serif text-base sm:text-xl font-bold text-center text-rose-50 leading-snug">
                        {mLoc.clue}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {mLoc.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            disabled={mcqBusy}
                            onClick={() => handleSubmitMcq(mLoc.id, opt)}
                            className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-pink-200/45 bg-white/10 hover:bg-rose-500/35 hover:border-amber-200 text-rose-50 font-bold text-sm transition-all active:scale-[0.98] disabled:opacity-50 touch-manipulation"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      {mcqFeedback && (
                        <p
                          className={`text-xs sm:text-sm font-semibold text-center rounded-xl px-3.5 py-2 ${
                            mcqFeedback.ok ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-300/40' : 'bg-amber-500/20 text-amber-100 border border-amber-300/35'
                          }`}
                        >
                          {mcqFeedback.text}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Unsolved Discovery Heart (Heart 04 — Cloud of Little Things) */}
                  {!mLoc.completed && mLoc.type === 'discover' && (
                    <div className="space-y-4 text-center">
                      <p className="special-serif text-base sm:text-lg text-rose-100">
                        {mLoc.clue}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setMapMcqLocId(null);
                          openLocation(mLoc.id);
                        }}
                        className="hp-btn-magic min-h-[48px] px-7 py-2.5 rounded-full text-white text-sm font-bold touch-manipulation"
                      >
                        Enter Cloud Sky ({state.discovered_cloud_items.length}/8) →
                      </button>
                    </div>
                  )}

                  {/* Completed Memory Letter Reveal */}
                  {mLoc.completed && mLoc.memory && (
                    <div className="space-y-4">
                      <div className="th-memory-letter rounded-2xl px-5 py-4 text-[#3e2112] max-h-[45dvh] overflow-y-auto th-heart-scrollbar">
                        <p className="special-serif text-sm sm:text-[15px] leading-relaxed whitespace-pre-line">
                          {mLoc.memory}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setMapMcqLocId(null);
                            openLocation(mLoc.id);
                          }}
                          className="min-h-[40px] px-5 py-2 rounded-full bg-white/12 hover:bg-white/22 border border-amber-200/40 text-amber-100 text-xs font-bold touch-manipulation"
                        >
                          Explore Scene ✨
                        </button>
                        {mLoc.id < 5 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setMcqFeedback(null);
                              setMapMcqLocId(mLoc.id + 1);
                            }}
                            className="hp-btn-magic min-h-[40px] px-5 py-2 rounded-full text-white text-xs font-bold touch-manipulation"
                          >
                            Next Heart →
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setMapMcqLocId(null);
                              setView('chest');
                            }}
                            className="hp-btn-magic min-h-[40px] px-5 py-2 rounded-full text-white text-xs font-bold touch-manipulation"
                          >
                            Open Treasure Chest 💝
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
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
            <div className="relative z-10 w-full max-w-3xl flex flex-col items-center gap-4">
              {/* Realistic 3D Morning Café Village Scene with Two Glistening Jigarthanda Glasses */}
              <div className="relative w-full aspect-[16/9] rounded-3xl overflow-hidden border border-amber-200/45 shadow-[0_24px_60px_rgba(0,0,0,0.45)] bg-[#3e2112]">
                <img
                  src={`${mediaBase}/loc1_first_sip.jpg`}
                  alt="The First Sip Village with two chilled Jigarthanda glasses"
                  className="w-full h-full object-cover th-kb-soft select-none pointer-events-none"
                />
                <div className="th-art-vignette pointer-events-none absolute inset-0" />

                {/* Interactive Hotspot Rings Directly Over Both Jigarthanda Glasses */}
                {[
                  { idx: 0, left: '61.5%', top: '61%', label: 'His Glass' },
                  { idx: 1, left: '77%', top: '61%', label: 'Her Glass' },
                ].map((g) => {
                  const tapped = glassesTapped.includes(g.idx) || activeLoc.completed;
                  return (
                    <button
                      key={g.idx}
                      type="button"
                      onClick={() => {
                        if (soundOn) soundRef.current?.tap();
                        setGlassesTapped((prev) => (prev.includes(g.idx) ? prev : [...prev, g.idx]));
                      }}
                      style={{ left: g.left, top: g.top }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 group touch-manipulation"
                      aria-label={`Tap ${g.label}`}
                    >
                      <span
                        className={`w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-all duration-300 ${
                          tapped
                            ? 'bg-amber-300/35 border-2 border-amber-100 scale-105 shadow-[0_0_24px_rgba(253,224,71,0.85)]'
                            : 'th-hotspot-ring bg-amber-200/15 animate-pulse hover:scale-110'
                        }`}
                      >
                        <span className="text-lg sm:text-2xl drop-shadow">{tapped ? '✓' : '✨'}</span>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#3e2112]/88 border border-amber-200/50 text-[10px] sm:text-xs font-bold text-amber-50 whitespace-nowrap shadow-md">
                        {tapped ? `${g.label} ✓` : 'Tap Glass'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {!activeLoc.completed && glassesTapped.length < 2 && (
                <p className="text-xs sm:text-sm font-semibold bg-[#fef3c7]/92 text-[#3e2112] border border-[#78350f]/30 rounded-full px-5 py-2 shadow-lg">
                  Tap both Jigarthanda glasses on the table ({glassesTapped.length}/2) to reveal the clue!
                </p>
              )}
            </div>
          )}

          {/* ── LOCATION 02: THE CAFÉ CARNIVAL STREET ─────────────── */}
          {activeLoc.id === 2 && (
            <div className="relative z-10 w-full max-w-3xl flex flex-col items-center gap-4">
              <div className="relative w-full aspect-[16/9] rounded-3xl overflow-hidden border border-rose-200/60 shadow-[0_24px_60px_rgba(0,0,0,0.4)]">
                <img
                  src={`${mediaBase}/loc2_cafe_carnival.jpg`}
                  alt="The Café Carnival Street lined with pastel cafés and fairy lights"
                  className="w-full h-full object-cover th-kb-soft select-none pointer-events-none"
                />
                <div className="th-art-vignette pointer-events-none absolute inset-0" />
                {activeLoc.completed && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-3 flex items-center justify-center gap-4 sm:gap-6 text-2xl sm:text-3xl">
                    {['☕', '🫖', '🥤', '🧋', '🍹'].map((c, i) => (
                      <span
                        key={i}
                        className="th-cup-bob drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
                        style={{ ['--delay' as string]: `${i * 0.28}s` }}
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Four Vintage Frosted-Glass Café Plaques */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full">
                {[
                  { name: 'Arasan', icon: '🍛', tag: 'Paneer?' },
                  { name: 'Namma Chai', icon: '🫖', tag: 'Hot Chai' },
                  { name: 'Darling Bakery', icon: '🥐', tag: 'Fresh Bakes' },
                  { name: 'Lassi House', icon: '🥤', tag: 'Milkshakes' },
                ].map((shop, idx) => (
                  <div
                    key={shop.name}
                    className="rounded-2xl bg-white/75 backdrop-blur-md border border-amber-700/20 px-3 py-3 shadow-lg flex flex-col items-center gap-1"
                  >
                    <span
                      className="text-2xl th-cup-bob"
                      style={{ ['--dur' as string]: `${3.0 + idx * 0.4}s`, ['--delay' as string]: `${idx * 0.3}s` }}
                    >
                      {shop.icon}
                    </span>
                    <span className="special-serif text-xs font-bold text-[#451a03]">{shop.name}</span>
                    <span className="text-[10px] font-semibold text-[#7c2d12]/75">{shop.tag}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── LOCATION 03: THE ENDLESS PATHWAYS ─────────────────── */}
          {activeLoc.id === 3 && (
            <div className="relative z-10 w-full max-w-3xl aspect-[16/9] rounded-3xl overflow-hidden border border-emerald-900/35 shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
              <img
                src={`${mediaBase}/loc3_endless_pathways.jpg`}
                alt="Sun-dappled university campus avenue with Main Gate and railway track"
                className="w-full h-full object-cover th-kb-soft select-none pointer-events-none"
              />
              <div className="th-art-vignette pointer-events-none absolute inset-0" />

              {/* Subtle Golden Pollen Motes */}
              {Array.from({ length: 12 }, (_, i) => (
                <span
                  key={i}
                  className="th-sparkle-dot pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-amber-100 shadow-[0_0_8px_#fde68a]"
                  style={{
                    left: `${10 + ((i * 19) % 82)}%`,
                    top: `${16 + ((i * 23) % 62)}%`,
                    ['--dur' as string]: `${2.5 + (i % 4) * 0.6}s`,
                    ['--delay' as string]: `${i * 0.3}s`,
                  }}
                />
              ))}

              {/* Main Gate Badge */}
              <div className="absolute top-3 left-3 sm:top-4 sm:left-4 px-3 py-1 rounded-full bg-emerald-950/75 backdrop-blur-md border border-amber-200/45 text-amber-50 text-[10px] sm:text-xs font-bold shadow">
                🏛️ Main Gate Avenue
              </div>

              {/* Animated Train & Speech Bubble Passing Along Right Railway Track */}
              <div className="th-train-move absolute bottom-[26%] sm:bottom-[28%] left-0 flex items-center gap-1 whitespace-nowrap">
                <span className="text-2xl sm:text-4xl drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)]">🚂</span>
                <span className="text-xl sm:text-3xl drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)]">🚃</span>
                {activeLoc.completed && (
                  <span className="ml-2 px-3 py-1 rounded-full bg-white/95 text-emerald-950 text-[10px] sm:text-xs font-bold shadow-lg">
                    Enga poguthu? 😂
                  </span>
                )}
              </div>

              {activeLoc.completed && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 th-walk-bob px-4 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-emerald-900/20 text-emerald-950 text-xs font-bold shadow-lg flex items-center gap-1.5 whitespace-nowrap">
                  <span>🧑‍🤝‍🧑</span>
                  <span>Walking together ❤️</span>
                </div>
              )}
            </div>
          )}

          {/* ── LOCATION 04: THE CLOUD OF LITTLE THINGS ───────────── */}
          {activeLoc.id === 4 && (
            <div className="relative z-10 w-full max-w-3xl space-y-4">
              <div className="relative h-[340px] sm:h-[395px] rounded-3xl border border-white/60 shadow-[0_24px_60px_rgba(59,7,100,0.38)] overflow-hidden">
                <img
                  src={`${mediaBase}/loc4_cloud_world.jpg`}
                  alt="Dreamy pastel twilight sky world above glowing clouds"
                  className="w-full h-full object-cover th-kb-soft select-none pointer-events-none"
                />

                {/* Floating pastel memory objects */}
                {CLOUD_ITEMS.map((item, idx) => {
                  const found = state.discovered_cloud_items.includes(item.key) || activeLoc.completed;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleDiscoverCloudItem(item.key)}
                      style={{ left: item.x, top: item.y, ['--dur' as string]: `${5 + (idx % 3)}s`, ['--delay' as string]: `${idx * 0.4}s` }}
                      className={`th-cloud-drift absolute px-3 py-2 rounded-2xl border backdrop-blur-md flex items-center gap-1.5 text-xs font-bold shadow-xl transition-all touch-manipulation ${
                        found
                          ? 'bg-white/92 border-pink-400 text-purple-950 scale-105 shadow-[0_0_24px_rgba(244,114,182,0.68)]'
                          : 'bg-white/65 border-white/85 text-purple-900 hover:bg-white/90'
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
                    <span className="px-3.5 py-1 rounded-full bg-rose-500/95 text-white text-xs font-bold shadow-lg">Angry Bird 🐦❤️</span>
                    <span className="px-3.5 py-1 rounded-full bg-emerald-600/95 text-white text-xs font-bold shadow-lg">Spotify Premium 🎧</span>
                    <span className="px-3.5 py-1 rounded-full bg-purple-700/95 text-white text-xs font-bold shadow-lg">Bubu &amp; Dudu 🧸</span>
                  </div>
                )}
              </div>
              {!activeLoc.completed && (
                <div className="text-center space-y-2">
                  <p className="inline-block px-4 py-1.5 rounded-full bg-white/75 backdrop-blur-md text-xs sm:text-sm font-bold text-purple-950 shadow">
                    Tap the floating clouds to discover little memories ({state.discovered_cloud_items.length}/8)
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── LOCATION 05: THE ONE DAY BOULEVARD ────────────────── */}
          {activeLoc.id === 5 && (
            <div className="relative z-10 w-full max-w-3xl aspect-[16/9] rounded-3xl overflow-hidden border border-amber-200/45 shadow-[0_24px_65px_rgba(0,0,0,0.6)]">
              <img
                src={`${mediaBase}/loc5_sunset_boulevard.jpg`}
                alt="Sunset mountain boulevard road with warm glowing bakery pavilion"
                className="w-full h-full object-cover th-kb-soft select-none pointer-events-none"
              />
              <div className="th-art-vignette pointer-events-none absolute inset-0" />

              {/* Warm Bakery Pin Beside the Glowing Corner Bakery */}
              <div className="absolute left-[4%] sm:left-[7%] top-[24%] sm:top-[28%] px-3 py-1.5 rounded-xl bg-[#2a0a18]/85 backdrop-blur-md border border-amber-300/60 text-amber-100 text-[10px] sm:text-xs font-bold shadow-xl">
                🥐 Darling Bakery Opp.
              </div>

              {/* Warm Animated Headlight Glow + Motorcycle Riding the Sunset Curve */}
              <div
                className={`absolute bottom-[10%] left-[44%] sm:left-[47%] flex items-center gap-1 ${
                  activeLoc.completed ? 'th-headlight' : ''
                }`}
              >
                <div
                  className="pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 w-24 h-12 rounded-full blur-md opacity-75"
                  style={{ background: 'radial-gradient(ellipse at left, rgba(254,240,138,0.85), transparent 72%)' }}
                />
                <span className="text-4xl sm:text-5xl drop-shadow-[0_0_20px_rgba(253,186,116,0.9)]">🏍️</span>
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
            <div className="th-memory-letter hp-stage-enter relative z-10 w-full max-w-2xl rounded-3xl px-6 py-7 sm:p-10 mt-3 text-[#3e2112] space-y-4">
              {/* Realistic 3D Crimson Wax Seal */}
              <div className="th-wax-seal pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full flex items-center justify-center text-lg border border-rose-200/40">
                {activeLoc.souvenir_emoji}
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-amber-700/25 pt-2 pb-3">
                <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-rose-800">
                  {activeLoc.souvenir} Collected
                </span>
                <span className="text-xs font-bold text-amber-900">Memory 0{activeLoc.id}</span>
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
                    className={`th-crystal-heart rounded-3xl border-2 bg-gradient-to-br ${h.cls} p-6 flex flex-col items-center gap-3 shadow-[0_0_38px_rgba(244,114,182,0.35)] hover:scale-105 active:scale-95 transition-transform touch-manipulation`}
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
                  {/* Realistic 3D Bubu & Dudu holding ONE large glowing crystal heart with HER EXACT WORDS INSIDE */}
                  <BubuDuduHeartHolder words={state.hearts.h3.words} animateTyping apiBaseUrl={apiBaseUrl} />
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
            <BubuDuduHeartHolder
              words={state.hearts.h3.words || 'Write your words inside Heart 03 💝'}
              compact
              apiBaseUrl={apiBaseUrl}
            />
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
