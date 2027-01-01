import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

export interface MidnightRoomProps {
  apiBaseUrl: string;
  onBackToSpecial?: () => void;
}

interface MidnightSong {
  id: number;
  title: string;
  artist?: string;
}

interface WindowHeartNote {
  id: string;
  text: string;
  saved_at: string | null;
}

interface MidnightState {
  locked?: boolean;
  explored: string[];
  explored_count: number;
  total_objects: number;
  window_drawing: string;
  window_updated_at: string | null;
  window_notes: WindowHeartNote[];
  diary_text: string;
  diary_draft: string;
  diary_updated_at: string | null;
  last_song_id: number | null;
  available_media: Record<string, boolean>;
}

type FocusTab = 'home' | 'vinyl' | 'window' | 'diary';

const ITEMS: { id: Exclude<FocusTab, 'home'>; label: string; icon: string; subtitle: string }[] = [
  { id: 'vinyl', label: 'Vinyl Player', icon: '🎵', subtitle: 'Neeyum Naanum' },
  { id: 'window', label: 'Rainy Window', icon: '🌧️', subtitle: 'Draw on the mist' },
  { id: 'diary', label: 'Our Diary ❤️', icon: '📖', subtitle: 'Write your thoughts' },
];

const DUDU_BLAST_HEARTS = Array.from({ length: 56 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 56 + ((i % 3) - 1) * 0.16;
  const dist = 85 + (i % 6) * 58;
  const chars = ['❤️', '💞', '💗', '💖', '💝', '✨'];
  return {
    id: i,
    tx: Math.round(Math.cos(angle) * dist),
    ty: Math.round(Math.sin(angle) * dist - 55),
    tr: Math.round((i % 2 === 0 ? 1 : -1) * (12 + (i % 5) * 16)),
    char: chars[i % chars.length],
    size: 16 + (i % 4) * 7,
    dur: `${1.35 + (i % 5) * 0.25}s`,
    delay: `${(i % 8) * 0.04}s`,
  };
});

export default function MidnightRoom({ apiBaseUrl, onBackToSpecial }: MidnightRoomProps) {
  const [state, setState] = useState<MidnightState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FocusTab>('home');
  const [notice, setNotice] = useState<string | null>(null);
  const [duduIntroOpen, setDuduIntroOpen] = useState<boolean>(true);
  const [duduBlasting, setDuduBlasting] = useState<boolean>(false);

  // Songs & Vinyl player (defaults ONLY to "Neeyum Naanum"; NO autoplay!)
  const [allSongs, setAllSongs] = useState<MidnightSong[]>([]);
  const [selectedSong, setSelectedSong] = useState<MidnightSong | null>(null);
  const [songQuery, setSongQuery] = useState<string>('');
  const [songFeedback, setSongFeedback] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.7);
  const [muted, setMuted] = useState<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Rainy window mist-drawing & floating heart notes state
  const windowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<{ active: boolean; lx: number; ly: number }>({ active: false, lx: 0, ly: 0 });
  const [windowTool, setWindowTool] = useState<'wipe' | 'fog'>('wipe');
  const [windowSaving, setWindowSaving] = useState<boolean>(false);
  const [windowNoteInput, setWindowNoteInput] = useState<string>('');
  const [windowNoteBusy, setWindowNoteBusy] = useState<boolean>(false);
  const [openHeartNote, setOpenHeartNote] = useState<WindowHeartNote | null>(null);
  const [editingNoteText, setEditingNoteText] = useState<string>('');
  const [isEditingWindowNote, setIsEditingWindowNote] = useState<boolean>(false);

  // Diary state (auto-saves directly into SQLite & renders inside a glowing heart)
  const [diaryInput, setDiaryInput] = useState<string>('');
  const [diaryMode, setDiaryMode] = useState<'write' | 'read'>('write');
  const [diarySaving, setDiarySaving] = useState<boolean>(false);
  const [diaryAutoStatus, setDiaryAutoStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const diaryTimerRef = useRef<number | null>(null);

  const mediaBase = `${apiBaseUrl.replace(/\/+$/, '')}/special/midnight/media`;

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 3200);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sRes, songsRes] = await Promise.all([
        fetch(`${apiBaseUrl}/special/midnight/state`),
        fetch(`${apiBaseUrl}/songs`),
      ]);
      if (!sRes.ok) throw new Error('State load failed');
      const mData: MidnightState = await sRes.json();
      setState(mData);
      setDiaryInput(mData.diary_draft || mData.diary_text || '');
      if (mData.diary_text && !mData.diary_draft) setDiaryMode('read');

      if (songsRes.ok) {
        const list = await songsRes.json();
        if (Array.isArray(list)) {
          setAllSongs(list);
          // Always default strictly to "Neeyum Naanum" (unless she already picked another song saved in state)
          const neeyum = list.find((s: MidnightSong) => (s.title || '').toLowerCase().includes('neeyum naanum'));
          const saved = mData.last_song_id ? list.find((s: MidnightSong) => s.id === mData.last_song_id) : null;
          setSelectedSong(saved || neeyum || list[0] || null);
        }
      }
    } catch {
      setErrorMsg('Unable to load Diary right now.');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Clean up audio element on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  const markExplored = async (objectId: Exclude<FocusTab, 'home'>, songId?: number) => {
    try {
      const res = await fetch(`${apiBaseUrl}/special/midnight/explore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(songId ? { object_id: objectId, song_id: songId } : { object_id: objectId }),
      });
      if (res.ok) {
        const d = await res.json();
        if (d.state) setState(d.state);
      }
    } catch {}
  };

  const openTab = (tab: Exclude<FocusTab, 'home'>) => {
    setActiveTab(tab);
    markExplored(tab);
  };

  // Filtered live suggestions when she types a song name
  const songMatches = useMemo(() => {
    const q = songQuery.trim().toLowerCase();
    if (!q) return [];
    return allSongs
      .filter(
        (s) =>
          (s.title || '').toLowerCase().includes(q) ||
          (s.artist || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [songQuery, allSongs]);

  const playSong = async (song: MidnightSong) => {
    setSelectedSong(song);
    setSongFeedback(null);
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.loop = true;
    }
    audioRef.current.src = `${apiBaseUrl}/songs/${song.id}/stream`;
    audioRef.current.volume = muted ? 0 : volume;
    try {
      await audioRef.current.play();
      setIsPlaying(true);
      markExplored('vinyl', song.id);
      flashNotice(`Now playing: ${song.title} 🎵`);
    } catch {
      setIsPlaying(false);
      flashNotice('Tap Play Record to listen 🎵');
    }
  };

  const togglePlayPause = async () => {
    if (!selectedSong) {
      flashNotice('Type a song name to play 🎵');
      return;
    }
    if (!audioRef.current || !audioRef.current.src) {
      await playSong(selectedSong);
      return;
    }
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch {}
    }
  };

  const handleSearchSongSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = songQuery.trim().toLowerCase();
    if (!q) {
      setSongFeedback('Type a song name first 🎵');
      return;
    }
    const exact = allSongs.find((s) => (s.title || '').toLowerCase() === q);
    const match = exact || songMatches[0];
    if (!match) {
      setSongFeedback(`No song found for "${songQuery.trim()}". Try another name!`);
      return;
    }
    setSongQuery('');
    setSongFeedback(null);
    await playSong(match);
  };

  const handleResetToNeeyum = async () => {
    const neeyum = allSongs.find((s) => (s.title || '').toLowerCase().includes('neeyum naanum'));
    if (neeyum) {
      await playSong(neeyum);
    }
  };

  // ================================================================
  // RAINY WINDOW MISTED-GLASS CONDENSATION CANVAS
  // ================================================================
  const initWindowMistCanvas = useCallback((restoreSaved: boolean) => {
    const canvas = windowCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 960;
    const h = 540;
    canvas.width = w;
    canvas.height = h;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);

    if (restoreSaved && state?.window_drawing) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
      };
      img.src = state.window_drawing;
      return;
    }

    const fogGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, 80, w * 0.5, h * 0.5, w * 0.65);
    fogGrad.addColorStop(0, 'rgba(205, 222, 240, 0.46)');
    fogGrad.addColorStop(0.65, 'rgba(182, 202, 228, 0.58)');
    fogGrad.addColorStop(1, 'rgba(155, 178, 210, 0.70)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [state?.window_drawing]);

  useEffect(() => {
    if (activeTab === 'window') {
      const t = window.setTimeout(() => initWindowMistCanvas(true), 60);
      return () => window.clearTimeout(t);
    }
  }, [activeTab, initWindowMistCanvas]);

  const drawMistStroke = (clientX: number, clientY: number, isStart: boolean) => {
    const canvas = windowCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (windowTool === 'wipe') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.lineWidth = 22;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(194,214,236,0.58)';
      ctx.lineWidth = 30;
    }

    ctx.beginPath();
    if (isStart) {
      ctx.moveTo(x - 0.5, y);
      ctx.lineTo(x, y);
    } else {
      ctx.moveTo(drawingRef.current.lx, drawingRef.current.ly);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    drawingRef.current.lx = x;
    drawingRef.current.ly = y;
  };

  const handleSaveWindowDrawing = async () => {
    const canvas = windowCanvasRef.current;
    if (!canvas) return;
    setWindowSaving(true);
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const res = await fetch(`${apiBaseUrl}/special/midnight/window`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drawing: dataUrl }),
      });
      const data = await res.json();
      if (res.ok && data.state) {
        setState(data.state);
        flashNotice('Your window drawing is saved in the rain 🌧️❤️');
      } else {
        flashNotice(data.detail || 'Could not save drawing right now.');
      }
    } catch {
      flashNotice('Network error while saving your drawing.');
    } finally {
      setWindowSaving(false);
    }
  };

  const handleClearWindowMist = async () => {
    initWindowMistCanvas(false);
    try {
      const res = await fetch(`${apiBaseUrl}/special/midnight/window`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drawing: '' }),
      });
      const data = await res.json();
      if (res.ok && data.state) setState(data.state);
      flashNotice('Fresh misty glass ready to draw 🌧️');
    } catch {}
  };

  const handleSaveWindowNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = windowNoteInput.trim();
    if (!text) {
      flashNotice('Write anything first ❤️');
      return;
    }
    setWindowNoteBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/special/midnight/window/note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (res.ok && data.state) {
        setState(data.state);
        setWindowNoteInput('');
        flashNotice('Saved as a little heart ❤️ Tap to open!');
      } else {
        flashNotice(data.detail || 'Could not save message.');
      }
    } catch {
      flashNotice('Network error while saving message.');
    } finally {
      setWindowNoteBusy(false);
    }
  };

  const handleUpdateWindowNote = async (noteId: string) => {
    const text = editingNoteText.trim();
    if (!text) {
      flashNotice('Write something first ❤️');
      return;
    }
    setWindowNoteBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/special/midnight/window/note/${noteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (res.ok && data.state) {
        setState(data.state);
        if (data.note) setOpenHeartNote(data.note);
        setIsEditingWindowNote(false);
        flashNotice('Updated inside this heart ❤️');
      } else {
        flashNotice(data.detail || 'Could not update message.');
      }
    } catch {
      flashNotice('Network error while updating.');
    } finally {
      setWindowNoteBusy(false);
    }
  };

  // Diary handlers — auto-save directly to `diary_text` so words always stay saved inside the heart
  const persistDiaryNow = useCallback(async (val: string, keepalive = false) => {
    setDiaryAutoStatus('saving');
    try {
      const res = await fetch(`${apiBaseUrl}/special/midnight/diary`, {
        method: 'POST',
        keepalive,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: val, is_draft: false }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.state) setState(data.state);
        setDiaryAutoStatus('saved');
      } else {
        setDiaryAutoStatus('idle');
      }
    } catch {
      setDiaryAutoStatus('idle');
    }
  }, [apiBaseUrl]);

  const scheduleDiaryAutoSave = (val: string) => {
    setDiaryAutoStatus('saving');
    if (diaryTimerRef.current !== null) {
      window.clearTimeout(diaryTimerRef.current);
    }
    diaryTimerRef.current = window.setTimeout(() => {
      diaryTimerRef.current = null;
      persistDiaryNow(val);
    }, 650);
  };

  useEffect(() => {
    return () => {
      if (diaryTimerRef.current !== null) {
        window.clearTimeout(diaryTimerRef.current);
      }
    };
  }, []);

  const handleSaveDiary = async () => {
    if (!diaryInput.trim()) {
      flashNotice('Un manasula irukkuradha ezhuthu... ❤️');
      return;
    }
    if (diaryTimerRef.current !== null) {
      window.clearTimeout(diaryTimerRef.current);
      diaryTimerRef.current = null;
    }
    setDiarySaving(true);
    try {
      const res = await fetch(`${apiBaseUrl}/special/midnight/diary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: diaryInput }),
      });
      const data = await res.json();
      if (res.ok && data.state) {
        setState(data.state);
        setDiaryAutoStatus('saved');
        setDiaryMode('read');
        flashNotice('Saved forever in the heart ❤️');
      } else {
        flashNotice('Could not save diary right now.');
      }
    } catch {
      flashNotice('Network error while saving diary.');
    } finally {
      setDiarySaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[82dvh] w-full bg-[#070a11] flex flex-col items-center justify-center p-6 text-center text-amber-100 gap-4">
        <div className="w-11 h-11 rounded-full border-2 border-amber-300/30 border-t-amber-300 animate-spin" />
        <p className="special-serif italic text-base">Opening Diary...</p>
      </div>
    );
  }

  if (errorMsg || !state) {
    return (
      <div className="min-h-[82dvh] w-full bg-[#070a11] flex flex-col items-center justify-center p-6 text-center text-rose-100 gap-4">
        <span className="text-4xl">🌧️</span>
        <p className="text-sm max-w-sm">{errorMsg || 'Unable to load.'}</p>
        <button
          type="button"
          onClick={loadData}
          className="px-6 py-2.5 rounded-full bg-amber-500/80 text-black font-bold text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  // Locked "Coming Soon" teaser screen (until unlocked on request)
  if (state.locked) {
    return (
      <div className="relative min-h-[84dvh] w-full bg-[#070a11] flex flex-col items-center justify-center px-4 py-12 overflow-hidden text-center">
        <img
          src={`${mediaBase}/rainy_window.jpg`}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-40 blur-md scale-110 select-none pointer-events-none"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, rgba(16,24,42,0.52) 0%, rgba(6,9,18,0.88) 76%, rgba(4,6,12,0.96) 100%)',
          }}
        />
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 28 }, (_, i) => (
            <span
              key={i}
              className="mr-rain-drop absolute top-0 w-[1.5px] h-14 bg-gradient-to-b from-transparent via-sky-100/45 to-sky-100/10"
              style={{
                left: `${(i * 3.7) % 98}%`,
                ['--mr-dur' as string]: `${1.0 + (i % 6) * 0.24}s`,
                ['--mr-delay' as string]: `${(i * 0.21) % 2.2}s`,
              }}
            />
          ))}
        </div>

        <div className="hp-stage-enter relative z-10 max-w-md w-full rounded-[2rem] border border-amber-200/30 bg-[#0d1220]/72 backdrop-blur-xl p-8 sm:p-10 shadow-[0_24px_80px_rgba(0,0,0,0.85),0_0_45px_rgba(147,197,253,0.14)] space-y-5">
          <div className="mx-auto w-20 h-20 rounded-full bg-amber-300/15 border border-amber-200/45 flex items-center justify-center text-4xl shadow-[0_0_28px_rgba(251,191,36,0.28)]">
            🔒
          </div>
          <div className="space-y-2">
            <h1 className="special-serif text-3xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-rose-100 to-sky-100">
              Diary
            </h1>
            <p className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-amber-400/15 border border-amber-200/35 text-amber-200 text-xs font-bold uppercase tracking-[0.2em]">
              ✨ Coming Soon
            </p>
          </div>
          <p className="special-serif italic text-sm sm:text-base text-sky-100/85 leading-relaxed">
            Something quiet and special is waiting for you here. Check back soon... ❤️
          </p>
          {onBackToSpecial && (
            <button
              type="button"
              onClick={onBackToSpecial}
              className="min-h-[44px] px-6 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/30 text-amber-100 text-xs sm:text-sm font-semibold transition-colors touch-manipulation"
            >
              ← Back to Special Collection
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleDuduHeartBlast = () => {
    if (duduBlasting) return;
    setDuduBlasting(true);
    try {
      const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (Ctor && !muted) {
        const ctx = new Ctor();
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f, ctx.currentTime + idx * 0.065);
          g.gain.setValueAtTime(0.0001, ctx.currentTime + idx * 0.065);
          g.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + idx * 0.065 + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.065 + 1.1);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(ctx.currentTime + idx * 0.065);
          o.stop(ctx.currentTime + idx * 0.065 + 1.15);
        });
      }
    } catch {}
    window.setTimeout(() => {
      setDuduIntroOpen(false);
      setDuduBlasting(false);
    }, 1550);
  };

  const isNeeyumPlaying = Boolean(selectedSong && (selectedSong.title || '').toLowerCase().includes('neeyum naanum'));

  // Opening Dudu Heart Screen (tap the heart → blasts & flows hearts → opens Diary section!)
  if (duduIntroOpen) {
    return (
      <div className="relative min-h-[84dvh] w-full bg-[#070a11] flex flex-col items-center justify-center px-4 py-10 overflow-hidden text-center">
        <img
          src={`${mediaBase}/rainy_window.jpg`}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-45 blur-sm scale-105 select-none pointer-events-none"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(244,63,94,0.22) 0%, rgba(12,10,24,0.78) 62%, rgba(6,4,12,0.96) 100%)',
          }}
        />

        {/* Soft ambient floating hearts in background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 16 }, (_, i) => (
            <span
              key={i}
              className="hp-particle absolute bottom-[-6%] text-sm sm:text-lg"
              style={{
                left: `${6 + ((i * 37) % 88)}%`,
                ['--hp-dur' as string]: `${9 + (i % 5) * 1.8}s`,
                ['--hp-delay' as string]: `${(i * 0.7) % 8}s`,
                ['--hp-drift' as string]: `${(i % 2 === 0 ? 1 : -1) * 18}px`,
              }}
            >
              {i % 2 === 0 ? '💗' : '❤️'}
            </span>
          ))}
        </div>

        {/* Interactive Dudu holding ONE glowing pink heart */}
        <div className="relative z-10 flex flex-col items-center gap-5 max-w-md w-full">
          {duduBlasting && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-30">
              {DUDU_BLAST_HEARTS.map((h) => (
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
            onClick={handleDuduHeartBlast}
            className={`group relative flex flex-col items-center cursor-pointer transition-transform duration-500 touch-manipulation ${
              duduBlasting ? 'scale-110 opacity-0' : 'hover:scale-105 active:scale-95'
            }`}
            aria-label="Tap the heart Dudu is holding to open"
          >
            {/* Dudu's adorable round brown bear head peeking softly above the heart */}
            <svg
              viewBox="0 0 220 120"
              className="w-40 sm:w-48 h-auto -mb-9 z-10 drop-shadow-[0_10px_22px_rgba(0,0,0,0.6)]"
              aria-hidden="true"
            >
              {/* Ears */}
              <circle cx="62" cy="40" r="22" fill="#9c6234" />
              <circle cx="62" cy="40" r="11" fill="#c88d5c" />
              <circle cx="158" cy="40" r="22" fill="#9c6234" />
              <circle cx="158" cy="40" r="11" fill="#c88d5c" />
              {/* Head */}
              <ellipse cx="110" cy="76" rx="58" ry="44" fill="#a86a3a" />
              {/* Muzzle */}
              <ellipse cx="110" cy="89" rx="22" ry="15" fill="#e6be98" />
              {/* Eyes */}
              <circle cx="88" cy="72" r="5" fill="#1c1917" />
              <circle cx="132" cy="72" r="5" fill="#1c1917" />
              <circle cx="89.5" cy="70" r="1.7" fill="#fff" />
              <circle cx="133.5" cy="70" r="1.7" fill="#fff" />
              {/* Rosy Cheeks */}
              <ellipse cx="68" cy="86" rx="11" ry="6.5" fill="#fb7185" opacity="0.5" />
              <ellipse cx="152" cy="86" rx="11" ry="6.5" fill="#fb7185" opacity="0.5" />
              {/* Nose & Smile */}
              <ellipse cx="110" cy="83" rx="7" ry="4.5" fill="#1c1917" />
              <path d="M100 94 Q110 102 120 94" stroke="#3b2618" strokeWidth="3" fill="none" strokeLinecap="round" />
            </svg>

            {/* The Large Glowing Pink Heart Held by Dudu with exact words inside */}
            <div className="relative w-[285px] h-[258px] sm:w-[350px] sm:h-[316px] flex items-center justify-center hp-heartbeat">
              <div
                className="hp-aura-breath pointer-events-none absolute inset-[-10%] rounded-full"
                style={{
                  background: 'radial-gradient(circle, rgba(244,63,94,0.52) 0%, rgba(236,72,153,0.18) 54%, transparent 76%)',
                }}
              />
              {/* Black leather jacket sleeves & brown paws hugging both sides of the heart */}
              <div className="pointer-events-none absolute left-[-10px] sm:left-[-14px] top-[44%] w-12 h-11 rounded-full bg-[#1f242c] border border-zinc-700/80 shadow-xl z-20 flex items-center justify-end pr-1">
                <span className="w-7 h-7 rounded-full bg-[#a86a3a] border border-[#7c4a21]" />
              </div>
              <div className="pointer-events-none absolute right-[-10px] sm:right-[-14px] top-[44%] w-12 h-11 rounded-full bg-[#1f242c] border border-zinc-700/80 shadow-xl z-20 flex items-center justify-start pl-1">
                <span className="w-7 h-7 rounded-full bg-[#a86a3a] border border-[#7c4a21]" />
              </div>

              <svg
                viewBox="0 0 320 290"
                className="absolute inset-0 w-full h-full drop-shadow-[0_18px_40px_rgba(244,63,94,0.68)]"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="mr-dudu-intro-heart" cx="38%" cy="30%" r="74%">
                    <stop offset="0%" stopColor="#ffe4ec" />
                    <stop offset="34%" stopColor="#f472b6" />
                    <stop offset="76%" stopColor="#e11d48" />
                    <stop offset="100%" stopColor="#881337" />
                  </radialGradient>
                </defs>
                <path
                  d="M 160 272 C 154 268 18 182 18 94 C 18 42 58 14 106 14 C 134 14 150 32 160 54 C 170 32 186 14 214 14 C 262 14 302 42 302 94 C 302 182 166 268 160 272 Z"
                  fill="url(#mr-dudu-intro-heart)"
                  stroke="rgba(255,241,242,0.88)"
                  strokeWidth="3.5"
                />
                <ellipse cx="98" cy="70" rx="38" ry="20" transform="rotate(-24 98 70)" fill="rgba(255,255,255,0.32)" />
              </svg>

              <p
                className="relative z-10 w-[68%] mb-[8%] special-script text-2xl sm:text-4xl text-white text-center font-bold leading-snug"
                style={{ textShadow: '0 2px 10px rgba(76,5,25,0.78)' }}
              >
                This section is of you my gurl
              </p>
            </div>
          </button>

          <p className="special-serif italic text-xs sm:text-sm text-rose-100/85 animate-pulse">
            {duduBlasting ? 'Opening with love... ❤️' : 'Tap the heart to open... ❤️'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full min-h-[calc(100dvh-6rem)] bg-[#070a11] overflow-x-hidden flex flex-col">
      {/* Subtle Top Bar */}
      <div className="fixed lg:sticky top-14 lg:top-0 z-40 w-full flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-[#080c14]/78 backdrop-blur-md border-b border-amber-200/15">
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
          {activeTab !== 'home' && (
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="min-h-[34px] px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/35 text-amber-100 text-xs font-semibold whitespace-nowrap touch-manipulation"
            >
              ← Diary
            </button>
          )}
          <span className="hidden sm:inline text-xs text-amber-100/85 font-medium truncate">
            Diary ❤️
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPlaying && (
            <button
              type="button"
              onClick={togglePlayPause}
              className="min-h-[34px] px-3 py-1 rounded-full bg-amber-400/20 border border-amber-200/35 text-amber-100 text-[11px] font-semibold touch-manipulation"
            >
              ⏸ Pause
            </button>
          )}
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="min-h-[34px] min-w-[34px] rounded-full bg-white/8 hover:bg-white/15 border border-amber-200/20 text-amber-100 text-xs flex items-center justify-center touch-manipulation"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>

      {/* Main Photorealistic Rainy Sanctuary (No bedroom / No desk lamp!) */}
      <div className="relative flex-1 w-full min-h-[82dvh] flex flex-col items-center justify-center overflow-hidden">
        {/* Full-bleed Photorealistic Rainy Midnight Window Backdrop */}
        <img
          src={`${mediaBase}/rainy_window.jpg`}
          alt="Rainy midnight window"
          className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(12,18,32,0.34) 0%, rgba(6,9,18,0.78) 80%)',
          }}
        />
        {/* Live Falling Rain Streaks */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 34 }, (_, i) => (
            <span
              key={i}
              className="mr-rain-drop absolute top-0 w-[1.5px] h-14 bg-gradient-to-b from-transparent via-sky-100/55 to-sky-100/10"
              style={{
                left: `${(i * 3.1) % 98}%`,
                ['--mr-dur' as string]: `${0.9 + (i % 6) * 0.22}s`,
                ['--mr-delay' as string]: `${(i * 0.19) % 2}s`,
              }}
            />
          ))}
        </div>
        <div className="mr-lightning-layer pointer-events-none absolute inset-0 bg-blue-100/75 mix-blend-screen" />

        {/* ── HOME VIEW: Clean Sanctuary Selector (Vinyl, Rainy Window, Our Diary) ── */}
        {activeTab === 'home' && (
          <div className="relative z-10 max-w-3xl w-full px-4 py-12 flex flex-col items-center text-center gap-8">
            <div className="space-y-2.5">
              <h1 className="special-serif text-4xl sm:text-6xl font-bold text-amber-50 drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
                Diary ❤️
              </h1>
              <p className="special-serif italic text-sm sm:text-lg text-sky-100/90 max-w-lg mx-auto drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                A quiet rainy place where you can listen, draw on the mist, and write whatever is in your heart...
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
              {ITEMS.map((item) => {
                const done = state.explored.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openTab(item.id)}
                    className="group relative rounded-3xl border border-amber-200/35 bg-[#0b101d]/65 hover:bg-[#141c30]/78 backdrop-blur-lg p-6 flex flex-col items-center gap-2.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] hover:scale-[1.03] active:scale-[0.98] transition-all touch-manipulation"
                  >
                    {done && (
                      <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-amber-300 text-[#1b1005] text-[10px] font-black flex items-center justify-center shadow">
                        ✓
                      </span>
                    )}
                    <span className="text-4xl group-hover:scale-110 transition-transform">{item.icon}</span>
                    <span className="special-serif text-lg font-bold text-amber-50">{item.label}</span>
                    <span className="text-xs text-sky-100/75">
                      {item.id === 'vinyl' && selectedSong ? selectedSong.title : item.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── VINYL PLAYER (Default: Neeyum Naanum + Type Song Name to Change!) ── */}
        {activeTab === 'vinyl' && (
          <div className="relative z-20 w-full max-w-xl px-4 py-8">
            <div className="hp-stage-enter relative w-full rounded-[2rem] border border-amber-200/35 bg-gradient-to-br from-[#23150e]/92 via-[#17100c]/92 to-[#0d0907]/92 backdrop-blur-xl p-6 sm:p-8 shadow-[0_28px_80px_rgba(0,0,0,0.85)] text-amber-50 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-amber-200/75 font-semibold">
                    Vinyl Player
                  </p>
                  <h2 className="special-serif text-xl sm:text-2xl font-bold truncate">
                    {selectedSong ? selectedSong.title : 'Neeyum Naanum'}
                  </h2>
                  {selectedSong?.artist && (
                    <p className="text-xs text-amber-100/70 truncate">{selectedSong.artist}</p>
                  )}
                </div>
                <span className={`w-3 h-3 shrink-0 rounded-full ${isPlaying ? 'bg-amber-400 shadow-[0_0_12px_#fbbf24]' : 'bg-stone-600'}`} />
              </div>

              {/* Rotating Grooved Black Vinyl & Tonearm */}
              <div className="relative mx-auto w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center">
                <div className={`mr-vinyl-disc relative w-full h-full rounded-full flex items-center justify-center ${isPlaying ? 'mr-vinyl-spin' : ''}`}>
                  <div className="mr-vinyl-sheen absolute inset-0 rounded-full" />
                  <div className="w-5 h-5 rounded-full bg-[#151517] border border-amber-200/40 z-10" />
                </div>
                <div
                  className="pointer-events-none absolute -top-2 -right-3 w-3 h-32 origin-top rounded-full bg-gradient-to-b from-amber-100 via-stone-300 to-amber-200 shadow-lg transition-transform duration-700"
                  style={{ transform: isPlaying ? 'rotate(24deg)' : 'rotate(4deg)' }}
                >
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-gradient-to-br from-amber-200 to-amber-700 border border-amber-950" />
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3.5 h-6 rounded bg-stone-900 border border-amber-200/40" />
                </div>
              </div>

              {/* Play / Pause & Volume */}
              <div className="flex flex-col items-center gap-3">
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="min-h-[50px] px-8 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-[#1b0f05] font-bold text-sm shadow-lg touch-manipulation"
                  >
                    {isPlaying ? '⏸ Pause' : '▶ Play Song'}
                  </button>
                  {!isNeeyumPlaying && (
                    <button
                      type="button"
                      onClick={handleResetToNeeyum}
                      className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/30 text-amber-100 text-xs font-semibold touch-manipulation"
                    >
                      Neeyum Naanum
                    </button>
                  )}
                </div>

                <div className="w-full flex items-center gap-3 text-xs text-amber-100/80">
                  <span>🔊</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      setMuted(false);
                      setVolume(Number(e.target.value));
                    }}
                    className="flex-1 accent-amber-400"
                  />
                  <span className="w-9 text-right">{muted ? '0%' : `${Math.round(volume * 100)}%`}</span>
                </div>
              </div>

              {/* Text Box: Type Any Song Name to Change Song! */}
              <form onSubmit={handleSearchSongSubmit} className="space-y-2 pt-3 border-t border-amber-200/15">
                <label className="block text-[11px] text-amber-100/80 font-medium">
                  Want to change the song? Type the song name below:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={songQuery}
                    onChange={(e) => {
                      setSongQuery(e.target.value);
                      if (songFeedback) setSongFeedback(null);
                    }}
                    placeholder="Type song name..."
                    className="flex-1 min-h-[44px] rounded-xl bg-black/50 border border-amber-200/35 px-3.5 text-sm text-amber-50 placeholder-amber-100/40 focus:outline-none focus:border-amber-200"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl bg-amber-400/90 hover:bg-amber-300 text-[#1b0f05] text-xs font-bold shrink-0 touch-manipulation"
                  >
                    Change
                  </button>
                </div>

                {songMatches.length > 0 && (
                  <div className="rounded-xl bg-black/70 border border-amber-200/25 overflow-hidden divide-y divide-white/10 max-h-44 overflow-y-auto">
                    {songMatches.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSongQuery('');
                          playSong(s);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-amber-400/20 flex items-center justify-between gap-2 text-xs touch-manipulation"
                      >
                        <span className="font-semibold text-amber-50 truncate">{s.title}</span>
                        {s.artist && <span className="text-amber-200/65 truncate shrink-0 max-w-[45%]">{s.artist}</span>}
                      </button>
                    ))}
                  </div>
                )}

                {songFeedback && (
                  <p className="text-xs text-rose-200 font-medium">{songFeedback}</p>
                )}
              </form>
            </div>
          </div>
        )}

        {/* ── RAINY WINDOW (Misted-Glass Finger Drawing Directly on Window) ── */}
        {activeTab === 'window' && (
          <div className="absolute inset-0 z-30 flex flex-col bg-[#060910]">
            <div className="relative flex-1 w-full overflow-hidden">
              <img
                src={`${mediaBase}/rainy_window.jpg`}
                alt="Rainy midnight window"
                className="w-full h-full object-cover select-none pointer-events-none"
              />
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {Array.from({ length: 34 }, (_, i) => (
                  <span
                    key={i}
                    className="mr-rain-drop absolute top-0 w-[1.5px] h-14 bg-gradient-to-b from-transparent via-sky-100/55 to-sky-100/10"
                    style={{
                      left: `${(i * 3.1) % 98}%`,
                      ['--mr-dur' as string]: `${0.9 + (i % 6) * 0.22}s`,
                      ['--mr-delay' as string]: `${(i * 0.19) % 2}s`,
                    }}
                  />
                ))}
              </div>
              <div className="mr-lightning-layer pointer-events-none absolute inset-0 bg-blue-100/80 mix-blend-screen" />

              <canvas
                ref={windowCanvasRef}
                className="absolute inset-0 w-full h-full cursor-crosshair"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => {
                  (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
                  drawingRef.current.active = true;
                  drawMistStroke(e.clientX, e.clientY, true);
                }}
                onPointerMove={(e) => {
                  if (!drawingRef.current.active) return;
                  drawMistStroke(e.clientX, e.clientY, false);
                }}
                onPointerUp={() => { drawingRef.current.active = false; }}
                onPointerCancel={() => { drawingRef.current.active = false; }}
              />

              {/* Each Saved Rain-Window Message Saved as a SMALL Floating Heart (grows BIG only when tapped!) */}
              {(state.window_notes || []).length > 0 && (
                <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex flex-wrap items-start justify-center sm:justify-start gap-2.5 max-h-[38%] overflow-y-auto th-heart-scrollbar pb-1">
                  {state.window_notes.map((n, idx) => {
                    const gId = `mr-win-h-${idx % 3}`;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setOpenHeartNote(n);
                          setEditingNoteText(n.text);
                          setIsEditingWindowNote(false);
                        }}
                        aria-label="Open saved heart message"
                        className="pointer-events-auto th-cup-bob relative w-12 h-11 sm:w-14 sm:h-12 flex items-center justify-center hover:scale-125 active:scale-95 transition-transform touch-manipulation"
                        style={{
                          ['--dur' as string]: `${3.0 + (idx % 4) * 0.45}s`,
                          ['--delay' as string]: `${(idx % 5) * 0.28}s`,
                          filter: 'drop-shadow(0 0 12px rgba(244,63,94,0.82)) drop-shadow(0 4px 10px rgba(0,0,0,0.55))',
                        }}
                      >
                        <svg viewBox="0 0 140 128" className="w-full h-full" aria-hidden="true">
                          <defs>
                            <radialGradient id={gId} cx="36%" cy="28%" r="74%">
                              <stop offset="0%" stopColor={idx % 3 === 1 ? '#fef3c7' : idx % 3 === 2 ? '#fae8ff' : '#ffe4ec'} />
                              <stop offset="35%" stopColor={idx % 3 === 1 ? '#fb7185' : idx % 3 === 2 ? '#e879f9' : '#f472b6'} />
                              <stop offset="78%" stopColor={idx % 3 === 1 ? '#e11d48' : idx % 3 === 2 ? '#a21caf' : '#be123c'} />
                              <stop offset="100%" stopColor="#4c0519" />
                            </radialGradient>
                          </defs>
                          <path
                            d="M70 119 C68 117 8 78 8 40 C8 17 26 6 46 6 C59 6 66 14 70 24 C74 14 81 6 94 6 C114 6 132 17 132 40 C132 78 72 117 70 119 Z"
                            fill={`url(#${gId})`}
                            stroke="rgba(255,241,242,0.88)"
                            strokeWidth="3.2"
                          />
                          <ellipse cx="44" cy="30" rx="16" ry="8" transform="rotate(-24 44 30)" fill="rgba(255,255,255,0.42)" />
                        </svg>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Opened Individual Message Inside a LARGE Glowing 3D Heart */}
              {openHeartNote && (
                <div
                  className="absolute inset-0 z-30 flex flex-col items-center justify-center p-4 bg-black/60 backdrop-blur-[3px] gap-4"
                  onClick={() => {
                    setOpenHeartNote(null);
                    setIsEditingWindowNote(false);
                  }}
                >
                  <div
                    className="hp-stage-enter relative w-[290px] h-[265px] sm:w-[370px] sm:h-[336px] flex items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      className="hp-aura-breath pointer-events-none absolute inset-[-10%] rounded-full"
                      style={{
                        background: 'radial-gradient(circle, rgba(244,63,94,0.45) 0%, rgba(236,72,153,0.16) 52%, transparent 74%)',
                      }}
                    />
                    <svg
                      viewBox="0 0 320 290"
                      className="absolute inset-0 w-full h-full drop-shadow-[0_18px_42px_rgba(244,63,94,0.6)]"
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id="mr-win-big-heart" cx="38%" cy="30%" r="74%">
                          <stop offset="0%" stopColor="#ffe4ec" />
                          <stop offset="34%" stopColor="#fb7185" />
                          <stop offset="76%" stopColor="#e11d48" />
                          <stop offset="100%" stopColor="#881337" />
                        </radialGradient>
                      </defs>
                      <path
                        d="M 160 272 C 154 268 18 182 18 94 C 18 42 58 14 106 14 C 134 14 150 32 160 54 C 170 32 186 14 214 14 C 262 14 302 42 302 94 C 302 182 166 268 160 272 Z"
                        fill="url(#mr-win-big-heart)"
                        stroke="rgba(255,241,242,0.88)"
                        strokeWidth="3.5"
                      />
                      <ellipse cx="98" cy="70" rx="38" ry="20" transform="rotate(-24 98 70)" fill="rgba(255,255,255,0.3)" />
                    </svg>

                    <div className="relative z-10 w-[68%] h-[54%] mb-[9%] flex items-center justify-center overflow-y-auto th-heart-scrollbar px-2 py-1">
                      {isEditingWindowNote ? (
                        <textarea
                          rows={4}
                          maxLength={600}
                          value={editingNoteText}
                          onChange={(e) => setEditingNoteText(e.target.value)}
                          className="w-full h-full bg-black/20 rounded-xl p-2 text-center text-white placeholder-rose-100/60 focus:outline-none resize-none special-script text-base sm:text-lg leading-snug"
                          autoFocus
                        />
                      ) : (
                        <p
                          className={`special-script text-white text-center whitespace-pre-wrap break-words font-semibold ${
                            openHeartNote.text.length > 180
                              ? 'text-xs sm:text-sm leading-snug'
                              : openHeartNote.text.length > 80
                              ? 'text-sm sm:text-base leading-snug'
                              : 'text-lg sm:text-2xl leading-relaxed'
                          }`}
                          style={{ textShadow: '0 1px 6px rgba(76,5,25,0.78)' }}
                        >
                          {openHeartNote.text}
                        </p>
                      )}
                    </div>
                  </div>

                  <div
                    className="relative z-10 flex flex-wrap items-center justify-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isEditingWindowNote ? (
                      <button
                        type="button"
                        disabled={windowNoteBusy}
                        onClick={() => handleUpdateWindowNote(openHeartNote.id)}
                        className="min-h-[38px] px-5 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold shadow touch-manipulation"
                      >
                        {windowNoteBusy ? 'Saving...' : 'Save in Heart ❤️'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteText(openHeartNote.text);
                          setIsEditingWindowNote(true);
                        }}
                        className="min-h-[38px] px-4 rounded-full bg-white/15 hover:bg-white/25 border border-rose-200/40 text-rose-50 text-xs font-semibold touch-manipulation"
                      >
                        ✏️ Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenHeartNote(null);
                        setIsEditingWindowNote(false);
                      }}
                      className="min-h-[38px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-rose-50 text-xs font-semibold touch-manipulation"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Controls: Write a Note Saved in a Heart + Mist Drawing Tools */}
            <div className="relative z-20 flex flex-col gap-2 px-3 py-3 bg-[#080c14]/92 border-t border-sky-200/20">
              <form onSubmit={handleSaveWindowNote} className="max-w-xl w-full mx-auto flex gap-2">
                <input
                  type="text"
                  maxLength={600}
                  value={windowNoteInput}
                  onChange={(e) => setWindowNoteInput(e.target.value)}
                  placeholder="Write anything here... saved in a heart ❤️"
                  className="flex-1 min-h-[42px] rounded-full bg-white/10 border border-rose-200/40 px-4 text-xs sm:text-sm text-rose-50 placeholder-rose-100/50 focus:outline-none focus:border-rose-200"
                />
                <button
                  type="submit"
                  disabled={windowNoteBusy}
                  className="min-h-[42px] px-4 sm:px-5 rounded-full bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-400 hover:to-pink-400 text-white text-xs font-bold shrink-0 shadow touch-manipulation disabled:opacity-50"
                >
                  {windowNoteBusy ? 'Saving...' : 'Save ❤️'}
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setWindowTool('wipe')}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold border touch-manipulation ${
                    windowTool === 'wipe'
                      ? 'bg-sky-400/30 border-sky-200 text-sky-50'
                      : 'bg-white/8 border-white/15 text-sky-100/75'
                  }`}
                >
                  ✍️ Draw on Mist
                </button>
                <button
                  type="button"
                  onClick={() => setWindowTool('fog')}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold border touch-manipulation ${
                    windowTool === 'fog'
                      ? 'bg-sky-400/30 border-sky-200 text-sky-50'
                      : 'bg-white/8 border-white/15 text-sky-100/75'
                  }`}
                >
                  🌫️ Re-Fog
                </button>
                <button
                  type="button"
                  onClick={handleClearWindowMist}
                  className="min-h-[36px] px-3.5 rounded-full text-xs font-semibold bg-white/8 hover:bg-white/15 border border-white/20 text-sky-100 touch-manipulation"
                >
                  Reset Mist
                </button>
                <button
                  type="button"
                  disabled={windowSaving}
                  onClick={handleSaveWindowDrawing}
                  className="min-h-[36px] px-4 rounded-full text-xs font-bold bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow touch-manipulation disabled:opacity-50"
                >
                  {windowSaving ? 'Saving...' : 'Save Drawing'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── OPEN PERSONAL DIARY ("Our Diary ❤️") ── */}
        {activeTab === 'diary' && (
          <div className="relative z-20 w-full max-w-4xl px-3 sm:px-6 py-8">
            <div className="mr-page-turn relative w-full rounded-[1.5rem] bg-[#361c12] p-2.5 sm:p-4 border border-amber-200/35 shadow-[0_32px_90px_rgba(0,0,0,0.9)]">
              <div className="grid grid-cols-1 md:grid-cols-2 rounded-xl overflow-hidden shadow-inner">
                <div className="mr-diary-page p-6 sm:p-8 flex flex-col items-center justify-between text-center gap-4 border-b md:border-b-0 md:border-r border-[#8d6741]/30">
                  <p className="text-[10px] uppercase tracking-[0.26em] text-[#7c5332] font-semibold">
                    Diary • Personal Journal
                  </p>
                  <div className="flex flex-col items-center gap-3 my-auto">
                    <svg viewBox="0 0 220 140" className="w-44 sm:w-52 h-auto opacity-85" aria-label="Bubu and Dudu sketch">
                      <circle cx="76" cy="40" r="11" fill="none" stroke="#5d3d28" strokeWidth="2" />
                      <circle cx="106" cy="40" r="11" fill="none" stroke="#5d3d28" strokeWidth="2" />
                      <ellipse cx="91" cy="64" rx="28" ry="24" fill="#efe2cc" stroke="#5d3d28" strokeWidth="2" />
                      <circle cx="82" cy="61" r="2.5" fill="#462b1a" />
                      <circle cx="100" cy="61" r="2.5" fill="#462b1a" />
                      <path d="M84 72 Q91 77 98 72" fill="none" stroke="#5d3d28" strokeWidth="1.8" strokeLinecap="round" />
                      <path d="M68 88 C68 82 114 82 114 88 L118 122 C118 128 64 128 64 122 Z" fill="#4b3a30" stroke="#36241a" strokeWidth="1.8" />

                      <circle cx="126" cy="42" r="10" fill="none" stroke="#5d3d28" strokeWidth="2" />
                      <circle cx="154" cy="42" r="10" fill="none" stroke="#5d3d28" strokeWidth="2" />
                      <ellipse cx="140" cy="65" rx="26" ry="22" fill="#fbf5ea" stroke="#5d3d28" strokeWidth="2" />
                      <circle cx="132" cy="63" r="2.5" fill="#462b1a" />
                      <circle cx="148" cy="63" r="2.5" fill="#462b1a" />
                      <path d="M134 73 Q140 77 146 73" fill="none" stroke="#5d3d28" strokeWidth="1.8" strokeLinecap="round" />
                      <path d="M140 88 L131 83 L131 93 Z M140 88 L149 83 L149 93 Z" fill="#9f1239" opacity="0.75" />
                      <path d="M118 89 C118 83 162 83 162 89 L166 122 C166 128 114 128 114 122 Z" fill="#efe2cc" stroke="#5d3d28" strokeWidth="1.8" />

                      <path d="M115 24 C113 20 107 20 107 25 C107 29 115 34 115 34 C115 34 123 29 123 25 C123 20 117 20 115 24 Z" fill="#9f1239" opacity="0.75" />
                    </svg>
                    <p className="special-script text-2xl text-[#5a3721] max-w-xs leading-snug">
                      Keep it private until it&apos;s permanent. ❤️
                    </p>
                  </div>
                  <p className="text-[11px] italic text-[#7c5332]/75">
                    Your words stay safe inside these pages forever.
                  </p>
                </div>

                <div className="mr-diary-page p-5 sm:p-8 flex flex-col gap-4 text-[#2f1a0d]">
                  <div className="border-b border-[#8d6741]/30 pb-2 flex items-start justify-between gap-2">
                    <div>
                      <h2 className="special-serif text-2xl sm:text-3xl font-bold text-[#3a1f10]">
                        Our Diary ❤️
                      </h2>
                      <p className="special-serif italic text-xs sm:text-sm text-[#6b4426]">
                        Un manasula irukkuradha inga ezhuthu...
                      </p>
                    </div>
                    {diaryAutoStatus === 'saving' && (
                      <span className="shrink-0 mt-1 px-2.5 py-0.5 rounded-full bg-amber-800/15 text-[#6b4426] text-[10px] font-semibold">
                        Saving...
                      </span>
                    )}
                    {diaryAutoStatus === 'saved' && (
                      <span className="shrink-0 mt-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-800 text-[10px] font-bold">
                        Saved in heart ❤️
                      </span>
                    )}
                  </div>

                  {diaryMode === 'write' ? (
                    <textarea
                      rows={8}
                      maxLength={6000}
                      value={diaryInput}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDiaryInput(v);
                        scheduleDiaryAutoSave(v);
                      }}
                      onBlur={() => {
                        if (diaryTimerRef.current !== null) {
                          window.clearTimeout(diaryTimerRef.current);
                          diaryTimerRef.current = null;
                        }
                        if (diaryInput !== (state.diary_text || '')) {
                          persistDiaryNow(diaryInput, true);
                        }
                      }}
                      placeholder="Un manasula irukkuradha inga ezhuthu..."
                      className="w-full flex-1 bg-transparent resize-none text-base sm:text-lg leading-[30px] text-[#2b1508] placeholder-[#8d6741]/55 focus:outline-none special-script"
                    />
                  ) : (
                    <div className="flex-1 flex items-center justify-center py-2">
                      {/* Saved Diary Entry Displayed Inside a Glowing Rose Heart */}
                      <div className="relative w-full max-w-[320px] sm:max-w-[360px] aspect-[1.08/1] flex items-center justify-center">
                        <div
                          className="hp-aura-breath pointer-events-none absolute inset-[-6%] rounded-full"
                          style={{
                            background: 'radial-gradient(circle, rgba(244,63,94,0.34) 0%, rgba(251,113,133,0.12) 56%, transparent 76%)',
                          }}
                        />
                        <svg
                          viewBox="0 0 320 290"
                          className="absolute inset-0 w-full h-full drop-shadow-[0_12px_26px_rgba(190,18,60,0.42)]"
                          aria-hidden="true"
                        >
                          <defs>
                            <radialGradient id="mr-diary-heart-grad" cx="38%" cy="30%" r="74%">
                              <stop offset="0%" stopColor="#ffe4ec" />
                              <stop offset="35%" stopColor="#fb7185" />
                              <stop offset="76%" stopColor="#e11d48" />
                              <stop offset="100%" stopColor="#9f1239" />
                            </radialGradient>
                          </defs>
                          <path
                            d="M 160 272 C 154 268 18 182 18 94 C 18 42 58 14 106 14 C 134 14 150 32 160 54 C 170 32 186 14 214 14 C 262 14 302 42 302 94 C 302 182 166 268 160 272 Z"
                            fill="url(#mr-diary-heart-grad)"
                            stroke="rgba(255,241,242,0.82)"
                            strokeWidth="3.5"
                          />
                          <ellipse cx="98" cy="70" rx="38" ry="20" transform="rotate(-24 98 70)" fill="rgba(255,255,255,0.28)" />
                        </svg>
                        <div className="relative z-10 w-[68%] h-[56%] mb-[8%] flex items-center justify-center overflow-y-auto th-heart-scrollbar px-2 py-1">
                          <p
                            className={`special-script text-white text-center whitespace-pre-wrap break-words font-semibold ${
                              (state.diary_text || '').length > 220
                                ? 'text-xs sm:text-sm leading-snug'
                                : (state.diary_text || '').length > 90
                                ? 'text-sm sm:text-base leading-snug'
                                : 'text-base sm:text-xl leading-relaxed'
                            }`}
                            style={{ textShadow: '0 1px 6px rgba(76,5,25,0.72)' }}
                          >
                            {state.diary_text || 'Write your thoughts... they save inside this heart ❤️'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#8d6741]/25">
                    {diaryMode === 'write' ? (
                      <button
                        type="button"
                        disabled={diarySaving}
                        onClick={handleSaveDiary}
                        className="min-h-[42px] px-5 rounded-full bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white text-xs font-bold shadow touch-manipulation disabled:opacity-50"
                      >
                        {diarySaving ? 'Saving...' : 'Keep in Heart ❤️'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setDiaryInput(state.diary_text || '');
                          setDiaryMode('write');
                        }}
                        className="min-h-[42px] px-5 rounded-full bg-[#6d3221] hover:bg-[#572517] text-amber-50 text-xs font-bold shadow touch-manipulation"
                      >
                        ✏️ Edit
                      </button>
                    )}

                    {state.diary_text && diaryMode === 'write' && (
                      <button
                        type="button"
                        onClick={() => setDiaryMode('read')}
                        className="min-h-[42px] px-4 rounded-full bg-amber-900/15 hover:bg-amber-900/25 text-[#3a1f10] text-xs font-bold touch-manipulation"
                      >
                        View in Heart ❤️
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {notice && (
          <div className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-[#15101b]/95 border border-amber-200/45 text-amber-100 text-xs font-semibold shadow-2xl">
            {notice}
          </div>
        )}
      </div>
    </div>
  );
}
