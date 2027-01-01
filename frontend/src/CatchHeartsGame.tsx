import React, { useState, useEffect, useRef, useCallback } from 'react';

export interface CatchHeartsGameProps {
  apiBaseUrl: string;
  onBackToSpecial?: () => void;
}

interface Compartment {
  slot: number;
  label: string;
  filled: boolean;
  uid: string | null;
}

interface CatchHeartsState {
  locked?: boolean;
  collected_count: number;
  total_hearts: number;
  completed: boolean;
  completed_at: string | null;
  completed_collection_saved: boolean;
  best_time_sec: number | null;
  compartments: Compartment[];
  final_message: string | null;
  final_unlocked: boolean;
}

interface FallingHeart {
  uid: string;
  x: number; // percentage 8..92
  y: number; // percentage -10..110
  speed: number; // % per second
  size: number; // px
  swayPhase: number;
  swayAmp: number;
  hue: 'rose' | 'pink' | 'coral' | 'gold';
  isBroken?: boolean;
}

interface FlyingHeartFX {
  id: number;
  startX: number; // %
  startY: number; // %
}

type Screen = 'intro' | 'playing' | 'finale' | 'mystery' | 'collection';

const TOTAL_HEARTS = 20;

// Precomputed spiral positions scaled safely so all 20 hearts stay visible on narrow phones too
const MERGE_HEARTS = Array.from({ length: 20 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 20;
  const startRadius = 112 + (i % 3) * 18;
  const swirlAngle = angle + Math.PI * 0.68;
  const midRadius = 56 + (i % 2) * 14;
  return {
    id: i + 1,
    sx: Math.round(Math.cos(angle) * startRadius),
    sy: Math.round(Math.sin(angle) * startRadius),
    mx: Math.round(Math.cos(swirlAngle) * midRadius),
    my: Math.round(Math.sin(swirlAngle) * midRadius),
    sr: `${Math.round((i % 2 === 0 ? 1 : -1) * (15 + (i % 4) * 12))}deg`,
    mr: `${Math.round(140 + (i % 3) * 40)}deg`,
    delay: `${(i * 0.035).toFixed(3)}s`,
    hue: (['rose', 'pink', 'coral', 'gold'] as FallingHeart['hue'][])[i % 4],
  };
});

const HEART_GRADIENTS: Record<FallingHeart['hue'], [string, string, string]> = {
  rose: ['#ffe4ec', '#fb7185', '#be123c'],
  pink: ['#fdf2f8', '#f472b6', '#9d174d'],
  coral: ['#fff1eb', '#fb923c', '#e11d48'],
  gold: ['#fef9c3', '#f472b6', '#be123c'],
};

const MILESTONE_TEXT: Record<number, string> = {
  5: "You're collecting my little hearts! ❤️",
  10: 'Halfway there, my Angry Bird! 🥹',
  15: 'Just a few more hearts! 💝',
  19: 'One last heart is waiting for you...',
  20: 'All 20 hearts collected! ❤️',
};

const EXACT_FINAL_MESSAGE =
  'You collected all my hearts! 💝\n\n' +
  'One little surprise is waiting for you...\n\n' +
  'Next week, one special message is coming for you...\n\n' +
  'I am also waiting for your response. 🥹❤️';

function createArcadeSound() {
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
  const note = (f: number, delay: number, dur: number, vol = 0.055, type: OscillatorType = 'sine') => {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.04);
  };
  return {
    catchHeart(count: number) {
      const base = 440 + Math.min(count, 20) * 24;
      note(base, 0, 0.24, 0.05, 'triangle');
      note(base * 1.25, 0.05, 0.35, 0.04, 'sine');
    },
    milestone() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.06, 0.55, 0.05));
    },
    finale() {
      [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => note(f, i * 0.09, 1.4, 0.06));
    },
    reveal() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => note(f, i * 0.1, 1.6, 0.05));
    },
    brokenHit() {
      note(165, 0, 0.22, 0.08, 'sawtooth');
      note(120, 0.09, 0.28, 0.07, 'triangle');
    },
  };
}

// Reusable 3D glossy Heart SVG for both falling hearts and collection box slots
function GlossyHeart({
  id,
  filled = true,
  colors = ['#ffe4ec', '#f472b6', '#be123c'],
  className = '',
}: {
  id: string;
  filled?: boolean;
  colors?: [string, string, string];
  className?: string;
}) {
  return (
    <svg viewBox="0 0 80 74" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor={colors[0]} />
          <stop offset="38%" stopColor={colors[1]} />
          <stop offset="100%" stopColor={colors[2]} />
        </radialGradient>
      </defs>
      <path
        d="M40 68 C38 66 7 45 7 23 C7 11 16 4 27 4 C34 4 38 9 40 15 C42 9 46 4 53 4 C64 4 73 11 73 23 C73 45 42 66 40 68 Z"
        fill={filled ? `url(#${id})` : 'rgba(255,228,230,0.06)'}
        stroke={filled ? 'rgba(255,241,242,0.82)' : 'rgba(249,168,212,0.34)'}
        strokeWidth={filled ? '2.4' : '1.8'}
        strokeDasharray={filled ? undefined : '4 3'}
      />
      {filled && (
        <ellipse
          cx="26"
          cy="18"
          rx="9"
          ry="4.8"
          transform="rotate(-26 26 18)"
          fill="rgba(255,255,255,0.44)"
        />
      )}
    </svg>
  );
}

export default function CatchHeartsGame({ apiBaseUrl, onBackToSpecial }: CatchHeartsGameProps) {
  const [state, setState] = useState<CatchHeartsState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>('intro');
  const [introLit, setIntroLit] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState<boolean>(false);

  // Live gameplay refs & display state
  const [basketX, setBasketX] = useState<number>(50); // percentage 10..90
  const [hearts, setHearts] = useState<FallingHeart[]>([]);
  const [flyingFX, setFlyingFX] = useState<FlyingHeartFX[]>([]);
  const [lastFilledSlot, setLastFilledSlot] = useState<number | null>(null);
  const [milestone, setMilestone] = useState<{ id: number; text: string } | null>(null);
  const [arenaShake, setArenaShake] = useState<boolean>(false);

  // Finale & Mystery box reveal state
  const [giftLidOpen, setGiftLidOpen] = useState<boolean>(false);
  const [typedCount, setTypedCount] = useState<number>(0);

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const basketXRef = useRef<number>(50);
  const heartsRef = useRef<FallingHeart[]>([]);
  const countRef = useRef<number>(0);
  const pausedRef = useRef<boolean>(false);
  const screenRef = useRef<Screen>('intro');
  const spawnAccumRef = useRef<number>(0);
  const uidCounterRef = useRef<number>(0);
  const roundStartMsRef = useRef<number>(0);
  const catchingDoneRef = useRef<boolean>(false);
  const soundRef = useRef<ReturnType<typeof createArcadeSound> | null>(null);
  if (!soundRef.current && typeof window !== 'undefined') soundRef.current = createArcadeSound();

  useEffect(() => { basketXRef.current = basketX; }, [basketX]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  const loadState = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${apiBaseUrl}/special/catch-hearts/state`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: CatchHeartsState = await res.json();
      setState(data);
      countRef.current = data.collected_count;
      if (data.completed) {
        catchingDoneRef.current = true;
      }
    } catch {
      setErrorMsg('Could not load Catch My Hearts right now. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Smooth neon light-up opening animation
  useEffect(() => {
    if (screen !== 'intro') return;
    const t = window.setTimeout(() => setIntroLit(true), 220);
    return () => window.clearTimeout(t);
  }, [screen]);

  // Letter-by-letter mystery reveal
  useEffect(() => {
    if (screen !== 'mystery') return;
    setGiftLidOpen(false);
    setTypedCount(0);
    const tOpen = window.setTimeout(() => {
      setGiftLidOpen(true);
      if (soundOn) soundRef.current?.reveal();
    }, 650);

    let timerId: number | null = null;
    const tType = window.setTimeout(() => {
      let idx = 0;
      timerId = window.setInterval(() => {
        idx += 1;
        setTypedCount(idx);
        if (idx >= EXACT_FINAL_MESSAGE.length && timerId !== null) {
          window.clearInterval(timerId);
        }
      }, 36);
    }, 1550);

    return () => {
      window.clearTimeout(tOpen);
      window.clearTimeout(tType);
      if (timerId !== null) window.clearInterval(timerId);
    };
  }, [screen, soundOn]);

  // Keyboard ArrowLeft / ArrowRight basket control
  useEffect(() => {
    if (screen !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setBasketX((x) => Math.max(11, x - 6));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setBasketX((x) => Math.min(89, x + 6));
      } else if (e.key === ' ' || e.key === 'Escape') {
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  const showMilestone = (text: string) => {
    const id = Date.now();
    setMilestone({ id, text });
    window.setTimeout(() => {
      setMilestone((cur) => (cur && cur.id === id ? null : cur));
    }, 2800);
  };

  const triggerCatch = useCallback(
    (caught: FallingHeart) => {
      if (catchingDoneRef.current || countRef.current >= TOTAL_HEARTS) return;
      const nextCount = countRef.current + 1;
      countRef.current = nextCount;
      setLastFilledSlot(nextCount);

      // Optimistic flying heart FX + immediate counter & compartment update
      const fxId = Date.now() + Math.random();
      setFlyingFX((prev) => [...prev, { id: fxId, startX: caught.x, startY: caught.y }]);
      window.setTimeout(() => {
        setFlyingFX((prev) => prev.filter((f) => f.id !== fxId));
      }, 680);

      setState((prev) => {
        if (!prev) return prev;
        const comps = prev.compartments.map((c) =>
          c.slot === nextCount ? { ...c, filled: true, uid: caught.uid } : c
        );
        return {
          ...prev,
          collected_count: nextCount,
          compartments: comps,
          completed: nextCount >= TOTAL_HEARTS,
          final_unlocked: nextCount >= TOTAL_HEARTS,
        };
      });

      if (soundOn) {
        if (MILESTONE_TEXT[nextCount]) soundRef.current?.milestone();
        else soundRef.current?.catchHeart(nextCount);
      }
      if (MILESTONE_TEXT[nextCount]) showMilestone(MILESTONE_TEXT[nextCount]);

      const elapsedSec = roundStartMsRef.current
        ? Math.max(1, (Date.now() - roundStartMsRef.current) / 1000)
        : undefined;

      // Persist securely to SQLite backend
      fetch(`${apiBaseUrl}/special/catch-hearts/catch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heart_uid: caught.uid, elapsed_sec: nextCount >= TOTAL_HEARTS ? elapsedSec : undefined }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && data.state) {
            setState(data.state);
            countRef.current = data.state.collected_count;
          }
        })
        .catch(() => {});

      // 20th heart caught → stop spawning → 20 hearts swirl & combine → reveal exact message!
      if (nextCount >= TOTAL_HEARTS) {
        catchingDoneRef.current = true;
        heartsRef.current = [];
        setHearts([]);
        if (soundOn) soundRef.current?.finale();
        window.setTimeout(() => setScreen('finale'), 400);
        window.setTimeout(() => setScreen('mystery'), 4350);
      }
    },
    [apiBaseUrl, soundOn]
  );

  const triggerBrokenHit = useCallback(() => {
    if (catchingDoneRef.current) return;
    if (soundOn) soundRef.current?.brokenHit();
    setArenaShake(true);
    window.setTimeout(() => setArenaShake(false), 440);
    if (countRef.current <= 0) {
      showMilestone('Dodge the broken hearts! 💔');
      return;
    }
    const nextCount = countRef.current - 1;
    countRef.current = nextCount;
    setLastFilledSlot(null);
    showMilestone('Oops! Broken heart! −1 heart 💔');

    setState((prev) => {
      if (!prev) return prev;
      const comps = prev.compartments.map((c) =>
        c.slot > nextCount ? { ...c, filled: false, uid: null } : c
      );
      return {
        ...prev,
        collected_count: nextCount,
        compartments: comps,
        completed: false,
        final_unlocked: false,
      };
    });

    fetch(`${apiBaseUrl}/special/catch-hearts/lose-one`, { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.state) {
          setState(data.state);
          countRef.current = data.state.collected_count;
        }
      })
      .catch(() => {});
  }, [apiBaseUrl, soundOn]);

  // Main silky-smooth 60 FPS game loop (CHALLENGING arcade tuning!)
  useEffect(() => {
    if (screen !== 'playing') return;
    let rafId = 0;
    let lastTs = performance.now();
    const hues: FallingHeart['hue'][] = ['rose', 'pink', 'coral', 'gold'];

    const loop = (ts: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (pausedRef.current || catchingDoneRef.current) return;

      // Challenging progressive spawn rate, speed & decoy broken hearts 💔
      const c = countRef.current;
      const spawnInterval = Math.max(0.46, 0.9 - c * 0.022);
      spawnAccumRef.current += dt;

      const list = heartsRef.current;
      if (spawnAccumRef.current >= spawnInterval && list.length < 9 && c < TOTAL_HEARTS) {
        spawnAccumRef.current = 0;
        uidCounterRef.current += 1;
        const brokenChance = c < 2 ? 0 : c >= 10 ? 0.36 : 0.25;
        const isBroken = Math.random() < brokenChance;
        const speedBase = 36 + Math.min(c, 19) * 1.9;
        list.push({
          uid: `cmh-${Date.now()}-${uidCounterRef.current}`,
          x: 8 + Math.random() * 84,
          y: -8,
          speed: speedBase + Math.random() * 14,
          size: isBroken ? 34 + Math.random() * 6 : 31 + Math.random() * 7,
          swayPhase: Math.random() * Math.PI * 2,
          swayAmp: 18 + Math.random() * 16,
          hue: hues[uidCounterRef.current % hues.length],
          isBroken,
        });
      }

      const bX = basketXRef.current;
      const catchHalfW = 8.8; // tighter precision basket catch width!
      const surviving: FallingHeart[] = [];

      for (const h of list) {
        const ny = h.y + h.speed * dt;
        const nx = Math.max(6, Math.min(94, h.x + Math.sin(ts * 0.0038 + h.swayPhase) * h.swayAmp * dt));

        // Basket catch zone near bottom (y: 80..93)
        if (ny >= 80 && ny <= 93 && Math.abs(nx - bX) <= catchHalfW) {
          if (h.isBroken) {
            triggerBrokenHit();
          } else {
            triggerCatch({ ...h, x: nx, y: ny });
          }
          continue;
        }
        // Missed heart falls cleanly off screen & is NOT counted
        if (ny > 108) continue;
        surviving.push({ ...h, x: nx, y: ny });
      }

      heartsRef.current = surviving;
      setHearts(surviving);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [screen, triggerCatch, triggerBrokenHit]);

  const moveBasketFromClientX = (clientX: number) => {
    const el = arenaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setBasketX(Math.max(11, Math.min(89, pct)));
  };

  const handleStartCatching = () => {
    if (!state) return;
    if (state.completed) {
      setScreen('collection');
      return;
    }
    catchingDoneRef.current = false;
    heartsRef.current = [];
    setHearts([]);
    spawnAccumRef.current = 1.0;
    roundStartMsRef.current = Date.now();
    setPaused(false);
    setScreen('playing');
  };

  const handleConfirmedRestart = async () => {
    setConfirmRestartOpen(false);
    try {
      const res = await fetch(`${apiBaseUrl}/special/catch-hearts/restart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      const data = await res.json();
      if (res.ok && data.state) {
        setState(data.state);
        countRef.current = 0;
        catchingDoneRef.current = false;
        heartsRef.current = [];
        setHearts([]);
        setLastFilledSlot(null);
        setMilestone(null);
        setPaused(false);
        roundStartMsRef.current = Date.now();
        setScreen('playing');
      }
    } catch {}
  };

  if (loading) {
    return (
      <div className="cmh-bg min-h-[82dvh] w-full flex flex-col items-center justify-center p-6 text-center text-pink-100 gap-4">
        <div className="w-11 h-11 rounded-full border-2 border-pink-300/30 border-t-pink-300 animate-spin" />
        <p className="special-serif italic text-base">Loading Catch My Hearts...</p>
      </div>
    );
  }

  if (errorMsg || !state) {
    return (
      <div className="cmh-bg min-h-[82dvh] w-full flex flex-col items-center justify-center p-6 text-center text-rose-100 gap-4">
        <span className="text-4xl">💝</span>
        <p className="text-sm max-w-sm">{errorMsg || 'Unable to load game.'}</p>
        <button
          type="button"
          onClick={loadState}
          className="px-6 py-2.5 rounded-full bg-pink-500 text-white font-bold text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  // Locked "Coming Soon" teaser screen (until unlocked on request)
  if (state.locked) {
    return (
      <div className="cmh-bg relative min-h-[84dvh] w-full flex flex-col items-center justify-center px-4 py-12 overflow-hidden text-center text-pink-50">
        <div className="pointer-events-none absolute inset-x-[-20%] bottom-[-6%] h-[42%] cmh-floor-grid opacity-45" />
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 18 }, (_, i) => (
            <span
              key={i}
              className="hp-particle absolute bottom-[-6%] text-sm sm:text-base"
              style={{
                left: `${6 + ((i * 39) % 88)}%`,
                ['--hp-dur' as string]: `${9 + (i % 6) * 1.8}s`,
                ['--hp-delay' as string]: `${(i * 0.7) % 8}s`,
                ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 18}px`,
              }}
            >
              {i % 2 === 0 ? '💗' : '✨'}
            </span>
          ))}
        </div>

        <div className="cmh-arcade-frame hp-stage-enter relative z-10 max-w-md w-full rounded-[2rem] p-8 sm:p-10 space-y-5">
          <div className="mx-auto w-20 h-20 rounded-full bg-pink-400/20 border border-pink-200/50 flex items-center justify-center text-4xl shadow-[0_0_28px_rgba(244,114,182,0.45)]">
            🔒
          </div>
          <div className="space-y-2">
            <h1 className="special-serif text-3xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-pink-100 via-rose-200 to-amber-100">
              CATCH MY HEARTS 💝
            </h1>
            <p className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-pink-500/20 border border-pink-200/40 text-pink-200 text-xs font-bold uppercase tracking-[0.2em]">
              ✨ Coming Soon
            </p>
          </div>
          <p className="special-serif italic text-sm sm:text-base text-pink-100/85 leading-relaxed">
            A fun little 20-heart challenge is waiting for you here. Check back soon... ❤️
          </p>
          {onBackToSpecial && (
            <button
              type="button"
              onClick={onBackToSpecial}
              className="min-h-[44px] px-6 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/30 text-pink-100 text-xs sm:text-sm font-semibold transition-colors touch-manipulation"
            >
              ← Back to Special Collection
            </button>
          )}
        </div>
      </div>
    );
  }

  // Shared 4 × 5 Luxury Heart Collection Box Component
  const CollectionBox = ({ glowing = false, compact = false }: { glowing?: boolean; compact?: boolean }) => (
    <div
      className={`cmh-box-luxury relative rounded-[1.4rem] sm:rounded-[1.6rem] p-2.5 sm:p-4 overflow-hidden transition-all duration-700 ${
        glowing ? 'cmh-box-glow-complete scale-[1.02]' : ''
      } ${compact ? 'w-full max-w-[300px] sm:max-w-[330px] lg:max-w-[300px]' : 'w-full max-w-[340px] sm:max-w-[380px]'}`}
    >
      {/* Transparent glass-like display cover sheen */}
      <div className="cmh-box-glass-sheen pointer-events-none absolute inset-0 z-20 rounded-[1.35rem] sm:rounded-[1.5rem]" />

      <div className="relative z-10 flex items-center justify-between gap-2 pb-1.5 sm:pb-2 mb-1.5 sm:mb-2 border-b border-pink-200/25">
        <span className="text-[10px] sm:text-[11px] uppercase tracking-[0.18em] sm:tracking-[0.2em] font-bold text-pink-100/90">
          Heart Collection Box
        </span>
        <span className="text-xs font-extrabold text-amber-200">
          {String(state.collected_count).padStart(2, '0')} / 20
        </span>
      </div>

      {/* EXACT 4 columns × 5 rows = 20 Heart-Shaped Compartments */}
      <div className="relative z-10 grid grid-cols-4 gap-1.5 sm:gap-2.5">
        {state.compartments.map((slot) => {
          const isNew = lastFilledSlot === slot.slot && slot.filled;
          return (
            <div
              key={slot.slot}
              className={`relative aspect-square rounded-xl border flex flex-col items-center justify-center transition-all duration-300 ${
                slot.filled
                  ? 'bg-rose-500/25 border-pink-200/70 shadow-[0_0_16px_rgba(244,114,182,0.45),inset_0_0_12px_rgba(255,228,230,0.2)]'
                  : 'bg-black/35 border-pink-200/20 shadow-[inset_0_3px_10px_rgba(0,0,0,0.65)]'
              } ${glowing ? 'animate-pulse' : ''}`}
            >
              <GlossyHeart
                id={`cmh-slot-${slot.slot}`}
                filled={slot.filled}
                colors={
                  slot.slot % 4 === 0
                    ? ['#fef9c3', '#f472b6', '#be123c']
                    : ['#ffe4ec', '#fb7185', '#9d174d']
                }
                className={`w-[72%] h-[72%] ${isNew ? 'cmh-slot-pop' : ''}`}
              />
              <span
                className={`absolute bottom-0.5 right-1 text-[8px] font-bold leading-none ${
                  slot.filled ? 'text-amber-100/90' : 'text-pink-200/35'
                }`}
              >
                {slot.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="cmh-bg relative w-full min-h-[calc(100dvh-6rem)] overflow-x-hidden flex flex-col text-pink-50">
      {/* Persistent Top Bar */}
      <div className="fixed lg:sticky top-14 lg:top-0 z-40 w-full flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-[#0c0416]/82 backdrop-blur-md border-b border-pink-300/20">
        <div className="flex items-center gap-2 min-w-0">
          {onBackToSpecial && (
            <button
              type="button"
              onClick={onBackToSpecial}
              className="min-h-[34px] px-3 py-1 rounded-full bg-white/8 hover:bg-white/15 border border-pink-200/25 text-pink-100 text-xs font-semibold whitespace-nowrap touch-manipulation"
            >
              ← Special
            </button>
          )}
          <span className="text-xs sm:text-sm font-bold text-pink-100 truncate">
            Catch My Hearts
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {screen === 'playing' && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="min-h-[34px] px-3 py-1 rounded-full bg-pink-500/25 hover:bg-pink-500/40 border border-pink-200/35 text-pink-50 text-[11px] font-bold touch-manipulation"
            >
              {paused ? '▶ Resume' : '⏸ Pause'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="min-h-[34px] min-w-[34px] rounded-full bg-white/8 hover:bg-white/15 border border-pink-200/25 text-pink-100 text-xs flex items-center justify-center touch-manipulation"
            aria-label={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>
      </div>

      {/* ================================================================
          1. CINEMATIC ARCADE OPENING
         ================================================================ */}
      {screen === 'intro' && (
        <div className="relative flex-1 min-h-[82dvh] flex flex-col items-center justify-center px-4 py-10 overflow-hidden text-center">
          {/* Glossy reflective neon floor */}
          <div className="pointer-events-none absolute inset-x-[-20%] bottom-[-6%] h-[42%] cmh-floor-grid opacity-55" />

          {/* Floating tiny hearts */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 20 }, (_, i) => (
              <span
                key={i}
                className="hp-particle absolute bottom-[-6%] text-sm sm:text-base"
                style={{
                  left: `${5 + ((i * 41) % 90)}%`,
                  ['--hp-dur' as string]: `${9 + (i % 6) * 1.8}s`,
                  ['--hp-delay' as string]: `${(i * 0.65) % 8}s`,
                  ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 18}px`,
                }}
              >
                {i % 3 === 0 ? '💝' : i % 2 === 0 ? '💗' : '✨'}
              </span>
            ))}
          </div>

          <div
            className={`cmh-arcade-frame relative z-10 max-w-md w-full rounded-[2.2rem] p-7 sm:p-10 flex flex-col items-center gap-5 transition-all duration-1000 ${
              introLit ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
            }`}
          >
            <p className="text-[10px] uppercase tracking-[0.26em] text-pink-200/80 font-bold">
              Our Little Arcade
            </p>

            {/* Large Glowing 3D Heart Centerpiece */}
            <div className="relative w-32 h-32 sm:w-40 sm:h-40 flex items-center justify-center hp-heartbeat">
              <div
                className="hp-aura-breath pointer-events-none absolute inset-[-18%] rounded-full"
                style={{
                  background: 'radial-gradient(circle, rgba(244,114,182,0.55) 0%, rgba(168,85,247,0.22) 52%, transparent 75%)',
                }}
              />
              <GlossyHeart id="cmh-intro-heart" className="w-full h-full drop-shadow-[0_12px_32px_rgba(244,63,94,0.75)]" />
            </div>

            <div className="space-y-2">
              <h1 className="special-serif text-3xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-pink-100 via-rose-200 to-amber-100 tracking-wide">
                CATCH MY HEARTS 💝
              </h1>
              <p className="special-serif italic text-sm sm:text-base text-pink-100/85">
                Can you collect all 20 hearts?
              </p>
            </div>

            <button
              type="button"
              onClick={handleStartCatching}
              className="hp-btn-magic w-full min-h-[54px] rounded-full text-sm sm:text-base font-bold tracking-[0.06em] text-white hover:scale-[1.03] active:scale-[0.97] transition-transform touch-manipulation"
            >
              {state.completed ? 'VIEW MY 20 HEARTS 💝' : 'START CATCHING ❤️'}
            </button>

            {state.collected_count > 0 && !state.completed && (
              <p className="text-xs text-amber-200/90 font-semibold">
                Saved progress: {state.collected_count} / 20 Hearts Collected
              </p>
            )}

            {(state.completed_collection_saved || state.completed) && (
              <div className="flex flex-wrap justify-center gap-2">
                {state.completed && state.final_message && (
                  <button
                    type="button"
                    onClick={() => setScreen('mystery')}
                    className="min-h-[38px] px-4 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/35 text-amber-100 text-xs font-semibold touch-manipulation"
                  >
                    Read Secret Message 💌
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmRestartOpen(true)}
                  className="min-h-[38px] px-4 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/30 text-pink-100 text-xs font-semibold touch-manipulation"
                >
                  Play Again
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          2–4. PLAYABLE GAME SCREEN + 20-COMPARTMENT COLLECTION BOX
         ================================================================ */}
      {screen === 'playing' && (
        <div className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 flex flex-col items-center gap-4">
          {/* Live Progress Header */}
          <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
            <p className="text-sm sm:text-base font-extrabold tracking-wide text-pink-100 text-center sm:text-left">
              {state.collected_count} / 20 HEARTS COLLECTED
            </p>
            <div className="flex-1 sm:max-w-xs h-2.5 rounded-full bg-black/50 border border-pink-300/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 via-rose-400 to-amber-300 transition-all duration-300"
                style={{ width: `${(state.collected_count / TOTAL_HEARTS) * 100}%` }}
              />
            </div>
          </div>

          {/* Responsive Layout: Stacked on portrait phones, Side-by-Side on desktop */}
          <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4 sm:gap-6">
            {/* Playable Arcade Arena */}
            <div
              ref={arenaRef}
              className={`cmh-arcade-frame relative w-full max-w-[440px] lg:max-w-[540px] h-[46dvh] sm:h-[52dvh] min-h-[290px] max-h-[540px] rounded-[1.75rem] sm:rounded-[2rem] overflow-hidden select-none cursor-none ${
                arenaShake ? 'cmh-arena-shake' : ''
              }`}
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => moveBasketFromClientX(e.clientX)}
              onPointerMove={(e) => {
                if (e.pointerType === 'mouse' || e.buttons > 0) moveBasketFromClientX(e.clientX);
              }}
              onTouchStart={(e) => {
                if (e.touches[0]) moveBasketFromClientX(e.touches[0].clientX);
              }}
              onTouchMove={(e) => {
                e.preventDefault();
                if (e.touches[0]) moveBasketFromClientX(e.touches[0].clientX);
              }}
            >
              {/* Soft background particles */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-45">
                {Array.from({ length: 14 }, (_, i) => (
                  <span
                    key={i}
                    className="absolute w-1.5 h-1.5 rounded-full bg-pink-200"
                    style={{
                      left: `${(i * 19 + 8) % 92}%`,
                      top: `${(i * 27 + 12) % 86}%`,
                      boxShadow: '0 0 10px #f472b6',
                    }}
                  />
                ))}
              </div>

              {/* Non-blocking Milestone Toast (wrapped safely for narrow phones) */}
              {milestone && (
                <div
                  key={milestone.id}
                  className="cmh-milestone pointer-events-none absolute top-3 sm:top-4 left-1/2 z-30 max-w-[92%] px-3.5 sm:px-4 py-1.5 rounded-full bg-[#2b0933]/92 border border-amber-200/55 text-amber-100 text-[11px] sm:text-sm font-bold text-center leading-tight shadow-[0_0_24px_rgba(244,114,182,0.55)]"
                >
                  {milestone.text}
                </div>
              )}

              {/* Falling Collectible Hearts & Decoy Broken Hearts 💔 */}
              {hearts.map((h) => (
                <div
                  key={h.uid}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 will-change-transform flex items-center justify-center"
                  style={{
                    left: `${h.x}%`,
                    top: `${h.y}%`,
                    width: h.size,
                    height: h.size * 0.92,
                    filter: h.isBroken
                      ? 'drop-shadow(0 0 12px rgba(88,28,135,0.95)) drop-shadow(0 0 6px rgba(15,10,20,0.9))'
                      : 'drop-shadow(0 0 12px rgba(244,114,182,0.75))',
                  }}
                >
                  {h.isBroken ? (
                    <span className="text-3xl leading-none select-none brightness-90 contrast-125">💔</span>
                  ) : (
                    <GlossyHeart id={`fh-${h.uid}`} colors={HEART_GRADIENTS[h.hue]} className="w-full h-full" />
                  )}
                </div>
              ))}

              {/* Flying Caught Heart FX → arcs towards the Collection Box */}
              {flyingFX.map((fx) => (
                <div
                  key={fx.id}
                  className="cmh-fly-heart pointer-events-none absolute z-30 w-9 h-9"
                  style={{
                    left: `${fx.startX}%`,
                    top: `${fx.startY}%`,
                    ['--fx' as string]: '40px',
                    ['--fy' as string]: '180px',
                  }}
                >
                  <GlossyHeart id={`fx-${fx.id}`} className="w-full h-full" />
                </div>
              ))}

              {/* Tighter Precision 3D Rose-Gold & Satin Catcher Basket */}
              <div
                className="pointer-events-none absolute bottom-3 -translate-x-1/2 w-[70px] sm:w-[82px] h-12 z-20 will-change-transform"
                style={{ left: `${basketX}%` }}
              >
                <div className="absolute inset-x-0 top-0 h-4 rounded-full bg-gradient-to-b from-amber-200 via-rose-300 to-rose-700 border border-amber-100/80 shadow-[0_0_20px_rgba(244,114,182,0.65)]" />
                <div
                  className="absolute inset-x-1.5 top-2 bottom-0 rounded-b-[1.4rem] border-2 border-amber-200/75 shadow-[0_12px_28px_rgba(0,0,0,0.65)] flex items-center justify-center"
                  style={{
                    background:
                      'repeating-linear-gradient(45deg, rgba(190,24,93,0.92), rgba(190,24,93,0.92) 6px, rgba(131,24,67,0.95) 6px, rgba(131,24,67,0.95) 12px)',
                  }}
                >
                  <span className="text-sm drop-shadow">💖</span>
                </div>
              </div>

              {/* Pause Overlay */}
              {paused && (
                <div className="absolute inset-0 z-30 bg-black/68 backdrop-blur-sm flex flex-col items-center justify-center gap-4">
                  <p className="special-serif text-2xl font-bold text-pink-100">Game Paused</p>
                  <button
                    type="button"
                    onClick={() => setPaused(false)}
                    className="hp-btn-magic min-h-[48px] px-8 rounded-full text-white font-bold text-sm touch-manipulation"
                  >
                    Resume Catching ❤️
                  </button>
                </div>
              )}

              {/* Subtle bottom control tip when count is 0 */}
              {state.collected_count === 0 && !paused && (
                <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-black/50 border border-pink-200/25 text-[11px] text-pink-100/85 whitespace-nowrap">
                  Catch ❤️ • Dodge 💔
                </div>
              )}
            </div>

            {/* Luxury 20-Compartment (4 × 5) Heart Collection Box */}
            <div className="flex flex-col items-center gap-2 w-full lg:w-auto">
              <CollectionBox compact />
              {state.best_time_sec && (
                <p className="text-[11px] text-amber-200/75 font-medium">
                  Best Time: {state.best_time_sec}s ✨
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          6. 20TH HEART GRAND FINALE — ALL 20 HEARTS FLOW & COMBINE INTO ONE
         ================================================================ */}
      {screen === 'finale' && (
        <div className="relative flex-1 min-h-[82dvh] flex flex-col items-center justify-center px-4 py-10 text-center gap-6 bg-black/45 overflow-hidden">
          {/* Glowing Merge Stage where all 20 hearts swirl inward & fuse into ONE giant glowing heart */}
          <div className="relative w-64 h-64 sm:w-96 sm:h-96 max-w-[88vw] max-h-[88vw] flex items-center justify-center">
            {/* Radiant golden-pink shockwave ring on merge */}
            <div className="cmh-merge-ring pointer-events-none absolute left-1/2 top-1/2 w-36 h-36 rounded-full border-4 border-amber-200/90 shadow-[0_0_50px_rgba(244,114,182,0.9)]" />

            {/* All 20 collected hearts swirling inward and combining */}
            {MERGE_HEARTS.map((mh) => (
              <div
                key={mh.id}
                className="cmh-heart-converge pointer-events-none absolute left-1/2 top-1/2 w-9 h-9 sm:w-11 sm:h-11 z-10"
                style={{
                  ['--sx' as string]: `${mh.sx}px`,
                  ['--sy' as string]: `${mh.sy}px`,
                  ['--mx' as string]: `${mh.mx}px`,
                  ['--my' as string]: `${mh.my}px`,
                  ['--sr' as string]: mh.sr,
                  ['--mr' as string]: mh.mr,
                  ['--cdelay' as string]: mh.delay,
                  filter: 'drop-shadow(0 0 12px rgba(244,114,182,0.85))',
                }}
              >
                <GlossyHeart
                  id={`cmh-m-${mh.id}`}
                  colors={HEART_GRADIENTS[mh.hue]}
                  className="w-full h-full"
                />
              </div>
            ))}

            {/* ONE GIANT COMBINED RADIANT HEART blooming right at center */}
            <div className="cmh-mega-bloom relative z-20 w-44 h-44 sm:w-56 sm:h-56 flex items-center justify-center">
              <div
                className="hp-aura-breath pointer-events-none absolute inset-[-22%] rounded-full"
                style={{
                  background: 'radial-gradient(circle, rgba(253,230,138,0.62) 0%, rgba(244,114,182,0.45) 48%, transparent 74%)',
                }}
              />
              <GlossyHeart
                id="cmh-mega-combined"
                colors={['#fffbeb', '#f472b6', '#9f1239']}
                className="w-full h-full hp-heartbeat drop-shadow-[0_18px_48px_rgba(244,63,94,0.85)]"
              />
            </div>
          </div>

          <div className="space-y-1.5 relative z-20">
            <h2 className="special-serif text-3xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-200 to-rose-200">
              20 / 20 HEARTS COLLECTED 💝
            </h2>
            <p className="special-serif italic text-base sm:text-xl text-pink-100/90">
              All 20 hearts are combining into one...
            </p>
          </div>
        </div>
      )}

      {/* ================================================================
          7 & 8. MYSTERY BOX REVEAL + EXACT FINAL MESSAGE
         ================================================================ */}
      {screen === 'mystery' && (
        <div className="relative flex-1 min-h-[84dvh] flex flex-col items-center justify-center px-4 py-10 text-center gap-6 overflow-hidden">
          {/* Ambient rising pink & golden particles */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 24 }, (_, i) => (
              <span
                key={i}
                className="hp-particle absolute bottom-[-6%] text-base sm:text-lg"
                style={{
                  left: `${5 + ((i * 39) % 90)}%`,
                  ['--hp-dur' as string]: `${8 + (i % 6) * 1.7}s`,
                  ['--hp-delay' as string]: `${(i * 0.5) % 7}s`,
                  ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 18}px`,
                }}
              >
                {i % 3 === 0 ? '✨' : i % 2 === 0 ? '💝' : '💗'}
              </span>
            ))}
          </div>

          <div className="relative z-10 max-w-xl w-full flex flex-col items-center gap-6">
            {/* Opening Magical Gift Box */}
            <div className="relative w-32 h-28 flex flex-col items-center justify-end" style={{ perspective: '900px' }}>
              <div
                className="pointer-events-none absolute inset-[-60%] rounded-full"
                style={{
                  background: giftLidOpen
                    ? 'radial-gradient(circle, rgba(253,230,138,0.65), rgba(244,114,182,0.34) 48%, transparent 72%)'
                    : 'radial-gradient(circle, rgba(244,114,182,0.32), transparent 68%)',
                }}
              />
              <div
                className={`relative z-20 w-full h-11 rounded-t-2xl border-2 border-amber-200 bg-gradient-to-b from-pink-400 to-rose-700 flex items-center justify-center ${
                  giftLidOpen ? 'cmh-gift-lid-open' : ''
                }`}
              >
                <span className="text-lg">🎀</span>
              </div>
              <div className="relative z-10 w-[92%] h-16 rounded-b-xl border-2 border-t-0 border-amber-200 bg-gradient-to-b from-rose-700 to-[#4c0519] shadow-2xl flex items-center justify-center">
                <GlossyHeart id="cmh-gift-h" className="w-10 h-10 hp-heartbeat" />
              </div>
            </div>

            {/* Exact Final Message Revealed Letter by Letter */}
            <div className="cmh-arcade-frame w-full rounded-[1.75rem] sm:rounded-[2rem] p-5 sm:p-9 space-y-4 sm:space-y-5">
              <div className="mx-auto w-12 h-12 sm:w-14 sm:h-14 hp-heartbeat">
                <GlossyHeart id="cmh-final-top-h" className="w-full h-full" />
              </div>

              <p className="special-script text-xl sm:text-3xl text-rose-50 whitespace-pre-line break-words leading-relaxed min-h-[160px] sm:min-h-[190px]">
                {EXACT_FINAL_MESSAGE.slice(0, typedCount)}
              </p>

              {typedCount >= EXACT_FINAL_MESSAGE.length && (
                <div className="hp-stage-enter space-y-4 pt-3 border-t border-pink-200/20">
                  <p className="special-serif text-sm sm:text-base font-bold text-amber-200">
                    Keep this little surprise with you 💝
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setConfirmRestartOpen(true)}
                      className="min-h-[44px] px-5 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/35 text-pink-50 text-xs sm:text-sm font-bold touch-manipulation"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('collection')}
                      className="hp-btn-magic min-h-[44px] px-6 rounded-full text-white text-xs sm:text-sm font-bold touch-manipulation"
                    >
                      View My 20 Hearts
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('intro')}
                      className="min-h-[44px] px-5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/35 text-amber-100 text-xs sm:text-sm font-bold touch-manipulation"
                    >
                      Back to Our Arcade
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          9. COMPLETED 20 HEARTS COLLECTION GALLERY
         ================================================================ */}
      {screen === 'collection' && (
        <div className="flex-1 min-h-[82dvh] flex flex-col items-center justify-center px-4 py-10 text-center gap-6">
          <div className="space-y-1.5">
            <h2 className="special-serif text-3xl sm:text-4xl font-bold text-pink-100">
              My 20 Hearts Collection 💝
            </h2>
            {state.best_time_sec && (
              <p className="text-xs sm:text-sm text-amber-200/85">
                Best Completion Time: {state.best_time_sec}s ✨
              </p>
            )}
          </div>

          <CollectionBox glowing={state.completed} />

          <div className="flex flex-wrap items-center justify-center gap-3">
            {state.completed && (
              <button
                type="button"
                onClick={() => setScreen('mystery')}
                className="hp-btn-magic min-h-[44px] px-6 rounded-full text-white text-xs sm:text-sm font-bold touch-manipulation"
              >
                Read Final Message 💌
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmRestartOpen(true)}
              className="min-h-[44px] px-5 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/35 text-pink-50 text-xs sm:text-sm font-bold touch-manipulation"
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={() => setScreen('intro')}
              className="min-h-[44px] px-5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/35 text-amber-100 text-xs sm:text-sm font-bold touch-manipulation"
            >
              Back to Our Arcade
            </button>
          </div>
        </div>
      )}

      {/* Confirmation modal before restarting round (preserves best score!) */}
      {confirmRestartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmRestartOpen(false)}
        >
          <div
            className="hp-stage-enter max-w-sm w-full cmh-arcade-frame rounded-3xl p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="special-serif text-xl font-bold text-pink-100">Start a New Round?</p>
            <p className="text-xs sm:text-sm text-pink-100/80">
              Your previous best record and unlocked secret message stay safely saved.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmRestartOpen(false)}
                className="min-h-[42px] px-5 rounded-full bg-white/10 hover:bg-white/20 text-pink-100 text-xs font-semibold touch-manipulation"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmedRestart}
                className="hp-btn-magic min-h-[42px] px-6 rounded-full text-white text-xs font-bold touch-manipulation"
              >
                Yes, Play Again ❤️
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
