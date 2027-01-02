import React, { useState, useEffect, useRef, useCallback } from 'react';

export interface TimeCapsuleProps {
  apiBaseUrl: string;
  onBackToSpecial?: () => void;
}

type Stage = 'intro' | 'opening' | 'envelopes' | 'finale' | 'reply';
type OpenLetter = null | 'memory1' | 'memory2';

interface TimeCapsuleState {
  locked?: boolean;
  capsule_opened: boolean;
  memory1_opened: boolean;
  memory2_opened: boolean;
  both_memories_opened: boolean;
  final_animation_seen: boolean;
  has_replies: boolean;
  reply_count: number;
  max_reply_len: number;
}

const MEMORY_01_PARAGRAPHS = [
  'Neenu eppovume solluva la, "Helmet pottu drive pannu" nu. Unmaiya sollanumna, nee sonna piragu helmet pottu dhaan drive pannanum-nu enakkum thonum. Aanaal sila nerangalil adhai correct-ah follow panna mudiyama poidudhu.',
  'Uncle ketta kooda idha pathi sonnadhu illanu solli iruka. Aana neenu en kitta mattum idha solli Iruka',
  'Neenu en mela kaattura indha akkarai enakku romba special. Adhanaala nee solradha verum vaarthaiyaaga eduthukkaama, unakkaaga adhai kandippa follow panna try pannuren.',
];

const MEMORY_02_TEXT =
  'Neenu en kitta ketta ore oru vishayam dhaan, "Namma chai-la coffee drink pannalama?" nu. Adha mattum dhaan en kitta ketta irukka.\n\n' +
  'Oru naal Dairy Milk saapdanum pola irukku, aana shop-la illa-nu sonnaai. Appo naan dhaan, "Naan vaangittu varattuma?" nu ketten. Adhukku nee "Seri, vaangittu vaa" nu sonnaai.\n\n\n' +
  'Naan romba time-ah solli irukken. Edhu venumnaalum  en kitta kelu. Again solluren, unakku edhu venumnaalum en kitta kelu. ';

function createCapsuleSound() {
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
  const playTone = (freq: number, delay: number, dur: number, vol = 0.04, type: OscillatorType = 'sine') => {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  };
  return {
    unlock: () => {
      playTone(392, 0, 0.24, 0.04, 'triangle');
      playTone(523.25, 0.14, 0.35, 0.045, 'sine');
      playTone(659.25, 0.32, 0.55, 0.04, 'sine');
      playTone(783.99, 0.52, 0.8, 0.038, 'sine');
    },
    paper: () => {
      playTone(280, 0, 0.18, 0.025, 'triangle');
      playTone(440, 0.08, 0.28, 0.025, 'sine');
    },
    heart: () => {
      playTone(523.25, 0, 0.4, 0.04, 'sine');
      playTone(659.25, 0.12, 0.45, 0.04, 'sine');
      playTone(783.99, 0.24, 0.6, 0.042, 'sine');
      playTone(1046.5, 0.42, 0.9, 0.035, 'sine');
    },
  };
}

function GoldenHeartCanvas({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = Math.min(window.innerWidth - 32, 340);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2 + 6;
    const scale = size * 0.0245;

    const count = 96;
    const particles = Array.from({ length: count }, (_, i) => {
      const t = (Math.PI * 2 * i) / count;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      const angle = Math.random() * Math.PI * 2;
      const radius = size * (0.42 + Math.random() * 0.25);
      return {
        sx: cx + Math.cos(angle) * radius,
        sy: cy + Math.sin(angle) * radius,
        tx: cx + hx * scale,
        ty: cy + hy * scale,
        r: 1.5 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
      };
    });

    const start = performance.now();
    let raf = 0;

    const draw = (now: number) => {
      const elapsed = (now - start) / 1000;
      const p = Math.min(1, elapsed / 2.2);
      const ease = 1 - Math.pow(1 - p, 3);
      const pulse = p >= 1 ? 1 + Math.sin(elapsed * 2.8) * 0.035 : 1;

      ctx.clearRect(0, 0, size, size);

      // Soft central golden radial glow
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.44);
      glow.addColorStop(0, `rgba(253, 214, 128, ${0.32 * ease})`);
      glow.addColorStop(0.5, `rgba(212, 138, 52, ${0.14 * ease})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const x = pt.sx + (pt.tx - pt.sx) * ease;
        const y = pt.sy + (pt.ty - pt.sy) * ease;
        const px = cx + (x - cx) * pulse;
        const py = cy + (y - cy) * pulse;
        const alpha = 0.55 + 0.45 * Math.sin(elapsed * 4 + pt.phase);

        ctx.beginPath();
        ctx.arc(px, py, pt.r, 0, Math.PI * 2);
        ctx.fillStyle = i % 5 === 0 ? `rgba(255, 214, 224, ${alpha})` : `rgba(252, 211, 120, ${alpha})`;
        ctx.shadowColor = 'rgba(251, 191, 36, 0.9)';
        ctx.shadowBlur = 10;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return <canvas ref={canvasRef} className="mx-auto block pointer-events-none" aria-hidden="true" />;
}

export default function TimeCapsule({ apiBaseUrl, onBackToSpecial }: TimeCapsuleProps) {
  const [stage, setStage] = useState<Stage>('intro');
  const [locked, setLocked] = useState<boolean>(true);
  const [openLetter, setOpenLetter] = useState<OpenLetter>(null);
  const [mem1Done, setMem1Done] = useState<boolean>(false);
  const [mem2Done, setMem2Done] = useState<boolean>(false);
  const [capsuleOpened, setCapsuleOpened] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [tilt, setTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [replyText, setReplyText] = useState<string>('');
  const [replySending, setReplySending] = useState<boolean>(false);
  const [replyError, setReplyError] = useState<string>('');
  const [replySaved, setReplySaved] = useState<boolean>(false);
  const [replyCount, setReplyCount] = useState<number>(0);
  const [finaleTriggeredOnce, setFinaleTriggeredOnce] = useState<boolean>(false);

  const soundRef = useRef<ReturnType<typeof createCapsuleSound> | null>(null);
  if (!soundRef.current && typeof window !== 'undefined') soundRef.current = createCapsuleSound();

  const mediaBase = `${apiBaseUrl.replace(/\/+$/, '')}/special/time-capsule/media`;
  const roomImg = `${mediaBase}/tc_antique_room.jpg`;
  const capsuleImg = `${mediaBase}/tc_capsule_box.jpg`;
  const helmetImg = `${mediaBase}/tc_helmet.jpg`;
  const coffeeImg = `${mediaBase}/tc_coffee_choc.jpg`;
  const MAX_LEN = 2000;

  const loadState = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/special/time-capsule/state`);
      if (res.ok) {
        const d: TimeCapsuleState = await res.json();
        setLocked(Boolean(d.locked));
        setCapsuleOpened(Boolean(d.capsule_opened));
        setMem1Done(Boolean(d.memory1_opened));
        setMem2Done(Boolean(d.memory2_opened));
        setReplyCount(Number(d.reply_count || 0));
      }
    } catch {}
  }, [apiBaseUrl]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const recordDiscovery = useCallback(
    async (target: 'capsule' | 'memory1' | 'memory2' | 'final') => {
      try {
        const res = await fetch(`${apiBaseUrl}/special/time-capsule/discover`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.state) {
            setCapsuleOpened(Boolean(data.state.capsule_opened));
            setMem1Done(Boolean(data.state.memory1_opened));
            setMem2Done(Boolean(data.state.memory2_opened));
            setReplyCount(Number(data.state.reply_count || 0));
          }
        }
      } catch {}
    },
    [apiBaseUrl]
  );

  const handleOpenCapsule = () => {
    if (stage !== 'intro') return;
    setStage('opening');
    if (soundOn) soundRef.current?.unlock();
    recordDiscovery('capsule');
    window.setTimeout(() => {
      setCapsuleOpened(true);
      setStage('envelopes');
    }, 2000);
  };

  const handleOpenMemory = (which: 'memory1' | 'memory2') => {
    if (soundOn) soundRef.current?.paper();
    setOpenLetter(which);
    if (which === 'memory1') {
      setMem1Done(true);
      recordDiscovery('memory1');
    } else {
      setMem2Done(true);
      recordDiscovery('memory2');
    }
  };

  const handleCloseLetter = () => {
    setOpenLetter(null);
    if (mem1Done && mem2Done && !finaleTriggeredOnce) {
      setFinaleTriggeredOnce(true);
      if (soundOn) soundRef.current?.heart();
      recordDiscovery('final');
      setStage('finale');
    }
  };

  const handleSendReply = async () => {
    if (!replyText.trim()) {
      setReplyError('Please write your reply before sending. ❤️');
      return;
    }
    if (replyText.length > MAX_LEN) {
      setReplyError(`Maximum ${MAX_LEN} characters allowed.`);
      return;
    }
    setReplySending(true);
    setReplyError('');
    setReplySaved(false);
    try {
      const res = await fetch(`${apiBaseUrl}/special/time-capsule/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: replyText }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setReplyError(data.detail || 'Could not save your reply. Please try again.');
      } else {
        setReplySaved(true);
        setReplyText('');
        if (soundOn) soundRef.current?.heart();
        if (data.state) setReplyCount(Number(data.state.reply_count || 0));
        else setReplyCount((c) => c + 1);
      }
    } catch {
      setReplyError('Network error while saving your reply. Please try again.');
    } finally {
      setReplySending(false);
    }
  };

  const handleTiltMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientY - rect.top) / rect.height - 0.5) * -10;
    const ry = ((e.clientX - rect.left) / rect.width - 0.5) * 12;
    setTilt({ x: rx, y: ry });
  };

  return (
    <div className="tc-stage relative w-full min-h-[calc(100dvh-6rem)] overflow-x-hidden flex flex-col text-amber-50">
      {/* Photorealistic Antique Study Room Background */}
      <div
        className="pointer-events-none fixed lg:absolute inset-0 bg-cover bg-center scale-[1.03] opacity-55"
        style={{ backgroundImage: `url(${roomImg})` }}
      />
      <div className="pointer-events-none fixed lg:absolute inset-0 bg-gradient-to-b from-[#0b0604]/80 via-[#120a07]/62 to-[#090503]/92" />
      <div
        className="tc-candle-flicker pointer-events-none fixed lg:absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 22% 48%, rgba(245, 166, 66, 0.24), transparent 36%), radial-gradient(circle at 78% 48%, rgba(245, 166, 66, 0.22), transparent 36%), radial-gradient(circle at 50% 60%, rgba(217, 154, 62, 0.16), transparent 44%)',
        }}
      />

      {/* Floating Golden Particles */}
      <div className="pointer-events-none fixed lg:absolute inset-0 overflow-hidden z-[1]">
        {Array.from({ length: 22 }, (_, i) => (
          <span
            key={i}
            className="tc-dust absolute bottom-[6%] rounded-full bg-amber-200/90 shadow-[0_0_10px_rgba(251,191,36,0.9)]"
            style={{
              left: `${4 + ((i * 37) % 92)}%`,
              width: `${2 + (i % 3)}px`,
              height: `${2 + (i % 3)}px`,
              ['--tc-dur' as string]: `${7 + (i % 6) * 1.4}s`,
              ['--tc-delay' as string]: `${(i * 0.55) % 7}s`,
              ['--tc-dx' as string]: `${(i % 2 === 0 ? 1 : -1) * (14 + (i % 5) * 6)}px`,
            }}
          />
        ))}
      </div>

      {/* Top Navigation Bar */}
      <div className="sticky top-0 z-30 w-full flex items-center justify-between gap-2 px-3 sm:px-6 py-2.5 bg-[#120a07]/82 backdrop-blur-md border-b border-amber-300/20">
        <div className="flex items-center gap-2 min-w-0">
          {onBackToSpecial && (
            <button
              type="button"
              onClick={onBackToSpecial}
              className="min-h-[34px] px-3 py-1 rounded-full bg-amber-200/10 hover:bg-amber-200/20 border border-amber-200/30 text-amber-100 text-xs font-semibold whitespace-nowrap touch-manipulation"
            >
              ← Special
            </button>
          )}
          <span className="text-xs sm:text-sm font-semibold text-amber-100 truncate">
            Mysterious Time Capsule 💝
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {stage !== 'intro' && stage !== 'opening' && (
            <button
              type="button"
              onClick={() => {
                setOpenLetter(null);
                setStage('envelopes');
              }}
              className="min-h-[34px] px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-200/35 text-amber-100 text-[11px] font-semibold touch-manipulation"
            >
              Envelopes
            </button>
          )}
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            aria-label={soundOn ? 'Mute sound' : 'Enable sound'}
            className="min-h-[34px] min-w-[34px] rounded-full bg-white/8 hover:bg-white/15 border border-amber-200/25 text-amber-100 text-xs flex items-center justify-center touch-manipulation"
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col items-center justify-center">
        {locked ? (
          <div className="max-w-md w-full rounded-[2rem] border border-amber-200/40 bg-[#1a0f0a]/82 backdrop-blur-xl p-8 sm:p-10 shadow-[0_28px_80px_rgba(0,0,0,0.82)] text-center space-y-5">
            <div className="mx-auto w-20 h-20 rounded-full bg-amber-500/20 border border-amber-200/45 flex items-center justify-center text-4xl shadow-[0_0_28px_rgba(245,182,74,0.4)]">
              🔒
            </div>
            <div className="space-y-2">
              <h1 className="special-serif text-2xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-yellow-200 to-amber-300">
                Mysterious Time Capsule 💝
              </h1>
              <p className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-amber-500/20 border border-amber-200/45 text-amber-100 text-xs font-bold uppercase tracking-[0.2em]">
                ✨ Coming Soon
              </p>
            </div>
            <p className="special-serif italic text-sm sm:text-base text-amber-100/85 leading-relaxed">
              Two precious memories are resting safely inside this antique capsule. Check back soon... ❤️
            </p>
            {onBackToSpecial && (
              <button
                type="button"
                onClick={onBackToSpecial}
                className="min-h-[44px] px-6 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/35 text-amber-100 text-xs sm:text-sm font-semibold transition-colors touch-manipulation"
              >
                ← Back to Special Collection
              </button>
            )}
          </div>
        ) : (
        <>
        {/* 1 & 2. MYSTERIOUS OPENING & ANTIQUE 3D CAPSULE */}
        {(stage === 'intro' || stage === 'opening') && (
          <div className="w-full max-w-xl flex flex-col items-center text-center gap-6">
            <div className="space-y-3">
              <p className="text-[11px] uppercase tracking-[0.26em] text-amber-300/80 font-semibold">
                Discover the Mysterious Time Capsule
              </p>
              <h1 className="special-serif text-3xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-yellow-200 to-amber-300 leading-tight drop-shadow-[0_4px_20px_rgba(245,182,74,0.35)]">
                Something special is waiting for you... 💝
              </h1>
              <p className="special-serif italic text-sm sm:text-lg text-amber-100/85 leading-relaxed max-w-md mx-auto">
                Some memories are too precious to leave behind. So, I kept two of them here for you.
              </p>
            </div>

            {/* Interactive 3D Antique Capsule */}
            <div className="tc-capsule-wrap relative w-full max-w-[400px] mx-auto">
              {stage === 'opening' && (
                <div
                  className="tc-light-beam pointer-events-none absolute -inset-8 rounded-full"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(255,226,153,0.85) 0%, rgba(232,163,62,0.4) 38%, transparent 72%)',
                  }}
                />
              )}
              <button
                type="button"
                onClick={handleOpenCapsule}
                onMouseMove={handleTiltMove}
                onMouseLeave={() => setTilt({ x: 0, y: 0 })}
                className={`tc-capsule-card relative w-full aspect-[4/3] rounded-[1.75rem] overflow-hidden border-2 border-amber-300/55 bg-[#1a0f0a] shadow-[0_28px_75px_rgba(0,0,0,0.85),0_0_32px_rgba(212,155,60,0.28)] cursor-pointer touch-manipulation ${
                  stage === 'opening' ? 'tc-capsule-zoom' : 'tc-float-soft'
                }`}
                style={
                  stage === 'intro'
                    ? { transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }
                    : undefined
                }
                aria-label="Unlock the antique time capsule"
              >
                <img
                  src={capsuleImg}
                  alt="Antique polished wood and bronze time capsule with heart-shaped lock"
                  className="w-full h-full object-cover select-none"
                />
                {/* Metallic Specular Sheen */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-amber-100/10 to-amber-50/15" />

                {/* Heart Lock Glow Ring */}
                <div
                  className={`pointer-events-none absolute left-1/2 top-[60%] -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full transition-all duration-700 ${
                    stage === 'opening'
                      ? 'bg-amber-200/70 scale-[2.4] opacity-0'
                      : 'bg-amber-300/20 shadow-[0_0_30px_rgba(251,191,36,0.75)] animate-pulse'
                  }`}
                />
              </button>
            </div>

            {stage === 'intro' ? (
              <div className="flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={handleOpenCapsule}
                  className="min-h-[50px] px-8 rounded-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 text-[#221206] text-sm sm:text-base font-extrabold tracking-[0.04em] shadow-[0_12px_36px_rgba(245,182,74,0.45)] hover:scale-[1.03] active:scale-[0.97] transition-transform touch-manipulation"
                >
                  Unlock the Time Capsule 🔑
                </button>
                {capsuleOpened && (
                  <button
                    type="button"
                    onClick={() => setStage('envelopes')}
                    className="text-xs text-amber-200/80 hover:text-amber-100 underline underline-offset-4 touch-manipulation"
                  >
                    Go straight to the two sealed envelopes →
                  </button>
                )}
              </div>
            ) : (
              <p className="special-serif italic text-base sm:text-lg text-amber-200 animate-pulse">
                Unlocking the heart lock... golden light emerges ✨
              </p>
            )}
          </div>
        )}

        {/* 3 & 4. TWO SEALED VINTAGE ENVELOPES */}
        {stage === 'envelopes' && (
          <div className="w-full max-w-3xl flex flex-col items-center text-center gap-7">
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-[0.24em] text-amber-300/80 font-semibold">
                {mem1Done && mem2Done ? 'Both Memories Discovered' : 'Two Sealed Envelopes'}
              </p>
              <h2 className="special-serif text-2xl sm:text-4xl font-bold text-amber-100 leading-tight">
                Two little memories, kept safely here... ❤️
              </h2>
              <p className="text-xs sm:text-sm text-amber-100/75">
                Tap each sealed envelope to unfold its letter. You can reopen either memory anytime.
              </p>
            </div>

            <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Envelope 01 */}
              <div className="tc-env-rise tc-env-paper relative rounded-[1.5rem] border border-amber-700/35 p-5 sm:p-6 text-left text-[#3a2414] flex flex-col justify-between gap-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] font-bold text-amber-800/80">
                      {mem1Done ? '✓ Opened' : 'Sealed'}
                    </span>
                    <h3 className="special-serif text-xl sm:text-2xl font-bold text-[#2f1c0e] leading-snug">
                      Memory 01 – Un Akarai Enakku Special
                    </h3>
                  </div>
                  <div className="tc-wax-seal w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-lg">
                    ❤️
                  </div>
                </div>

                <div className="flex items-center gap-3.5">
                  <div className="w-20 h-20 rounded-xl overflow-hidden border border-amber-800/30 shadow-md shrink-0">
                    <img src={helmetImg} alt="Vintage motorcycle helmet" className="w-full h-full object-cover" />
                  </div>
                  <p className="special-serif italic text-xs sm:text-sm text-[#5c3d24] leading-relaxed">
                    A cream vintage letter sealed with golden wax and a quiet reminder of your care.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenMemory('memory1')}
                  className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#5a3519] via-[#7c4b23] to-[#5a3519] text-amber-50 text-xs sm:text-sm font-bold shadow-lg hover:brightness-110 active:scale-[0.98] transition-all touch-manipulation"
                >
                  {mem1Done ? 'Reopen Memory 01 💌' : 'Discover This Memory 💌'}
                </button>
              </div>

              {/* Envelope 02 */}
              <div
                className="tc-env-rise tc-env-paper relative rounded-[1.5rem] border border-amber-700/35 p-5 sm:p-6 text-left text-[#3a2414] flex flex-col justify-between gap-5"
                style={{ animationDelay: '0.16s' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] font-bold text-amber-800/80">
                      {mem2Done ? '✓ Opened' : 'Sealed'}
                    </span>
                    <h3 className="special-serif text-xl sm:text-2xl font-bold text-[#2f1c0e] leading-snug">
                      Memory 02 – Oru Chinna Request
                    </h3>
                  </div>
                  <div className="tc-wax-seal w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-lg">
                    💝
                  </div>
                </div>

                <div className="flex items-center gap-3.5">
                  <div className="w-20 h-20 rounded-xl overflow-hidden border border-amber-800/30 shadow-md shrink-0">
                    <img src={coffeeImg} alt="Warm coffee cup and chocolate" className="w-full h-full object-cover" />
                  </div>
                  <p className="special-serif italic text-xs sm:text-sm text-[#5c3d24] leading-relaxed">
                    A warm coffee &amp; chocolate memory kept safely with a little golden wax seal.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenMemory('memory2')}
                  className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#5a3519] via-[#7c4b23] to-[#5a3519] text-amber-50 text-xs sm:text-sm font-bold shadow-lg hover:brightness-110 active:scale-[0.98] transition-all touch-manipulation"
                >
                  {mem2Done ? 'Reopen Memory 02 💝' : 'Discover This Memory 💝'}
                </button>
              </div>
            </div>

            {mem1Done && mem2Done && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (soundOn) soundRef.current?.heart();
                    setStage('finale');
                  }}
                  className="min-h-[48px] px-7 rounded-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 text-[#221206] text-xs sm:text-sm font-extrabold shadow-[0_12px_32px_rgba(245,182,74,0.45)] hover:scale-[1.02] transition-transform touch-manipulation"
                >
                  Continue to the Golden Heart ✨
                </button>
                <button
                  type="button"
                  onClick={() => setStage('reply')}
                  className="min-h-[48px] px-6 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/40 text-amber-100 text-xs sm:text-sm font-semibold touch-manipulation"
                >
                  {replyCount > 0 ? `Write Another Reply (${replyCount} saved)` : 'Go to Reply Box ❤️'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* 6. FINAL ANIMATION — GOLDEN PARTICLES FORM ONE GLOWING HEART */}
        {stage === 'finale' && (
          <div className="w-full max-w-xl flex flex-col items-center text-center gap-5">
            <div className="tc-env-return pointer-events-none flex items-center gap-3 text-xs text-amber-200/75">
              <span>✉️ Memory 01</span>
              <span>•</span>
              <span>✉️ Memory 02</span>
            </div>

            <GoldenHeartCanvas active={true} />

            <div className="space-y-3 -mt-2">
              <h2 className="special-serif text-2xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-yellow-200 to-rose-200 leading-snug">
                Chinna chinna moments dhaan... aana enakku romba special. ❤️
              </h2>
              <p className="special-serif italic text-base sm:text-xl text-amber-100/90">
                Thank you for opening these two little memories. 🥹
              </p>
            </div>

            <button
              type="button"
              onClick={() => setStage('reply')}
              className="min-h-[50px] px-8 mt-2 rounded-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 text-[#221206] text-sm sm:text-base font-extrabold shadow-[0_12px_36px_rgba(245,182,74,0.45)] hover:scale-[1.03] active:scale-[0.97] transition-transform touch-manipulation"
            >
              Share Your Reply... ❤️
            </button>
          </div>
        )}

        {/* 7. HER PERSONAL REPLY SECTION */}
        {stage === 'reply' && (
          <div className="w-full max-w-xl rounded-[2rem] border border-amber-200/40 bg-[#1a0f0a]/78 backdrop-blur-xl p-6 sm:p-8 shadow-[0_28px_80px_rgba(0,0,0,0.8),0_0_42px_rgba(245,182,74,0.16)] space-y-5">
            <div className="text-center space-y-2.5">
              <div className="tc-heart-pulse-gold text-4xl inline-block">💛</div>
              <h2 className="special-serif text-3xl sm:text-4xl font-bold text-amber-100">
                Your Reply... ❤️
              </h2>
              <p className="special-serif italic text-sm sm:text-base text-amber-100/85 leading-relaxed">
                Indha memories pathi unakku enna thonudhu? Un manasula irukkuradha inga sollu. I&apos;d love to read your thoughts. 🥹
              </p>
            </div>

            <div className="space-y-2">
              <textarea
                rows={6}
                value={replyText}
                onChange={(e) => {
                  setReplyText(e.target.value);
                  if (replyError) setReplyError('');
                  if (replySaved) setReplySaved(false);
                }}
                maxLength={MAX_LEN}
                placeholder="Type your reply here... ❤️"
                className="w-full rounded-2xl bg-[#100805]/85 border border-amber-200/35 focus:border-amber-300 focus:ring-2 focus:ring-amber-300/30 focus:outline-none px-4 py-3.5 text-base text-amber-50 placeholder-amber-200/45 leading-relaxed resize-y"
              />
              <div className="flex items-center justify-between text-[11px] text-amber-200/70 px-1">
                <span>Multiple paragraphs supported</span>
                <span className={replyText.length >= MAX_LEN - 100 ? 'text-amber-300 font-bold' : ''}>
                  {replyText.length} / {MAX_LEN}
                </span>
              </div>
            </div>

            {replyError && (
              <p className="rounded-xl bg-rose-950/60 border border-rose-400/40 px-4 py-2.5 text-xs sm:text-sm text-rose-200 text-center">
                {replyError}
              </p>
            )}

            {replySaved && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-200/50 px-4 py-4 text-center space-y-1.5">
                <div className="tc-heart-pulse-gold text-3xl">❤️</div>
                <p className="special-serif text-base sm:text-lg font-semibold text-amber-100">
                  Your words are now safely kept inside this little time capsule. ❤️
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={replySending || !replyText.trim()}
              onClick={handleSendReply}
              className="w-full min-h-[52px] rounded-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 text-[#221206] text-sm sm:text-base font-extrabold shadow-[0_12px_36px_rgba(245,182,74,0.45)] disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98] transition-all touch-manipulation"
            >
              {replySending ? 'Saving safely inside the capsule...' : 'Send My Reply ❤️'}
            </button>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-amber-200/15 text-xs">
              <button
                type="button"
                onClick={() => handleOpenMemory('memory1')}
                className="min-h-[38px] px-4 rounded-full bg-white/8 hover:bg-white/15 border border-amber-200/30 text-amber-100 touch-manipulation"
              >
                Reopen Memory 01
              </button>
              <button
                type="button"
                onClick={() => handleOpenMemory('memory2')}
                className="min-h-[38px] px-4 rounded-full bg-white/8 hover:bg-white/15 border border-amber-200/30 text-amber-100 touch-manipulation"
              >
                Reopen Memory 02
              </button>
            </div>
          </div>
        )}
        </>
        )}
      </div>

      {/* 5. PARCHMENT LETTER MODAL (Independent & Reopenable) */}
      {openLetter && (
        <div
          className="fixed inset-0 z-50 bg-black/78 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={handleCloseLetter}
        >
          <div
            className="tc-letter-unfold tc-parchment relative w-full max-w-2xl rounded-[1.5rem] border-2 border-amber-700/40 p-5 sm:p-8 text-[#2e1c0e] max-h-[88dvh] overflow-y-auto my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-amber-800/25 pb-4 mb-5">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-amber-800/80 font-bold">
                  {openLetter === 'memory1' ? 'Memory 01' : 'Memory 02'}
                </p>
                <h3 className="special-serif text-xl sm:text-3xl font-bold text-[#2f1c0e] leading-snug">
                  {openLetter === 'memory1'
                    ? 'Memory 01 – Un Akarai Enakku Special'
                    : 'Memory 02 – Oru Chinna Request'}
                </h3>
              </div>
              <div className="tc-wax-seal w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-base">
                {openLetter === 'memory1' ? '❤️' : '💝'}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-5 items-start">
              {/* Realistic Object Photo Beside the Letter */}
              <div className="w-full sm:w-44 shrink-0">
                <div className="w-full aspect-square rounded-2xl overflow-hidden border-2 border-amber-800/35 shadow-[0_12px_28px_rgba(46,28,14,0.3)]">
                  <img
                    src={openLetter === 'memory1' ? helmetImg : coffeeImg}
                    alt={
                      openLetter === 'memory1'
                        ? 'Vintage motorcycle helmet beside letter'
                        : 'Warm coffee cup and milk chocolate beside letter'
                    }
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* Exact Verbatim Memory Text */}
              <div className="flex-1 min-w-0">
                {openLetter === 'memory1' ? (
                  <div className="space-y-4 special-serif text-[15px] sm:text-[17px] leading-relaxed text-[#2d1a0d]">
                    {MEMORY_01_PARAGRAPHS.map((para, idx) => (
                      <p key={idx} className="whitespace-pre-wrap break-words">
                        {para}
                      </p>
                    ))}
                  </div>
                ) : (
                  <div className="special-serif text-[15px] sm:text-[17px] leading-relaxed text-[#2d1a0d] whitespace-pre-wrap break-words">
                    {MEMORY_02_TEXT}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-7 pt-4 border-t border-amber-800/20 flex items-center justify-end">
              <button
                type="button"
                onClick={handleCloseLetter}
                className="min-h-[44px] px-7 rounded-full bg-gradient-to-r from-[#5a3519] via-[#7c4b23] to-[#5a3519] text-amber-50 text-xs sm:text-sm font-bold shadow-lg hover:brightness-110 active:scale-[0.98] transition-all touch-manipulation"
              >
                Close Letter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
