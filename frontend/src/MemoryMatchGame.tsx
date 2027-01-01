import React, { useState, useEffect, useRef, useCallback } from 'react';

export interface MemoryMatchGameProps {
  apiBaseUrl: string;
  onBackToSpecial?: () => void;
}

type Difficulty = 'easy' | 'medium' | 'hard';
type Screen = 'intro' | 'setup' | 'playing' | 'celebration' | 'envelope';

interface BestScore {
  moves: number;
  time_sec: number;
  completed_at: string | null;
}

interface CommentItem {
  id: string;
  text: string;
  saved_at: string | null;
}

interface HeartComment extends CommentItem {
  difficulty: Difficulty;
}

interface MemoryMatchState {
  locked?: boolean;
  unlock_at?: string;
  server_now?: string;
  remaining_sec?: number;
  completed_difficulties: Difficulty[];
  total_games_completed: number;
  best_scores: Record<Difficulty, BestScore | null>;
  comments?: Record<Difficulty, CommentItem[]>;
  last_completed_at: string | null;
}

interface CardItem {
  uid: string;
  pairKey: string;
  title: string;
  bg: string;
  flipped: boolean;
  matched: boolean;
}

const DIFF_CONFIG: Record<Difficulty, { label: string; pairs: number; cols: string; desc: string }> = {
  easy: { label: 'Easy Mode', pairs: 4, cols: 'grid-cols-2 sm:grid-cols-4', desc: '4 pairs • 8 cards' },
  medium: { label: 'Medium Mode', pairs: 8, cols: 'grid-cols-4', desc: '8 pairs • 16 cards' },
  hard: { label: 'Hard Mode', pairs: 10, cols: 'grid-cols-4', desc: '10 pairs • 20 cards' },
};

const PAIRS_CATALOG: { key: string; title: string; bg: string }[] = [
  { key: 'hugging', title: 'Hugging', bg: 'from-rose-100 to-pink-200' },
  { key: 'hands', title: 'Holding Hands', bg: 'from-amber-100 to-rose-200' },
  { key: 'sleeping', title: 'Sleepy Time', bg: 'from-indigo-100 to-purple-200' },
  { key: 'heart', title: 'Sharing a Heart', bg: 'from-pink-100 to-rose-200' },
  { key: 'drinking', title: 'Sweet Sips', bg: 'from-amber-100 to-orange-100' },
  { key: 'dancing', title: 'Dancing', bg: 'from-fuchsia-100 to-pink-200' },
  { key: 'sitting', title: 'Side by Side', bg: 'from-sky-100 to-indigo-100' },
  { key: 'gift', title: 'Little Gift', bg: 'from-rose-100 to-amber-100' },
  { key: 'umbrella', title: 'Rainy Walk', bg: 'from-sky-100 to-purple-200' },
  { key: 'cuddling', title: 'Cuddling', bg: 'from-pink-100 to-fuchsia-200' },
];

const EXACT_SURPRISE_MSG =
  'Every little match reminds me of our little moments. ❤️\n\n' +
  'Some memories are small, but they make our days special.\n\n' +
  'Just like Bubu and Dudu, always keep smiling! 🥹💝';

const SURPRISE_BY_DIFFICULTY: Record<Difficulty, string> = {
  easy: 'Unkooda irundha memories ellame romba beautiful-ah, happy-ah irukku. ❤️',
  medium: 'Nee enna cuteee-nu sollumbodhellaam romba shy-ah feel pannuren. But nee dhaan cuteeee, cutest person! 😍❤️',
  hard: 'Nee enakku evlo space kuduthu irukka theriyuma? En life-la yaarum idhu maari space kuduthadhu kidayaadhu. Naan sollirukken-la, endha girl-um en kitta pesa maattaanga, enna oru person-ah kooda mathikka maattaanga. Aana nee enna oru person-ah mathichu, en kooda vara... Adha word-la ippo solla mudiyala. ❤️',
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildSmartShuffledDeck(difficulty: Difficulty): CardItem[] {
  const pairCount = DIFF_CONFIG[difficulty].pairs;
  const chosen = PAIRS_CATALOG.slice(0, pairCount);
  const cards: CardItem[] = [];
  chosen.forEach((p) => {
    cards.push({ uid: `${p.key}-a`, pairKey: p.key, title: p.title, bg: p.bg, flipped: false, matched: false });
    cards.push({ uid: `${p.key}-b`, pairKey: p.key, title: p.title, bg: p.bg, flipped: false, matched: false });
  });

  // Fisher-Yates shuffle + gentle retry so matching pairs don't intentionally sit beside each other
  const cols = difficulty === 'easy' ? 2 : 4;
  for (let attempt = 0; attempt < 20; attempt++) {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = cards[i];
      cards[i] = cards[j];
      cards[j] = tmp;
    }
    let hasAdjacentPair = false;
    for (let i = 0; i < cards.length; i++) {
      if ((i + 1) % cols !== 0 && i + 1 < cards.length && cards[i].pairKey === cards[i + 1].pairKey) {
        hasAdjacentPair = true;
        break;
      }
    }
    if (!hasAdjacentPair) break;
  }
  return cards;
}

function createMatchSound() {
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
  const tone = (f: number, delay: number, dur: number, vol = 0.045, type: OscillatorType = 'sine') => {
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
    o.stop(t + dur + 0.03);
  };
  return {
    flip() { tone(520, 0, 0.1, 0.025, 'triangle'); },
    match() { [587.33, 739.99, 880, 1174.66].forEach((f, i) => tone(f, i * 0.06, 0.5, 0.045)); },
    miss() { tone(240, 0, 0.18, 0.028, 'sine'); tone(205, 0.08, 0.22, 0.022, 'sine'); },
    win() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.085, 1.1, 0.055)); },
  };
}

// Cohesive adorable Bubu & Dudu mini portrait illustrations (10 unique matching scenes!)
function BubuDuduSceneArt({ sceneKey }: { sceneKey: string }) {
  const dudu = (cx: number, cy: number, tilt = 0) => (
    <g transform={`translate(${cx},${cy}) rotate(${tilt})`}>
      <circle cx="-13" cy="-21" r="7" fill="#9c6234" />
      <circle cx="13" cy="-21" r="7" fill="#9c6234" />
      <circle cx="-13" cy="-21" r="3.5" fill="#d19a6a" />
      <circle cx="13" cy="-21" r="3.5" fill="#d19a6a" />
      <ellipse cx="0" cy="-6" rx="19" ry="16" fill="#a86a3a" />
      <ellipse cx="0" cy="-1" rx="8" ry="6" fill="#e6be98" />
      <circle cx="-6" cy="-7" r="2.2" fill="#1c1917" />
      <circle cx="6" cy="-7" r="2.2" fill="#1c1917" />
      <ellipse cx="-11" cy="-2" rx="3.8" ry="2.2" fill="#fb7185" opacity="0.55" />
      <ellipse cx="11" cy="-2" rx="3.8" ry="2.2" fill="#fb7185" opacity="0.55" />
      <ellipse cx="0" cy="-3" rx="2.6" ry="1.8" fill="#1c1917" />
      <path d="M-4 1 Q0 4.5 4 1" stroke="#3b2618" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      {/* Black leather jacket torso */}
      <path d="M-15 10 C-15 6 15 6 15 10 L17 30 C17 34 -17 34 -17 30 Z" fill="#1f242c" />
      <path d="M-6 8 L0 17 L6 8" stroke="#52525b" strokeWidth="2.2" fill="none" />
    </g>
  );

  const bubu = (cx: number, cy: number, tilt = 0) => (
    <g transform={`translate(${cx},${cy}) rotate(${tilt})`}>
      <circle cx="-12" cy="-20" r="6.8" fill="#f5f5f4" stroke="#e7e5e4" strokeWidth="1" />
      <circle cx="12" cy="-20" r="6.8" fill="#f5f5f4" stroke="#e7e5e4" strokeWidth="1" />
      <circle cx="-12" cy="-20" r="3.4" fill="#fecdd3" />
      <circle cx="12" cy="-20" r="3.4" fill="#fecdd3" />
      <ellipse cx="0" cy="-5" rx="18" ry="15" fill="#fffdf9" stroke="#e7e5e4" strokeWidth="1" />
      <circle cx="-6" cy="-6" r="2.2" fill="#1c1917" />
      <circle cx="6" cy="-6" r="2.2" fill="#1c1917" />
      <ellipse cx="-11" cy="-1" rx="3.8" ry="2.2" fill="#fda4af" opacity="0.65" />
      <ellipse cx="11" cy="-1" rx="3.8" ry="2.2" fill="#fda4af" opacity="0.65" />
      <ellipse cx="0" cy="-2" rx="2.4" ry="1.7" fill="#1c1917" />
      <path d="M-4 2 Q0 5.5 4 2" stroke="#57534e" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      {/* Cream knit sweater & red bow */}
      <path d="M-14 10 C-14 6 14 6 14 10 L16 30 C16 34 -16 34 -16 30 Z" fill="#f3e8d2" stroke="#dfd0b4" strokeWidth="1" />
      <path d="M0 11 L-7 6.5 L-7 15 Z M0 11 L7 6.5 L7 15 Z" fill="#e11d48" />
      <circle cx="0" cy="11" r="2.2" fill="#be123c" />
    </g>
  );

  return (
    <svg viewBox="0 0 110 92" className="w-full h-full" aria-hidden="true">
      {sceneKey === 'hugging' && (
        <>
          <text x="55" y="20" textAnchor="middle" fontSize="14">💕</text>
          {dudu(43, 52, 6)}
          {bubu(67, 52, -6)}
        </>
      )}
      {sceneKey === 'hands' && (
        <>
          <path d="M48 64 Q55 70 62 64" stroke="#f472b6" strokeWidth="4" fill="none" strokeLinecap="round" />
          <text x="55" y="20" textAnchor="middle" fontSize="13">✨</text>
          {dudu(32, 52, -2)}
          {bubu(78, 52, 2)}
        </>
      )}
      {sceneKey === 'sleeping' && (
        <>
          <text x="24" y="22" fontSize="13">🌙</text>
          <text x="72" y="24" fontSize="12">💤</text>
          <rect x="10" y="58" width="90" height="24" rx="10" fill="#f9a8d4" opacity="0.65" />
          {dudu(39, 54, -14)}
          {bubu(70, 54, 14)}
        </>
      )}
      {sceneKey === 'heart' && (
        <>
          {dudu(30, 54, 4)}
          {bubu(80, 54, -4)}
          <text x="55" y="61" textAnchor="middle" fontSize="30">💖</text>
        </>
      )}
      {sceneKey === 'drinking' && (
        <>
          {dudu(31, 52, 0)}
          {bubu(79, 52, 0)}
          <text x="55" y="64" textAnchor="middle" fontSize="22">🧋</text>
          <text x="55" y="22" textAnchor="middle" fontSize="13">☕</text>
        </>
      )}
      {sceneKey === 'dancing' && (
        <>
          <text x="16" y="22" fontSize="13">🎵</text>
          <text x="82" y="20" fontSize="13">🎶</text>
          {dudu(38, 50, -10)}
          {bubu(72, 50, 10)}
        </>
      )}
      {sceneKey === 'sitting' && (
        <>
          <rect x="14" y="70" width="82" height="8" rx="4" fill="#b45309" opacity="0.55" />
          <text x="55" y="20" textAnchor="middle" fontSize="13">⭐</text>
          {dudu(36, 48, 0)}
          {bubu(74, 48, 0)}
        </>
      )}
      {sceneKey === 'gift' && (
        <>
          {dudu(30, 52, 3)}
          {bubu(80, 52, -3)}
          <text x="55" y="63" textAnchor="middle" fontSize="26">🎁</text>
        </>
      )}
      {sceneKey === 'umbrella' && (
        <>
          <path d="M18 32 Q55 2 92 32 Z" fill="#ec4899" />
          <line x1="55" y1="30" x2="55" y2="66" stroke="#831843" strokeWidth="3" />
          {dudu(37, 56, 2)}
          {bubu(73, 56, -2)}
        </>
      )}
      {sceneKey === 'cuddling' && (
        <>
          <text x="55" y="18" textAnchor="middle" fontSize="14">💗</text>
          {dudu(45, 53, 8)}
          {bubu(65, 53, -8)}
          <text x="55" y="80" textAnchor="middle" fontSize="13">✨</text>
        </>
      )}
    </svg>
  );
}

export default function MemoryMatchGame({ apiBaseUrl, onBackToSpecial }: MemoryMatchGameProps) {
  const [savedState, setSavedState] = useState<MemoryMatchState | null>(null);
  const [screen, setScreen] = useState<Screen>('intro');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [cards, setCards] = useState<CardItem[]>([]);
  const [openIndices, setOpenIndices] = useState<number[]>([]);
  const [lockBoard, setLockBoard] = useState<boolean>(false);
  const [moves, setMoves] = useState<number>(0);
  const [matches, setMatches] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [matchBurst, setMatchBurst] = useState<number>(0);
  const [envOpen, setEnvOpen] = useState<boolean>(false);
  const [typedCount, setTypedCount] = useState<number>(0);
  const [isNewBest, setIsNewBest] = useState<boolean>(false);
  const [commentText, setCommentText] = useState<string>('');
  const [commentSaving, setCommentSaving] = useState<boolean>(false);
  const [commentSavedOk, setCommentSavedOk] = useState<boolean>(false);
  const [commentError, setCommentError] = useState<string>('');
  const [countdownSec, setCountdownSec] = useState<number>(0);
  const [activeHeart, setActiveHeart] = useState<HeartComment | null>(null);
  const [showAllHearts, setShowAllHearts] = useState<boolean>(false);

  const soundRef = useRef<ReturnType<typeof createMatchSound> | null>(null);
  if (!soundRef.current && typeof window !== 'undefined') soundRef.current = createMatchSound();

  const totalPairs = DIFF_CONFIG[difficulty].pairs;
  const activeSurpriseMsg = SURPRISE_BY_DIFFICULTY[difficulty];
  const savedComments = (savedState && savedState.comments && savedState.comments[difficulty]) || [];
  const allSavedHearts: HeartComment[] = (['easy', 'medium', 'hard'] as Difficulty[]).flatMap((d) =>
    (((savedState && savedState.comments && savedState.comments[d]) || []) as CommentItem[]).map((c) => ({
      ...c,
      difficulty: d,
    }))
  );
  const revealDone = typedCount >= activeSurpriseMsg.length;
  const heroBearImg = `${apiBaseUrl.replace(/\/+$/, '')}/special/treasure/media/bubu_dudu_heart.jpg`;

  const loadSavedState = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/special/memory-match/state`);
      if (res.ok) {
        const d: MemoryMatchState = await res.json();
        setSavedState(d);
        if (typeof d.remaining_sec === 'number') {
          setCountdownSec(Math.max(0, Math.floor(d.remaining_sec)));
        } else if (d.unlock_at) {
          const diffMs = new Date(d.unlock_at).getTime() - Date.now();
          setCountdownSec(Math.max(0, Math.floor(diffMs / 1000)));
        }
      }
    } catch {}
  }, [apiBaseUrl]);

  useEffect(() => {
    if (!savedState?.locked) return;
    if (countdownSec <= 0) {
      const retry = window.setTimeout(() => loadSavedState(), 1500);
      return () => window.clearTimeout(retry);
    }
    const tick = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(tick);
          loadSavedState();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [savedState?.locked, countdownSec > 0, loadSavedState]);

  useEffect(() => {
    loadSavedState();
    if (typeof window !== 'undefined' && window.matchMedia) {
      setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  }, [loadSavedState]);

  // Game Timer
  useEffect(() => {
    if (screen !== 'playing' || paused) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [screen, paused]);

  // Letter-by-letter surprise message once gift envelope opens
  useEffect(() => {
    if (screen !== 'envelope' || !envOpen) return;
    setTypedCount(0);
    const timer = window.setInterval(() => {
      setTypedCount((prev) => {
        if (prev + 1 >= activeSurpriseMsg.length) {
          window.clearInterval(timer);
          return activeSurpriseMsg.length;
        }
        return prev + 1;
      });
    }, 32);
    return () => window.clearInterval(timer);
  }, [screen, envOpen, activeSurpriseMsg]);

  const startRound = (diff: Difficulty) => {
    setDifficulty(diff);
    setCards(buildSmartShuffledDeck(diff));
    setOpenIndices([]);
    setLockBoard(false);
    setMoves(0);
    setMatches(0);
    setElapsedSec(0);
    setPaused(false);
    setEnvOpen(false);
    setTypedCount(0);
    setCommentText('');
    setCommentSavedOk(false);
    setCommentError('');
    setIsNewBest(false);
    setScreen('playing');
  };

  const handleCardClick = (idx: number) => {
    if (screen !== 'playing' || paused || lockBoard) return;
    const card = cards[idx];
    if (!card || card.flipped || card.matched) return;
    if (openIndices.includes(idx) || openIndices.length >= 2) return;

    if (soundOn) soundRef.current?.flip();
    const updated = cards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    const nextOpen = [...openIndices, idx];
    setCards(updated);
    setOpenIndices(nextOpen);

    if (nextOpen.length === 2) {
      const [firstIdx, secondIdx] = nextOpen;
      const nextMoves = moves + 1;
      setMoves(nextMoves);

      if (updated[firstIdx].pairKey === updated[secondIdx].pairKey) {
        // MATCH!
        const matchedDeck = updated.map((c, i) =>
          i === firstIdx || i === secondIdx ? { ...c, matched: true, flipped: true } : c
        );
        const nextMatches = matches + 1;
        setCards(matchedDeck);
        setOpenIndices([]);
        setMatches(nextMatches);
        setMatchBurst((n) => n + 1);
        if (soundOn) soundRef.current?.match();

        if (nextMatches >= DIFF_CONFIG[difficulty].pairs) {
          // ALL PAIRS FOUND! Stop timer & persist record
          if (soundOn) soundRef.current?.win();
          const finalSec = Math.max(1, elapsedSec);
          fetch(`${apiBaseUrl}/special/memory-match/complete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ difficulty, moves: nextMoves, time_sec: finalSec }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d && d.state) {
                setSavedState(d.state);
                setIsNewBest(Boolean(d.is_new_best));
              }
            })
            .catch(() => {});

          window.setTimeout(() => setScreen('celebration'), 700);
        }
      } else {
        // MISMATCH — briefly reveal, then flip both smoothly back
        setLockBoard(true);
        if (soundOn) soundRef.current?.miss();
        window.setTimeout(() => {
          setCards((cur) =>
            cur.map((c, i) => (i === firstIdx || i === secondIdx ? { ...c, flipped: false } : c))
          );
          setOpenIndices([]);
          setLockBoard(false);
        }, 850);
      }
    }
  };

  return (
    <div className="mm-bg relative w-full min-h-[calc(100dvh-6rem)] overflow-x-hidden flex flex-col text-rose-50">
      {/* Locked "Coming Soon" teaser screen (until unlocked on request) */}
      {savedState?.locked ? (
        <div className="relative flex-1 min-h-[84dvh] w-full flex flex-col items-center justify-center px-4 py-12 overflow-hidden text-center">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 18 }, (_, i) => (
              <span
                key={i}
                className="hp-particle absolute bottom-[-6%] text-sm sm:text-base"
                style={{
                  left: `${5 + ((i * 41) % 90)}%`,
                  ['--hp-dur' as string]: `${10 + (i % 6) * 1.8}s`,
                  ['--hp-delay' as string]: `${(i * 0.65) % 8}s`,
                  ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 18}px`,
                }}
              >
                {i % 3 === 0 ? '✨' : i % 2 === 0 ? '💗' : '🧸'}
              </span>
            ))}
          </div>

          <div className="hp-stage-enter relative z-10 max-w-md w-full rounded-[2rem] border border-pink-200/35 bg-[#230e2b]/78 backdrop-blur-xl p-8 sm:p-10 shadow-[0_24px_80px_rgba(0,0,0,0.75)] space-y-5">
            <div className="mx-auto w-20 h-20 rounded-full bg-purple-400/20 border border-pink-200/45 flex items-center justify-center text-4xl shadow-[0_0_28px_rgba(244,114,182,0.38)]">
              🔒
            </div>
            <div className="space-y-2">
              <h1 className="special-serif text-2xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-pink-100 via-rose-100 to-purple-200">
                BUBU &amp; DUDU MEMORY MATCH 🧸
              </h1>
              <p className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-purple-500/25 border border-pink-200/40 text-pink-100 text-xs font-bold uppercase tracking-[0.2em]">
                ✨ Coming Soon
              </p>
            </div>
            <p className="special-serif italic text-sm sm:text-base text-pink-100/85 leading-relaxed">
              A cute matching game with Bubu &amp; Dudu is waiting for you here. Check back soon... ❤️
            </p>

            {/* Live countdown to unlock (Jan 2, 2027 • 7:00 AM IST) */}
            <div className="space-y-2.5 pt-1">
              <p className="text-[11px] uppercase tracking-[0.22em] text-amber-200/85 font-semibold">
                Opens Jan 2 • 7:00 AM IST ✨
              </p>
              <div className="grid grid-cols-3 gap-2.5 max-w-[280px] mx-auto">
                {[
                  { label: 'Hours', val: String(Math.floor(countdownSec / 3600)).padStart(2, '0') },
                  { label: 'Minutes', val: String(Math.floor((countdownSec % 3600) / 60)).padStart(2, '0') },
                  { label: 'Seconds', val: String(countdownSec % 60).padStart(2, '0') },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-2xl bg-gradient-to-b from-purple-500/25 to-pink-500/15 border border-pink-200/40 px-2 py-3 shadow-[0_0_20px_rgba(244,114,182,0.2)]"
                  >
                    <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-amber-100 leading-none">
                      {unit.val}
                    </p>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-pink-200/80 mt-1.5">
                      {unit.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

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
      ) : (
      <>
      {/* Persistent Top Control Bar */}
      <div className="fixed lg:sticky top-14 lg:top-0 z-40 w-full flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-[#1b0c22]/82 backdrop-blur-md border-b border-pink-200/20">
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
            Bubu &amp; Dudu Match 🧸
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
            onClick={() => setReducedMotion((m) => !m)}
            title="Toggle reduced motion"
            className="min-h-[34px] px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/15 border border-pink-200/20 text-pink-100 text-[11px] touch-manipulation"
          >
            {reducedMotion ? 'Still' : '3D'}
          </button>
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="min-h-[34px] min-w-[34px] rounded-full bg-white/8 hover:bg-white/15 border border-pink-200/25 text-pink-100 text-xs flex items-center justify-center touch-manipulation"
            aria-label={soundOn ? 'Mute sounds' : 'Enable sounds'}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>
      </div>

      {/* ================================================================
          1. OPENING SCREEN (Realistic 3D Bubu & Dudu Holding a Heart)
         ================================================================ */}
      {screen === 'intro' && (
        <div className="relative flex-1 min-h-[82dvh] flex flex-col items-center justify-center px-4 py-10 overflow-hidden text-center">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 18 }, (_, i) => (
              <span
                key={i}
                className="hp-particle absolute bottom-[-6%] text-sm sm:text-base"
                style={{
                  left: `${5 + ((i * 41) % 90)}%`,
                  ['--hp-dur' as string]: `${10 + (i % 6) * 1.8}s`,
                  ['--hp-delay' as string]: `${(i * 0.65) % 8}s`,
                  ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 18}px`,
                }}
              >
                {i % 3 === 0 ? '✨' : i % 2 === 0 ? '💗' : '🧸'}
              </span>
            ))}
          </div>

          <div className="relative z-10 max-w-md w-full rounded-[2rem] border border-pink-200/35 bg-[#230e2b]/75 backdrop-blur-xl p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col items-center gap-5">
            <div className="w-full max-w-[290px] aspect-[4/3] rounded-2xl overflow-hidden border border-pink-200/50 shadow-[0_14px_38px_rgba(244,114,182,0.35)]">
              <img
                src={heroBearImg}
                alt="Bubu and Dudu sitting together holding a glowing heart"
                className="w-full h-full object-cover select-none"
              />
            </div>

            <div className="space-y-2">
              <h1 className="special-serif text-2xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-pink-100 via-rose-100 to-purple-200 leading-tight">
                BUBU &amp; DUDU MEMORY MATCH 🧸
              </h1>
              <p className="special-serif italic text-sm sm:text-base text-pink-100/85">
                &ldquo;Let&apos;s see how well you remember! Find all our matching pairs. ❤️&rdquo;
              </p>
            </div>

            <button
              type="button"
              onClick={() => setScreen('setup')}
              className="hp-btn-magic w-full min-h-[52px] rounded-full text-sm sm:text-base font-bold tracking-[0.06em] text-white hover:scale-[1.03] active:scale-[0.97] transition-transform touch-manipulation"
            >
              LET&apos;S PLAY 💝
            </button>

            {allSavedHearts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAllHearts(true)}
                className="w-full min-h-[44px] rounded-full bg-pink-500/20 hover:bg-pink-500/30 border border-pink-200/45 text-pink-100 text-xs sm:text-sm font-semibold transition-colors touch-manipulation"
              >
                💗 View Saved Hearts ({allSavedHearts.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          2 & 4. HOW TO PLAY + DIFFICULTY SELECTION
         ================================================================ */}
      {screen === 'setup' && (
        <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 gap-6">
          <div className="max-w-xl w-full rounded-[2rem] border border-pink-200/35 bg-[#24102d]/82 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="text-center space-y-1.5">
              <h2 className="special-serif text-2xl sm:text-3xl font-bold text-pink-100">
                How to Play
              </h2>
              <ol className="text-left text-xs sm:text-sm text-pink-100/85 space-y-1.5 max-w-md mx-auto pt-2 list-decimal list-inside">
                <li>Tap any two cards to reveal their pictures.</li>
                <li>Remember the pictures and find their matching pair.</li>
                <li>If both cards match, they remain open.</li>
                <li>If they don&apos;t match, they flip back automatically.</li>
                <li>Find every matching pair to complete the game.</li>
              </ol>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] uppercase tracking-[0.2em] text-center text-pink-200/80 font-bold">
                Choose Difficulty
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => {
                  const cfg = DIFF_CONFIG[d];
                  const best = savedState?.best_scores[d];
                  const active = difficulty === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`rounded-2xl border p-3.5 text-center transition-all touch-manipulation ${
                        active
                          ? 'bg-pink-500/30 border-amber-200 shadow-[0_0_22px_rgba(244,114,182,0.4)] scale-[1.02]'
                          : 'bg-white/6 border-pink-200/20 hover:bg-white/12'
                      }`}
                    >
                      <p className="text-sm font-bold text-pink-50">{cfg.label}</p>
                      <p className="text-[11px] text-pink-100/75 mt-0.5">{cfg.desc}</p>
                      {best && (
                        <p className="text-[10px] text-amber-200/90 mt-1 font-semibold">
                          Best: {best.moves} moves • {formatTime(best.time_sec)}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => startRound(difficulty)}
              className="hp-btn-magic w-full min-h-[52px] rounded-full text-sm sm:text-base font-bold tracking-[0.06em] text-white hover:scale-[1.02] transition-transform touch-manipulation"
            >
              START GAME
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          3, 5, 6. LIVE 3D MEMORY CARD BOARD
         ================================================================ */}
      {screen === 'playing' && (
        <div className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col items-center gap-4">
          {/* Gameplay Info HUD */}
          <div className="w-full flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 text-xs sm:text-sm font-bold">
            <span className="px-3.5 py-1.5 rounded-full bg-white/10 border border-pink-200/30 text-pink-100">
              Moves: {moves}
            </span>
            <span className="px-3.5 py-1.5 rounded-full bg-pink-500/25 border border-pink-200/40 text-amber-100">
              Matches: {matches} / {totalPairs}
            </span>
            <span className="px-3.5 py-1.5 rounded-full bg-purple-500/25 border border-purple-200/35 text-pink-100">
              Timer: {formatTime(elapsedSec)}
            </span>
          </div>

          {/* Cute Match Sparkle Notification */}
          {matchBurst > 0 && (
            <div
              key={matchBurst}
              className="cmh-milestone pointer-events-none fixed top-24 left-1/2 z-40 px-4 py-1.5 rounded-full bg-rose-500/90 border border-amber-200/70 text-white text-xs font-bold shadow-xl whitespace-nowrap"
            >
              🧸 Sweet Match! 💕
            </div>
          )}

          {/* Responsive Card Grid */}
          <div
            className={`w-full grid ${DIFF_CONFIG[difficulty].cols} gap-2.5 sm:gap-3.5 ${
              difficulty === 'easy' ? 'max-w-xl' : 'max-w-2xl'
            }`}
          >
            {cards.map((card, idx) => {
              const showFront = card.flipped || card.matched;
              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleCardClick(idx)}
                  disabled={paused || card.matched}
                  aria-label={showFront ? card.title : 'Hidden memory card'}
                  className={`mm-card-scene relative aspect-[4/4.6] touch-manipulation ${
                    card.matched ? 'mm-card-matched' : ''
                  }`}
                >
                  <div
                    className={`mm-card-inner ${showFront ? 'is-flipped' : ''}`}
                    style={reducedMotion ? { transition: 'none' } : undefined}
                  >
                    {/* Card Back: Glossy Romantic Pink with Glowing Heart */}
                    <div className="mm-card-face mm-card-back flex items-center justify-center">
                      <div className="mm-gloss pointer-events-none absolute inset-0" />
                      <div className="relative z-10 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/20 border border-pink-100/50 flex items-center justify-center shadow-[0_0_18px_rgba(255,228,230,0.65)]">
                        <span className="text-xl sm:text-2xl">💖</span>
                      </div>
                    </div>

                    {/* Card Front: Cute Cohesive Bubu & Dudu Illustration */}
                    <div className={`mm-card-face mm-card-front bg-gradient-to-br ${card.bg} flex flex-col items-center justify-between p-1.5 sm:p-2`}>
                      <div className="w-full flex-1 flex items-center justify-center min-h-0">
                        <BubuDuduSceneArt sceneKey={card.pairKey} />
                      </div>
                      <span className="text-[9px] sm:text-[10px] font-bold text-[#4c1d3d] leading-tight truncate max-w-full pb-0.5">
                        {card.title}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {paused && (
            <div className="fixed inset-0 z-50 bg-black/68 backdrop-blur-sm flex flex-col items-center justify-center gap-4 p-4">
              <p className="special-serif text-2xl font-bold text-pink-100">Game Paused</p>
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="hp-btn-magic min-h-[48px] px-8 rounded-full text-white font-bold text-sm touch-manipulation"
              >
                Resume Game ❤️
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          7. COMPLETION CELEBRATION
         ================================================================ */}
      {screen === 'celebration' && (
        <div className="relative flex-1 min-h-[82dvh] flex flex-col items-center justify-center px-4 py-10 text-center gap-5 overflow-hidden">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 24 }, (_, i) => (
              <span
                key={i}
                className="hp-particle absolute bottom-[-6%] text-base sm:text-lg"
                style={{
                  left: `${5 + ((i * 37) % 90)}%`,
                  ['--hp-dur' as string]: `${8 + (i % 5) * 1.5}s`,
                  ['--hp-delay' as string]: `${(i * 0.45) % 6}s`,
                  ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 20}px`,
                }}
              >
                {i % 3 === 0 ? '✨' : i % 2 === 0 ? '❤️' : '💝'}
              </span>
            ))}
          </div>

          <div className="hp-stage-enter relative z-10 max-w-md w-full rounded-[2rem] border border-amber-200/45 bg-[#24102d]/85 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="mx-auto w-full max-w-[260px] aspect-[4/3] rounded-2xl overflow-hidden border border-pink-200/55 shadow-[0_0_32px_rgba(244,114,182,0.5)]">
              <img
                src={heroBearImg}
                alt="Bubu and Dudu celebrating together"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-2">
              <h2 className="special-serif text-2xl sm:text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-100 to-rose-200">
                YOU FOUND ALL OUR MATCHES! ❤️
              </h2>
              <p className="special-serif italic text-xs sm:text-sm text-pink-100/90">
                &ldquo;Just like these matching pairs, some little things are meant to stay together. 🥹&rdquo;
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-white/8 border border-pink-200/25 p-2.5">
                <p className="text-pink-200/70">Difficulty</p>
                <p className="font-bold text-amber-100">{DIFF_CONFIG[difficulty].label}</p>
              </div>
              <div className="rounded-xl bg-white/8 border border-pink-200/25 p-2.5">
                <p className="text-pink-200/70">Matching Pairs</p>
                <p className="font-bold text-amber-100">{totalPairs} / {totalPairs}</p>
              </div>
              <div className="rounded-xl bg-white/8 border border-pink-200/25 p-2.5">
                <p className="text-pink-200/70">Total Moves</p>
                <p className="font-bold text-amber-100">{moves} {isNewBest ? '🏆' : ''}</p>
              </div>
              <div className="rounded-xl bg-white/8 border border-pink-200/25 p-2.5">
                <p className="text-pink-200/70">Completion Time</p>
                <p className="font-bold text-amber-100">{formatTime(elapsedSec)}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setEnvOpen(false);
                setScreen('envelope');
              }}
              className="hp-btn-magic w-full min-h-[50px] rounded-full text-sm font-bold text-white touch-manipulation"
            >
              Open Your Gift Envelope 💌
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          8 & 9. 3D GIFT ENVELOPE + EXACT SURPRISE MESSAGE + FINAL BUTTONS
         ================================================================ */}
      {screen === 'envelope' && (
        <div className="relative flex-1 min-h-[82dvh] flex flex-col items-center justify-center px-4 py-10 text-center gap-6">
          {/* Interactive 3D Gift Envelope */}
          <button
            type="button"
            onClick={() => setEnvOpen(true)}
            className="relative w-64 h-44 sm:w-80 sm:h-52 cursor-pointer touch-manipulation"
            style={{ perspective: '900px' }}
            aria-label="Tap to open your gift envelope"
          >
            {/* Envelope Body */}
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-rose-300 via-pink-400 to-rose-600 border-2 border-amber-200/75 shadow-[0_24px_60px_rgba(0,0,0,0.65),0_0_40px_rgba(244,114,182,0.45)] flex items-center justify-center">
              <span className="text-4xl hp-heartbeat">{envOpen ? '💌' : '💝'}</span>
            </div>
            {/* Triangular Envelope Flap */}
            <div
              className={`mm-env-flap ${envOpen ? 'is-open' : ''} absolute inset-x-0 top-0 h-[56%]`}
              style={{ clipPath: 'polygon(0 0, 100% 0, 50% 100%)' }}
            >
              <div className="w-full h-full bg-gradient-to-b from-pink-200 to-rose-400 border-b border-amber-200/60" />
            </div>
          </button>

          {!envOpen ? (
            <p className="special-serif italic text-sm text-pink-100/85 animate-pulse">
              Tap the gift envelope to open... ❤️
            </p>
          ) : (
            <div className="hp-stage-enter max-w-lg w-full rounded-[2rem] border border-amber-200/45 bg-[#24102d]/88 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-5">
              <p className="special-script text-2xl sm:text-3xl text-rose-50 whitespace-pre-line break-words leading-relaxed min-h-[150px]">
                {activeSurpriseMsg.slice(0, typedCount)}
              </p>

              {revealDone && (
                <div className="hp-stage-enter pt-4 border-t border-pink-200/20 text-left space-y-3">
                  <label className="block text-xs sm:text-sm font-semibold text-pink-100/90 text-center">
                    Leave your comment here... ❤️
                  </label>
                  <textarea
                    rows={3}
                    value={commentText}
                    onChange={(e) => {
                      setCommentText(e.target.value);
                      if (commentError) setCommentError('');
                      if (commentSavedOk) setCommentSavedOk(false);
                    }}
                    maxLength={2000}
                    placeholder="Type what you feel here... ❤️"
                    className="w-full rounded-2xl bg-white/10 border border-pink-200/35 focus:border-amber-200/75 focus:outline-none px-4 py-3 text-sm sm:text-base text-rose-50 placeholder-pink-200/50 resize-none"
                  />
                  {commentError && (
                    <p className="text-xs text-rose-300 text-center">{commentError}</p>
                  )}
                  {commentSavedOk && (
                    <p className="text-xs text-emerald-200 text-center">
                      Saved inside a glowing heart forever! 💝
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={commentSaving || !commentText.trim()}
                    onClick={async () => {
                      const trimmed = commentText.trim();
                      if (!trimmed) {
                        setCommentError('Please write something first.');
                        return;
                      }
                      setCommentSaving(true);
                      setCommentError('');
                      setCommentSavedOk(false);
                      try {
                        const res = await fetch(`${apiBaseUrl}/special/memory-match/comment`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ difficulty, text: trimmed }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok || !data.ok) {
                          setCommentError(data.detail || 'Could not save comment. Please try again.');
                        } else {
                          if (data.state) setSavedState({ ...data.state, locked: false });
                          setCommentText('');
                          setCommentSavedOk(true);
                          if (soundOn) soundRef.current?.match();
                          if (data.comment) {
                            setActiveHeart({
                              id: data.comment.id,
                              text: data.comment.text,
                              saved_at: data.comment.saved_at || null,
                              difficulty,
                            });
                          }
                        }
                      } catch {
                        setCommentError('Network error. Please try again.');
                      } finally {
                        setCommentSaving(false);
                      }
                    }}
                    className="hp-btn-magic w-full min-h-[46px] rounded-full text-xs sm:text-sm font-bold text-white disabled:opacity-50 touch-manipulation"
                  >
                    {commentSaving ? 'Saving...' : 'Save Inside a Heart 💝'}
                  </button>

                  {savedComments.length > 0 && (
                    <div className="space-y-3 pt-2">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-amber-200/80 text-center">
                        Your Saved Hearts 💞 (tap a heart to open)
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3 py-1">
                        {savedComments.map((c, idx) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setActiveHeart({ ...c, difficulty })}
                            className="mm-heart-chip relative w-20 h-[74px] flex items-center justify-center cursor-pointer touch-manipulation"
                            style={{ animationDelay: `${(idx % 5) * 0.35}s` }}
                            aria-label="Open saved heart message"
                          >
                            <svg viewBox="0 0 120 110" className="absolute inset-0 w-full h-full">
                              <defs>
                                <linearGradient id={`mmh-${c.id}`} x1="0" y1="0" x2="1" y2="1">
                                  <stop offset="0%" stopColor="#fbcfe8" />
                                  <stop offset="45%" stopColor="#f472b6" />
                                  <stop offset="100%" stopColor="#be185d" />
                                </linearGradient>
                              </defs>
                              <path
                                d="M60 100 C20 74 4 50 4 30 C4 14 17 4 32 4 C44 4 54 11 60 22 C66 11 76 4 88 4 C103 4 116 14 116 30 C116 50 100 74 60 100 Z"
                                fill={`url(#mmh-${c.id})`}
                                stroke="#fde68a"
                                strokeWidth="2.5"
                              />
                            </svg>
                            <span className="relative z-10 text-[10px] font-bold text-white leading-tight px-2.5 text-center line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
                              {c.text.length > 18 ? `${c.text.slice(0, 16)}…` : c.text}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 border-t border-pink-200/20">
                <button
                  type="button"
                  onClick={() => startRound(difficulty)}
                  className="hp-btn-magic min-h-[44px] px-5 rounded-full text-white text-xs sm:text-sm font-bold touch-manipulation"
                >
                  PLAY AGAIN ❤️
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('setup')}
                  className="min-h-[44px] px-5 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/35 text-pink-50 text-xs sm:text-sm font-bold touch-manipulation"
                >
                  CHANGE DIFFICULTY
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('intro')}
                  className="min-h-[44px] px-5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/35 text-amber-100 text-xs sm:text-sm font-bold touch-manipulation"
                >
                  BACK TO OUR ARCADE
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {/* Saved Hearts Gallery Overlay (across Easy / Medium / Hard) */}
      {showAllHearts && (
        <div
          className="fixed inset-0 z-50 bg-black/72 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowAllHearts(false)}
        >
          <div
            className="hp-stage-enter max-w-lg w-full rounded-[2rem] border border-pink-200/40 bg-[#24102d]/95 p-6 sm:p-7 shadow-2xl space-y-4 max-h-[85dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="special-serif text-xl sm:text-2xl font-bold text-pink-100">
                Your Saved Hearts 💞
              </h3>
              <button
                type="button"
                onClick={() => setShowAllHearts(false)}
                className="min-h-[34px] px-3 rounded-full bg-white/10 hover:bg-white/20 border border-pink-200/30 text-pink-100 text-xs font-bold touch-manipulation"
              >
                Close ✕
              </button>
            </div>
            <p className="text-xs text-pink-200/80">
              Tap any glowing heart to open and read your saved message. ❤️
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 overflow-y-auto py-3">
              {allSavedHearts.map((c, idx) => (
                <button
                  key={`${c.difficulty}-${c.id}`}
                  type="button"
                  onClick={() => setActiveHeart(c)}
                  className="mm-heart-chip relative w-24 h-[88px] flex flex-col items-center justify-center cursor-pointer touch-manipulation"
                  style={{ animationDelay: `${(idx % 6) * 0.3}s` }}
                  aria-label="Open saved heart message"
                >
                  <svg viewBox="0 0 120 110" className="absolute inset-0 w-full h-full">
                    <defs>
                      <linearGradient id={`mmhg-${c.id}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fbcfe8" />
                        <stop offset="45%" stopColor="#f472b6" />
                        <stop offset="100%" stopColor="#be185d" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M60 100 C20 74 4 50 4 30 C4 14 17 4 32 4 C44 4 54 11 60 22 C66 11 76 4 88 4 C103 4 116 14 116 30 C116 50 100 74 60 100 Z"
                      fill={`url(#mmhg-${c.id})`}
                      stroke="#fde68a"
                      strokeWidth="2.5"
                    />
                  </svg>
                  <span className="relative z-10 text-[9px] uppercase tracking-wider text-amber-100/95 font-bold -mt-1">
                    {c.difficulty}
                  </span>
                  <span className="relative z-10 text-[10px] font-semibold text-white leading-tight px-3 text-center line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                    {c.text.length > 20 ? `${c.text.slice(0, 18)}…` : c.text}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Big Expanded Glowing Heart Modal */}
      {activeHeart && (
        <div
          className="fixed inset-0 z-[60] bg-black/78 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveHeart(null)}
        >
          <div
            className="hp-stage-enter relative flex flex-col items-center justify-center gap-4 w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mm-heart-big relative w-[310px] h-[284px] sm:w-[390px] sm:h-[358px] flex items-center justify-center">
              <svg viewBox="0 0 260 238" className="absolute inset-0 w-full h-full">
                <defs>
                  <radialGradient id="mmHeartBigGrad" cx="35%" cy="28%" r="78%">
                    <stop offset="0%" stopColor="#fda4af" />
                    <stop offset="42%" stopColor="#ec4899" />
                    <stop offset="82%" stopColor="#be185d" />
                    <stop offset="100%" stopColor="#831843" />
                  </radialGradient>
                </defs>
                <path
                  d="M130 220 C42 162 8 108 8 64 C8 28 36 8 68 8 C94 8 117 24 130 48 C143 24 166 8 192 8 C224 8 252 28 252 64 C252 108 218 162 130 220 Z"
                  fill="url(#mmHeartBigGrad)"
                  stroke="#fde68a"
                  strokeWidth="4"
                />
                <path
                  d="M44 58 C44 36 58 24 76 24"
                  fill="none"
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
              <div className="relative z-10 w-[68%] max-h-[54%] overflow-y-auto px-2 text-center -mt-4 flex flex-col items-center justify-center gap-1.5">
                <span className="text-[10px] uppercase tracking-[0.2em] text-amber-100/90 font-bold">
                  {DIFF_CONFIG[activeHeart.difficulty].label} ❤️
                </span>
                <p className="special-script text-xl sm:text-2xl text-white whitespace-pre-wrap break-words leading-snug drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
                  {activeHeart.text}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveHeart(null)}
              className="min-h-[42px] px-6 rounded-full bg-white/15 hover:bg-white/25 border border-amber-200/50 text-amber-100 text-xs sm:text-sm font-bold touch-manipulation"
            >
              Close Heart 💝
            </button>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
