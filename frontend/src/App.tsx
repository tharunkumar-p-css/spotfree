import React, { useState, useEffect, useRef, useMemo } from 'react';
import HeartPuzzleSurprise from './HeartPuzzleSurprise';
import TreasureHunt from './TreasureHunt';
import MidnightRoom from './MidnightRoom';
import CatchHeartsGame from './CatchHeartsGame';
import MemoryMatchGame from './MemoryMatchGame';
import TimeCapsule from './TimeCapsule';

interface Song {
  id: number;
  title: string;
  artist: string;
  file_path: string;
  duration?: number | null;
  audio_url?: string | null;
}

interface AdminStatus {
  admin_required: boolean;
  authorized: boolean;
  allow_local_upload: boolean;
  audio_base_url_configured: boolean;
}

interface SpecialSectionStatus {
  id: 'jan8' | 'jan9' | 'jan10';
  label: string;
  emoji: string;
  tagline: string;
  open_date: string;
  date_unlocked: boolean;
  early_unlocked: boolean;
  unlocked: boolean;
  attempts_used: number;
  attempts_remaining: number;
  max_attempts: number;
  locked_out: boolean;
  lockout_message?: string | null;
  letter?: string | null;
}

interface SpecialStatusPayload {
  ist_now: string;
  ist_date: string;
  birthday_year: number;
  birthday_target_iso: string;
  countdown_ms: number;
  is_birthday: boolean;
  birthday_message?: string | null;
  sections: SpecialSectionStatus[];
}

interface HiddenHeartItem {
  id: number;
  number: string;
  is_final: boolean;
  unlocked: boolean;
  message?: string | null;
  final_signature?: string | null;
}

interface HeartsStatusPayload {
  unlocked_count: number;
  total_count: number;
  hearts: HiddenHeartItem[];
}

interface MuseumArtworkItem {
  id: number;
  number: string;
  title: string;
  description: string;
  why_drew: string;
  images: string[];
  is_paired: boolean;
  explored: boolean;
  available: boolean;
}

interface MuseumStatePayload {
  visible?: boolean;
  stage: number;
  symbol_found: boolean;
  riddle_solved: boolean;
  key_found: boolean;
  door_unlocked: boolean;
  explored: number[];
  explored_count: number;
  total_artworks: number;
  final_room_unlocked: boolean;
  riddle_question?: string | null;
  riddle_hints?: string[];
  artworks: MuseumArtworkItem[];
  final_letter?: string | null;
  token?: string;
}

const MUSEUM_DECOR_PARTICLES = [
  { char: '💝', left: '9%', dur: '14s', delay: '0s', size: 'text-base sm:text-lg' },
  { char: '✨', left: '24%', dur: '12s', delay: '2.2s', size: 'text-xs sm:text-sm' },
  { char: '💝', left: '46%', dur: '15s', delay: '1.1s', size: 'text-lg sm:text-xl' },
  { char: '✨', left: '67%', dur: '11.5s', delay: '3.4s', size: 'text-sm' },
  { char: '💝', left: '84%', dur: '13.5s', delay: '0.7s', size: 'text-base sm:text-lg' },
];

const HIDDEN_HEART_DECORATIONS = [
  { char: '💝', left: '8%', dur: '13s', delay: '0s', size: 'text-lg sm:text-xl' },
  { char: '✨', left: '22%', dur: '11s', delay: '2.5s', size: 'text-sm sm:text-base' },
  { char: '💝', left: '38%', dur: '15s', delay: '1.2s', size: 'text-xl sm:text-2xl' },
  { char: '✨', left: '54%', dur: '12s', delay: '3.8s', size: 'text-base' },
  { char: '💝', left: '72%', dur: '14s', delay: '0.8s', size: 'text-lg sm:text-xl' },
  { char: '💝', left: '88%', dur: '12.5s', delay: '4.2s', size: 'text-xl' },
];

const FALLBACK_HEARTS: HiddenHeartItem[] = Array.from({ length: 10 }, (_, idx) => ({
  id: idx + 1,
  number: String(idx + 1).padStart(2, '0'),
  is_final: idx + 1 === 10,
  unlocked: false,
  message: null,
  final_signature: null,
}));

const BIRTHDAY_CELEBRATION_MSG = "Finally, it's your special day, my Angry Bird! ❤️🎂";
const SPECIAL_HEART_PARTICLES = [
  { char: '💗', left: '6%', dur: '11s', delay: '0s', size: 'text-xl' },
  { char: '💞', left: '16%', dur: '14s', delay: '2s', size: 'text-2xl' },
  { char: '🫰🏻', left: '28%', dur: '13s', delay: '4s', size: 'text-xl' },
  { char: '❤️', left: '42%', dur: '10s', delay: '1s', size: 'text-lg' },
  { char: '🫶🏻', left: '56%', dur: '15s', delay: '3s', size: 'text-2xl' },
  { char: '💗', left: '68%', dur: '12s', delay: '5s', size: 'text-xl' },
  { char: '💞', left: '80%', dur: '13s', delay: '1.5s', size: 'text-2xl' },
  { char: '❤️', left: '91%', dur: '11s', delay: '3.5s', size: 'text-xl' },
];
const SPECIAL_BURST_HEARTS = [
  { char: '💗', tx: '-130px', ty: '-180px', rot: '-18deg', delay: '0.15s' },
  { char: '💞', tx: '-75px', ty: '-220px', rot: '12deg', delay: '0.25s' },
  { char: '❤️', tx: '-15px', ty: '-240px', rot: '-8deg', delay: '0.2s' },
  { char: '🫶🏻', tx: '45px', ty: '-225px', rot: '15deg', delay: '0.3s' },
  { char: '🫰🏻', tx: '105px', ty: '-195px', rot: '22deg', delay: '0.18s' },
  { char: '💗', tx: '145px', ty: '-145px', rot: '-14deg', delay: '0.35s' },
  { char: '💞', tx: '-105px', ty: '-135px', rot: '16deg', delay: '0.4s' },
  { char: '❤️', tx: '85px', ty: '-155px', rot: '-20deg', delay: '0.45s' },
];

const PRODUCTION_API_URL = 'https://spotfree.pythonanywhere.com/api';

function resolveApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (typeof window === 'undefined') return PRODUCTION_API_URL;
  const { hostname, port, origin, protocol } = window.location;
  if (protocol === 'file:') return PRODUCTION_API_URL;
  if (hostname === 'spotfree.pythonanywhere.com') return `${origin}/api`;
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return port === '5173' ? '/api' : `${origin}/api`;
  }
  return PRODUCTION_API_URL;
}

const API_BASE_URL = resolveApiBaseUrl();

export default function App() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [isLoop, setIsLoop] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'favorites' | 'anirudh' | 'yuvan' | 'ashu' | 'special' | 'little-new-world' | 'midnight-room' | 'catch-my-hearts' | 'memory-match' | 'time-capsule'>('all');
  const [favorites, setFavorites] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('spotfree_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [ashuIds, setAshuIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('spotfree_ashu_ids');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Admin & Add/Edit modal states
  const [adminToken, setAdminToken] = useState<string>(() => {
    try {
      return localStorage.getItem('spotfree_admin_token') || '';
    } catch {
      return '';
    }
  });
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({
    admin_required: false,
    authorized: true,
    allow_local_upload: true,
    audio_base_url_configured: false,
  });
  const [showAdminModal, setShowAdminModal] = useState<boolean>(false);
  const [adminTokenInput, setAdminTokenInput] = useState<string>(adminToken);
  const [bulkBaseUrl, setBulkBaseUrl] = useState<string>('');
  const [adminBusy, setAdminBusy] = useState<boolean>(false);

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [addMode, setAddMode] = useState<'url' | 'file'>('url');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newArtist, setNewArtist] = useState<string>('');
  const [newAudioUrl, setNewAudioUrl] = useState<string>('');

  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editArtist, setEditArtist] = useState<string>('');
  const [editAudioUrl, setEditAudioUrl] = useState<string>('');

  // Special Collection (Birthday Surprise) state
  const [specialTokens, setSpecialTokens] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('spotfree_special_tokens');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [specialStatus, setSpecialStatus] = useState<SpecialStatusPayload | null>(null);
  const [specialOffsetMs, setSpecialOffsetMs] = useState<number>(0);
  const [countdown, setCountdown] = useState<{ days: number; hours: number; minutes: number; seconds: number; reachedZero: boolean }>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    reachedZero: false,
  });
  const [specialPasswords, setSpecialPasswords] = useState<Record<string, string>>({ jan8: '', jan9: '', jan10: '' });
  const [showSpecialPassword, setShowSpecialPassword] = useState<Record<string, boolean>>({});
  const [specialFeedback, setSpecialFeedback] = useState<Record<string, { error?: string; loading?: boolean }>>({});
  const [revealingSection, setRevealingSection] = useState<SpecialSectionStatus | null>(null);

  // 10 Hidden Hearts – Ennodaiya Angry Bird state
  const [heartTokens, setHeartTokens] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('spotfree_heart_tokens');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [heartsStatus, setHeartsStatus] = useState<HeartsStatusPayload | null>(null);
  const [arrowFound, setArrowFound] = useState<boolean>(false);
  const [arrowArmed, setArrowArmed] = useState<boolean>(false);
  const [arrowDrag, setArrowDrag] = useState<{ active: boolean; x: number; y: number; hoverHeartId: number | null }>({
    active: false,
    x: 0,
    y: 0,
    hoverHeartId: null,
  });
  const [strikingHeartId, setStrikingHeartId] = useState<number | null>(null);
  const [heartHint, setHeartHint] = useState<string | null>(null);
  const [activeHeartModal, setActiveHeartModal] = useState<HiddenHeartItem | null>(null);
  const [openClues, setOpenClues] = useState<Record<string, boolean>>({});

  // Secret Love Museum state
  const [museumToken, setMuseumToken] = useState<string>(() => {
    try {
      return localStorage.getItem('spotfree_museum_token') || '';
    } catch {
      return '';
    }
  });
  const [museumState, setMuseumState] = useState<MuseumStatePayload | null>(null);
  const [symbolGlowing, setSymbolGlowing] = useState<boolean>(false);
  const [museumRiddleAnswer, setMuseumRiddleAnswer] = useState<string>('');
  const [museumRiddleMsg, setMuseumRiddleMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [museumRiddleBusy, setMuseumRiddleBusy] = useState<boolean>(false);
  const [museumHintVisible, setMuseumHintVisible] = useState<boolean>(false);
  const [museumSceneMsg, setMuseumSceneMsg] = useState<string | null>(null);
  const [museumKeyDiscoveredFlash, setMuseumKeyDiscoveredFlash] = useState<boolean>(false);
  const [museumKeyArmed, setMuseumKeyArmed] = useState<boolean>(false);
  const [museumKeyDrag, setMuseumKeyDrag] = useState<{ active: boolean; x: number; y: number; overKeyhole: boolean }>({
    active: false,
    x: 0,
    y: 0,
    overKeyhole: false,
  });
  const [museumDoorOpening, setMuseumDoorOpening] = useState<boolean>(false);
  const [museumWelcomeBanner, setMuseumWelcomeBanner] = useState<boolean>(false);
  const [activeMuseumArtwork, setActiveMuseumArtwork] = useState<MuseumArtworkItem | null>(null);
  const [artworkZoom, setArtworkZoom] = useState<number>(1);
  const [showWhyDrew, setShowWhyDrew] = useState<boolean>(false);
  const [showFinalMuseumLetter, setShowFinalMuseumLetter] = useState<boolean>(false);
  const [curatorEditArt, setCuratorEditArt] = useState<MuseumArtworkItem | null>(null);
  const [curatorArtTitle, setCuratorArtTitle] = useState<string>('');
  const [curatorArtDesc, setCuratorArtDesc] = useState<string>('');
  const [curatorArtWhy, setCuratorArtWhy] = useState<string>('');
  const [showCuratorConfig, setShowCuratorConfig] = useState<boolean>(false);
  const [curatorRiddleQ, setCuratorRiddleQ] = useState<string>('');
  const [curatorRiddleHints, setCuratorRiddleHints] = useState<string>('');
  const [curatorFinalLetter, setCuratorFinalLetter] = useState<string>('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const birthdayRefetchedRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const museumKeyStartRef = useRef<{ x: number; y: number } | null>(null);
  const artworkSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const artworkPinchDistRef = useRef<number | null>(null);

  const adminHeaders = (tokenOverride?: string): Record<string, string> => {
    const token = (tokenOverride !== undefined ? tokenOverride : adminToken).trim();
    return token ? { 'X-Admin-Token': token } : {};
  };

  const specialHeaders = (tokensOverride?: Record<string, string>): Record<string, string> => {
    const map = tokensOverride !== undefined ? tokensOverride : specialTokens;
    const joined = Object.values(map).filter(Boolean).join(',');
    return joined ? { 'X-Special-Tokens': joined } : {};
  };

  const heartsHeaders = (tokensOverride?: Record<string, string>): Record<string, string> => {
    const map = tokensOverride !== undefined ? tokensOverride : heartTokens;
    const joined = Object.values(map).filter(Boolean).join(',');
    return joined ? { 'X-Special-Hearts': joined } : {};
  };

  const museumHeaders = (tokOverride?: string): Record<string, string> => {
    const tok = (tokOverride !== undefined ? tokOverride : museumToken).trim();
    return tok ? { 'X-Museum-Token': tok } : {};
  };

  const museumImageUrl = (filename: string): string => {
    const tok = (museumState?.token || museumToken || '').trim();
    return `${API_BASE_URL}/special/museum/artworks/${encodeURIComponent(filename)}${tok ? `?mt=${encodeURIComponent(tok)}` : ''}`;
  };

  const fetchMuseumState = async (tokOverride?: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/special/museum/state`, {
        headers: museumHeaders(tokOverride),
      });
      if (res.ok) {
        const data: MuseumStatePayload = await res.json();
        setMuseumState(data);
        if (data.token && !museumToken) {
          setMuseumToken(data.token);
        }
      }
    } catch (err) {
      console.warn('Could not fetch museum state:', err);
    }
  };

  const fetchSongs = async (tokensOverride?: Record<string, string>) => {
    try {
      const res = await fetch(`${API_BASE_URL}/songs`, {
        headers: specialHeaders(tokensOverride),
      });
      if (res.ok) {
        const data = await res.json();
        setSongs(data);
      } else {
        setUploadError(`Failed to load songs (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error('Failed to fetch songs:', err);
      setUploadError('Unable to reach the SpotFree backend API.');
    }
  };

  const fetchSpecialStatus = async (tokensOverride?: Record<string, string>) => {
    try {
      const res = await fetch(`${API_BASE_URL}/special/status`, {
        headers: specialHeaders(tokensOverride),
      });
      if (res.ok) {
        const data: SpecialStatusPayload = await res.json();
        setSpecialStatus(data);
        const serverNow = Date.parse(data.ist_now);
        if (!Number.isNaN(serverNow)) {
          setSpecialOffsetMs(serverNow - Date.now());
        }
      }
    } catch (err) {
      console.warn('Could not fetch special status:', err);
    }
  };

  const fetchHeartsStatus = async (tokensOverride?: Record<string, string>) => {
    try {
      const res = await fetch(`${API_BASE_URL}/special/hearts/status`, {
        headers: heartsHeaders(tokensOverride),
      });
      if (res.ok) {
        const data: HeartsStatusPayload = await res.json();
        setHeartsStatus(data);
      }
    } catch (err) {
      console.warn('Could not fetch hidden hearts status:', err);
    }
  };

  const fetchAdminStatus = async (tokenOverride?: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/status`, {
        headers: adminHeaders(tokenOverride),
      });
      if (res.ok) {
        const data: AdminStatus = await res.json();
        setAdminStatus(data);
        if (!data.allow_local_upload) {
          setAddMode('url');
        }
      }
    } catch {
      // Ignore if backend is an older version without /admin/status
    }
  };

  useEffect(() => {
    fetchSongs();
    fetchAdminStatus();
    fetchSpecialStatus();
    fetchHeartsStatus();
    fetchMuseumState();
  }, []);

  useEffect(() => {
    localStorage.setItem('spotfree_special_tokens', JSON.stringify(specialTokens));
  }, [specialTokens]);

  useEffect(() => {
    localStorage.setItem('spotfree_heart_tokens', JSON.stringify(heartTokens));
  }, [heartTokens]);

  useEffect(() => {
    if (museumToken) {
      localStorage.setItem('spotfree_museum_token', museumToken);
    } else {
      localStorage.removeItem('spotfree_museum_token');
    }
  }, [museumToken]);

  useEffect(() => {
    if (activeFilter === 'special') {
      fetchSpecialStatus();
      fetchHeartsStatus();
      fetchMuseumState();
    }
  }, [activeFilter]);

  useEffect(() => {
    const computeFallbackTargetMs = (): number => {
      const istMs = Date.now() + 5.5 * 3600 * 1000;
      const istDate = new Date(istMs);
      const yr = istDate.getUTCMonth() === 11 ? istDate.getUTCFullYear() + 1 : istDate.getUTCFullYear();
      return Date.UTC(yr, 0, 10, 0, 0, 0) - 5.5 * 3600 * 1000;
    };

    const tick = () => {
      const targetMs = specialStatus?.birthday_target_iso
        ? Date.parse(specialStatus.birthday_target_iso)
        : computeFallbackTargetMs();
      const istNowMs = Date.now() + specialOffsetMs;
      const diff = targetMs - istNowMs;
      if (diff <= 0 || specialStatus?.is_birthday) {
        setCountdown({ days: 0, hours: 0, minutes: 0, seconds: 0, reachedZero: true });
        if (!birthdayRefetchedRef.current && specialStatus && !specialStatus.is_birthday) {
          birthdayRefetchedRef.current = true;
          fetchSpecialStatus();
          fetchSongs();
        }
        return;
      }
      const totalSec = Math.floor(diff / 1000);
      setCountdown({
        days: Math.floor(totalSec / 86400),
        hours: Math.floor((totalSec % 86400) / 3600),
        minutes: Math.floor((totalSec % 3600) / 60),
        seconds: totalSec % 60,
        reachedZero: false,
      });
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [specialStatus, specialOffsetMs]);

  useEffect(() => {
    localStorage.setItem('spotfree_favorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('spotfree_ashu_ids', JSON.stringify(ashuIds));
  }, [ashuIds]);

  useEffect(() => {
    if (currentSong && audioRef.current) {
      let streamUrl = currentSong.audio_url || `${API_BASE_URL}/songs/${currentSong.id}/stream`;
      if (!currentSong.audio_url && songSpecialSection(currentSong)) {
        const joined = Object.values(specialTokens).filter(Boolean).join(',');
        if (joined) {
          streamUrl += `?st=${encodeURIComponent(joined)}`;
        }
      }
      audioRef.current.src = streamUrl;
      audioRef.current.play().then(() => {
        setIsPlaying(true);
      }).catch(err => {
        console.warn('Autoplay prevented or playback error:', err);
        setIsPlaying(false);
      });
    }
  }, [currentSong]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const toggleFavorite = (songId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFavorites(prev =>
      prev.includes(songId) ? prev.filter(id => id !== songId) : [...prev, songId]
    );
  };

  const songSpecialSection = (song: Song): 'jan8' | 'jan9' | 'jan10' | null => {
    const text = `${song.artist || ''} ${song.title || ''}`.toLowerCase();
    if (!text.includes('special')) return null;
    if (text.includes('jan 10') || text.includes('jan10') || text.includes('january 10')) return 'jan10';
    if (text.includes('jan 9') || text.includes('jan9') || text.includes('january 9')) return 'jan9';
    if (text.includes('jan 8') || text.includes('jan8') || text.includes('january 8')) return 'jan8';
    return 'jan8';
  };

  const handleSpecialUnlock = async (sectionId: 'jan8' | 'jan9' | 'jan10', e: React.FormEvent) => {
    e.preventDefault();
    const pwd = specialPasswords[sectionId] || '';
    if (!pwd.trim()) {
      setSpecialFeedback(prev => ({ ...prev, [sectionId]: { error: 'Please enter your secret password 💗', loading: false } }));
      return;
    }
    setSpecialFeedback(prev => ({ ...prev, [sectionId]: { loading: true } }));
    try {
      const res = await fetch(`${API_BASE_URL}/special/unlock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...specialHeaders(),
        },
        body: JSON.stringify({ section: sectionId, password: pwd }),
      });
      const data = await res.json();
      if (data.status) {
        setSpecialStatus(data.status);
      }
      if (res.ok && data.unlocked) {
        const nextTokens = data.token ? { ...specialTokens, [sectionId]: data.token } : specialTokens;
        setSpecialTokens(nextTokens);
        setSpecialPasswords(prev => ({ ...prev, [sectionId]: '' }));
        setSpecialFeedback(prev => ({ ...prev, [sectionId]: {} }));
        await fetchSongs(nextTokens);
        const unlockedSec = (data.status?.sections || []).find((s: SpecialSectionStatus) => s.id === sectionId) || null;
        if (unlockedSec) {
          setRevealingSection(unlockedSec);
        }
      } else {
        setSpecialFeedback(prev => ({
          ...prev,
          [sectionId]: { error: data.message || 'Incorrect password', loading: false },
        }));
      }
    } catch {
      setSpecialFeedback(prev => ({
        ...prev,
        [sectionId]: { error: 'Network error while unlocking. Please try again.', loading: false },
      }));
    }
  };

  const handleSpecialLock = async (sectionId: 'jan8' | 'jan9' | 'jan10') => {
    const nextTokens = { ...specialTokens };
    delete nextTokens[sectionId];
    setSpecialTokens(nextTokens);
    if (revealingSection?.id === sectionId) {
      setRevealingSection(null);
    }
    if (currentSong && songSpecialSection(currentSong) === sectionId) {
      if (audioRef.current) audioRef.current.pause();
      setIsPlaying(false);
      setCurrentSong(null);
    }
    try {
      const res = await fetch(`${API_BASE_URL}/special/lock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...specialHeaders(nextTokens),
        },
        body: JSON.stringify({ section: sectionId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.status) setSpecialStatus(data.status);
      }
    } catch {
      // Local token cleared even if offline
    }
    await fetchSongs(nextTokens);
  };

  const findHeartIdAtPoint = (clientX: number, clientY: number): number | null => {
    const elems = document.elementsFromPoint(clientX, clientY);
    for (const el of elems) {
      const target = (el as HTMLElement).closest?.('[data-hidden-heart-id]') as HTMLElement | null;
      if (target) {
        const parsed = parseInt(target.getAttribute('data-hidden-heart-id') || '', 10);
        if (!Number.isNaN(parsed)) return parsed;
      }
    }
    return null;
  };

  const triggerHeartUnlock = async (heartId: number) => {
    const heartsList = heartsStatus?.hearts || FALLBACK_HEARTS;
    const targetHeart = heartsList.find(h => h.id === heartId);
    if (targetHeart?.unlocked) {
      setActiveHeartModal(targetHeart);
      return;
    }

    setHeartHint(null);
    setArrowArmed(false);
    setStrikingHeartId(heartId);

    try {
      const res = await fetch(`${API_BASE_URL}/special/hearts/unlock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...heartsHeaders(),
        },
        body: JSON.stringify({ heart_id: heartId }),
      });
      const data = await res.json();
      setTimeout(() => {
        setStrikingHeartId(null);
        if (res.ok && data.unlocked) {
          if (data.token) {
            setHeartTokens(prev => ({ ...prev, [String(heartId)]: data.token }));
          }
          if (data.status) {
            setHeartsStatus(data.status);
          }
          if (data.heart) {
            setActiveHeartModal(data.heart);
          }
        }
      }, 650);
    } catch {
      setTimeout(() => {
        setStrikingHeartId(null);
        setHeartHint('Could not unlock right now. Please check your connection and try again.');
      }, 400);
    }
  };

  const handleHeartClick = (heart: HiddenHeartItem) => {
    if (heart.unlocked) {
      setHeartHint(null);
      setActiveHeartModal(heart);
      return;
    }
    if (!arrowFound) {
      setHeartHint('This 💝 lock is sealed… explore the dark burgundy sky to discover the hidden silver Cupid arrow first.');
      return;
    }
    if (arrowArmed) {
      triggerHeartUnlock(heart.id);
    } else {
      setHeartHint('Drag the glowing silver Cupid arrow onto any locked 💝 heart — or tap the arrow first to aim and tap a heart.');
    }
  };

  useEffect(() => {
    if (!arrowDrag.active) return;

    const handleMove = (e: PointerEvent) => {
      const hovered = findHeartIdAtPoint(e.clientX, e.clientY);
      setArrowDrag({ active: true, x: e.clientX, y: e.clientY, hoverHeartId: hovered });
    };

    const handleUp = (e: PointerEvent) => {
      const droppedId = findHeartIdAtPoint(e.clientX, e.clientY);
      const start = dragStartRef.current;
      const movedDist = start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) : 999;
      dragStartRef.current = null;
      setArrowDrag({ active: false, x: 0, y: 0, hoverHeartId: null });

      if (droppedId !== null) {
        triggerHeartUnlock(droppedId);
      } else if (movedDist < 10) {
        setArrowArmed(prev => !prev);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [arrowDrag.active, heartsStatus, heartTokens]);

  const playMuseumUnlockChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + idx * 0.14 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.75);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.14);
        osc.stop(ctx.currentTime + idx * 0.14 + 0.8);
      });
    } catch {
      // Optional sound effect
    }
  };

  const advanceMuseumStage = async (action: string, exhibitId?: number) => {
    try {
      const res = await fetch(`${API_BASE_URL}/special/museum/stage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...museumHeaders(),
        },
        body: JSON.stringify({ action, exhibit_id: exhibitId }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (action === 'reset') {
          setMuseumToken('');
        } else if (data.token) {
          setMuseumToken(data.token);
        }
        if (data.state) {
          setMuseumState(data.state);
          if (activeMuseumArtwork && data.state.artworks) {
            const refreshed = data.state.artworks.find((a: MuseumArtworkItem) => a.id === activeMuseumArtwork.id);
            if (refreshed) setActiveMuseumArtwork(refreshed);
          }
        }
      }
      return data;
    } catch (err) {
      console.warn('Museum stage error:', err);
      return null;
    }
  };

  const handleDiscoverMuseumSymbol = async () => {
    setSymbolGlowing(true);
    setTimeout(async () => {
      await advanceMuseumStage('discover_symbol');
      setSymbolGlowing(false);
    }, 900);
  };

  const handleSubmitMuseumRiddle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!museumRiddleAnswer.trim()) {
      setMuseumRiddleMsg({ text: 'Type your answer first 💝', ok: false });
      return;
    }
    setMuseumRiddleBusy(true);
    setMuseumRiddleMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/special/museum/riddle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...museumHeaders(),
        },
        body: JSON.stringify({ answer: museumRiddleAnswer }),
      });
      const data = await res.json();
      if (res.ok && data.solved) {
        playMuseumUnlockChime();
        if (data.token) setMuseumToken(data.token);
        setMuseumRiddleMsg({ text: data.message, ok: true });
        setMuseumRiddleAnswer('');
        setTimeout(() => {
          if (data.state) setMuseumState(data.state);
          setMuseumRiddleMsg(null);
        }, 1200);
      } else {
        setMuseumRiddleMsg({ text: data.message || 'Try again 💝', ok: false });
      }
    } catch {
      setMuseumRiddleMsg({ text: 'Network error. Try again 💝', ok: false });
    } finally {
      setMuseumRiddleBusy(false);
    }
  };

  const handleFindMuseumKey = async () => {
    playMuseumUnlockChime();
    setMuseumKeyDiscoveredFlash(true);
    setMuseumSceneMsg('You found the key! But something is still waiting to be unlocked... 💝');
    await advanceMuseumStage('find_key');
  };

  const handleOpenMuseumDoor = async () => {
    if (museumDoorOpening) return;
    setMuseumKeyArmed(false);
    setMuseumDoorOpening(true);
    playMuseumUnlockChime();
    const resData = await advanceMuseumStage('unlock_door');
    setTimeout(() => {
      setMuseumDoorOpening(false);
      setMuseumWelcomeBanner(true);
      if (resData?.state) setMuseumState(resData.state);
    }, 1750);
  };

  const openMuseumArtwork = async (art: MuseumArtworkItem) => {
    if (!art.available) return;
    setArtworkZoom(1);
    setShowWhyDrew(false);
    setActiveMuseumArtwork(art);
    if (!art.explored) {
      await advanceMuseumStage('explore_artwork', art.id);
    }
  };

  const navigateArtwork = async (dir: -1 | 1) => {
    if (!activeMuseumArtwork || !museumState?.artworks) return;
    const list = museumState.artworks;
    const idx = list.findIndex(a => a.id === activeMuseumArtwork.id);
    const next = list[idx + dir];
    if (next && next.available) {
      await openMuseumArtwork(next);
    }
  };

  const handleSaveCuratorArtwork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curatorEditArt) return;
    try {
      const res = await fetch(`${API_BASE_URL}/special/museum/artworks/${curatorEditArt.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders(),
        },
        body: JSON.stringify({
          title: curatorArtTitle.trim() || curatorEditArt.title,
          description: curatorArtDesc.trim(),
          why_drew: curatorArtWhy.trim(),
        }),
      });
      if (res.ok) {
        await fetchMuseumState();
        if (activeMuseumArtwork?.id === curatorEditArt.id) {
          setActiveMuseumArtwork({
            ...activeMuseumArtwork,
            title: curatorArtTitle.trim() || curatorEditArt.title,
            description: curatorArtDesc.trim(),
            why_drew: curatorArtWhy.trim(),
          });
        }
        setCuratorEditArt(null);
      }
    } catch (err) {
      console.warn('Could not save artwork metadata:', err);
    }
  };

  const handleSaveCuratorConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE_URL}/special/museum/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders(),
        },
        body: JSON.stringify({
          riddle_question: curatorRiddleQ.trim(),
          riddle_hints: curatorRiddleHints,
          final_letter: curatorFinalLetter.trim(),
        }),
      });
      if (res.ok) {
        await fetchMuseumState();
        setShowCuratorConfig(false);
      }
    } catch (err) {
      console.warn('Could not save museum config:', err);
    }
  };

  useEffect(() => {
    if (!museumKeyDrag.active) return;

    const checkKeyhole = (x: number, y: number): boolean => {
      const elems = document.elementsFromPoint(x, y);
      return elems.some(el => Boolean((el as HTMLElement).closest?.('[data-museum-keyhole]')));
    };

    const onMove = (e: PointerEvent) => {
      setMuseumKeyDrag({
        active: true,
        x: e.clientX,
        y: e.clientY,
        overKeyhole: checkKeyhole(e.clientX, e.clientY),
      });
    };

    const onUp = (e: PointerEvent) => {
      const droppedOnHole = checkKeyhole(e.clientX, e.clientY);
      const start = museumKeyStartRef.current;
      const dist = start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) : 999;
      museumKeyStartRef.current = null;
      setMuseumKeyDrag({ active: false, x: 0, y: 0, overKeyhole: false });
      if (droppedOnHole) {
        handleOpenMuseumDoor();
      } else if (dist < 10) {
        setMuseumKeyArmed(prev => !prev);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [museumKeyDrag.active, museumDoorOpening, museumToken]);

  const isSongInAshu = (song: Song | null): boolean => {
    if (!song) return false;
    return (
      (song.artist || '').toLowerCase().includes('ashu') ||
      (song.title || '').toLowerCase().includes('ashu') ||
      ashuIds.includes(song.id)
    );
  };

  const toggleAshuCollection = async (song: Song | null, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!song) return;
    const currentlyInAshu = isSongInAshu(song);

    setAshuIds(prev =>
      currentlyInAshu ? prev.filter(id => id !== song.id) : (prev.includes(song.id) ? prev : [...prev, song.id])
    );

    if (!adminStatus.admin_required || adminStatus.authorized) {
      const hasAshuText = (song.artist || '').toLowerCase().includes('ashu');
      let nextArtist = song.artist || 'Unknown Artist';
      if (!currentlyInAshu && !hasAshuText) {
        nextArtist = nextArtist && nextArtist !== 'Unknown Artist' ? `Ashu - ${nextArtist}` : 'Ashu';
      } else if (currentlyInAshu && hasAshuText) {
        nextArtist = song.artist.replace(/^Ashu\s*[-•:]\s*/i, '').trim() || 'Unknown Artist';
      } else {
        return;
      }

      try {
        const res = await fetch(`${API_BASE_URL}/songs/${song.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...adminHeaders(),
          },
          body: JSON.stringify({ artist: nextArtist }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.song) {
            setSongs(prev => prev.map(item => (item.id === song.id ? data.song : item)));
            if (currentSong?.id === song.id) {
              setCurrentSong(data.song);
            }
          }
        }
      } catch (err) {
        console.warn('Could not sync Ashu Collection update to server:', err);
      }
    }
  };

  const playSong = (song: Song) => {
    setUploadError(null);
    if (currentSong?.id === song.id) {
      togglePlayPause();
    } else {
      setCurrentSong(song);
    }
  };

  const togglePlayPause = () => {
    if (!audioRef.current || !currentSong) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => {
        setIsPlaying(true);
      }).catch(console.error);
    }
  };

  const anirudhCount = useMemo(() => {
    return songs.filter(s => s.artist.toLowerCase().includes('anirudh') || s.title.toLowerCase().includes('anirudh')).length;
  }, [songs]);

  const yuvanCount = useMemo(() => {
    return songs.filter(s => s.artist.toLowerCase().includes('yuvan') || s.title.toLowerCase().includes('yuvan')).length;
  }, [songs]);

  const ashuCount = useMemo(() => {
    return songs.filter(s =>
      (s.artist || '').toLowerCase().includes('ashu') ||
      (s.title || '').toLowerCase().includes('ashu') ||
      ashuIds.includes(s.id)
    ).length;
  }, [songs, ashuIds]);

  const specialCount = useMemo(() => {
    return songs.filter(s =>
      (s.artist || '').toLowerCase().includes('special') ||
      (s.title || '').toLowerCase().includes('special')
    ).length;
  }, [songs]);

  const filteredSongs = useMemo(() => {
    return songs.filter(song => {
      if (activeFilter !== 'special' && songSpecialSection(song)) {
        return false;
      }
      const matchesSearch = song.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        song.artist.toLowerCase().includes(searchQuery.toLowerCase());

      let matchesFilter = true;
      if (activeFilter === 'favorites') {
        matchesFilter = favorites.includes(song.id);
      } else if (activeFilter === 'anirudh') {
        matchesFilter = song.artist.toLowerCase().includes('anirudh') || song.title.toLowerCase().includes('anirudh');
      } else if (activeFilter === 'yuvan') {
        matchesFilter = song.artist.toLowerCase().includes('yuvan') || song.title.toLowerCase().includes('yuvan');
      } else if (activeFilter === 'ashu') {
        matchesFilter = isSongInAshu(song);
      } else if (activeFilter === 'special') {
        matchesFilter = (song.artist || '').toLowerCase().includes('special') || (song.title || '').toLowerCase().includes('special');
      }

      return matchesSearch && matchesFilter;
    });
  }, [songs, searchQuery, activeFilter, favorites, ashuIds]);

  const handleNextTrack = () => {
    if (songs.length === 0) return;
    if (isShuffle) {
      const randomIndex = Math.floor(Math.random() * songs.length);
      setCurrentSong(songs[randomIndex]);
    } else if (currentSong) {
      const currentIndex = songs.findIndex(s => s.id === currentSong.id);
      const nextIndex = (currentIndex + 1) % songs.length;
      setCurrentSong(songs[nextIndex]);
    } else {
      setCurrentSong(songs[0]);
    }
  };

  const handlePrevTrack = () => {
    if (songs.length === 0) return;
    if (currentSong) {
      const currentIndex = songs.findIndex(s => s.id === currentSong.id);
      const prevIndex = (currentIndex - 1 + songs.length) % songs.length;
      setCurrentSong(songs[prevIndex]);
    } else {
      setCurrentSong(songs[0]);
    }
  };

  const handleSongEnd = () => {
    if (isLoop && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play();
    } else {
      handleNextTrack();
    }
  };

  const handleUploadFile = async (file: File) => {
    if (!file) return;
    const allowed = ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.webm', '.opus'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!allowed.includes(ext)) {
      setUploadError('Invalid file type. Please upload MP3, WAV, FLAC, M4A, OGG, WEBM, or OPUS audio files.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setStatusMessage(null);

    const formData = new FormData();
    formData.append('file', file);
    if (newTitle.trim()) formData.append('title', newTitle.trim());
    if (newArtist.trim()) formData.append('artist', newArtist.trim());

    try {
      const res = await fetch(`${API_BASE_URL}/songs/upload`, {
        method: 'POST',
        headers: adminHeaders(),
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        await fetchSongs();
        if (data.song) {
          setCurrentSong(data.song);
        }
        setShowAddModal(false);
        setNewTitle('');
        setNewArtist('');
        setStatusMessage('Song uploaded successfully.');
      } else {
        const errData = await res.json().catch(() => ({}));
        setUploadError(errData.detail || `Upload failed (HTTP ${res.status}).`);
      }
    } catch (err: any) {
      setUploadError('Error uploading file: ' + (err.message || 'Network error'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddExternalSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAudioUrl.trim()) {
      setUploadError('Please enter a permanent external audio URL (https://...).');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`${API_BASE_URL}/songs/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders(),
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          artist: newArtist.trim(),
          audio_url: newAudioUrl.trim(),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        await fetchSongs();
        if (data.song) setCurrentSong(data.song);
        setShowAddModal(false);
        setNewTitle('');
        setNewArtist('');
        setNewAudioUrl('');
        setStatusMessage('External track added to library.');
      } else {
        const errData = await res.json().catch(() => ({}));
        setUploadError(errData.detail || `Failed to add song (HTTP ${res.status}).`);
      }
    } catch (err: any) {
      setUploadError('Error adding track: ' + (err.message || 'Network error'));
    } finally {
      setIsUploading(false);
    }
  };

  const openEditModal = (song: Song, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSong(song);
    setEditTitle(song.title);
    setEditArtist(song.artist);
    setEditAudioUrl(song.audio_url || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSong) return;

    setAdminBusy(true);
    setUploadError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/songs/${editingSong.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders(),
        },
        body: JSON.stringify({
          title: editTitle.trim(),
          artist: editArtist.trim(),
          audio_url: editAudioUrl.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        await fetchSongs();
        if (currentSong?.id === editingSong.id && data.song) {
          setCurrentSong(data.song);
        }
        setEditingSong(null);
        setStatusMessage('Track updated.');
      } else {
        const errData = await res.json().catch(() => ({}));
        setUploadError(errData.detail || `Update failed (HTTP ${res.status}).`);
      }
    } catch (err: any) {
      setUploadError('Error updating track: ' + (err.message || 'Network error'));
    } finally {
      setAdminBusy(false);
    }
  };

  const handleDeleteSong = async (songId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setUploadError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/songs/${songId}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      });
      if (res.ok) {
        if (currentSong?.id === songId) {
          if (audioRef.current) audioRef.current.pause();
          setCurrentSong(null);
          setIsPlaying(false);
        }
        setConfirmDeleteId(null);
        fetchSongs();
        setStatusMessage('Track deleted.');
      } else {
        const errData = await res.json().catch(() => ({}));
        setUploadError(errData.detail || `Delete failed (HTTP ${res.status}).`);
        setConfirmDeleteId(null);
      }
    } catch (err) {
      console.error('Delete failed:', err);
      setUploadError('Delete failed due to network error.');
    }
  };

  const handleVerifyAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminBusy(true);
    setUploadError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders(adminTokenInput),
        },
        body: JSON.stringify({ token: adminTokenInput.trim() }),
      });
      if (res.ok) {
        const cleaned = adminTokenInput.trim();
        setAdminToken(cleaned);
        localStorage.setItem('spotfree_admin_token', cleaned);
        await fetchAdminStatus(cleaned);
        setStatusMessage('Admin token verified.');
      } else {
        setUploadError('Invalid admin token.');
      }
    } catch {
      setUploadError('Failed to verify admin token.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleBulkBaseUrl = async () => {
    if (!bulkBaseUrl.trim()) return;
    setAdminBusy(true);
    setUploadError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/bulk-audio-urls`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders(),
        },
        body: JSON.stringify({ base_url: bulkBaseUrl.trim(), overwrite: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        await fetchSongs();
        setStatusMessage(`Updated ${data.updated ?? 0} tracks with external audio URLs.`);
        setBulkBaseUrl('');
      } else {
        setUploadError(data.detail || 'Bulk update failed.');
      }
    } catch {
      setUploadError('Bulk update failed due to network error.');
    } finally {
      setAdminBusy(false);
    }
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const minutes = Math.floor(secs / 60);
    const remainingSeconds = Math.floor(secs % 60);
    return `${minutes}:${remainingSeconds < 10 ? '0' : ''}${remainingSeconds}`;
  };

  const selectFilter = (filterKey: 'all' | 'favorites' | 'anirudh' | 'yuvan' | 'ashu' | 'special' | 'little-new-world' | 'midnight-room' | 'catch-my-hearts' | 'memory-match' | 'time-capsule') => {
    setActiveFilter(filterKey);
    setMobileMenuOpen(false);
  };

  const renderMenuNav = () => (
    <nav className="space-y-1">
      <button
        onClick={() => selectFilter('all')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
          activeFilter === 'all'
            ? 'bg-zinc-800/90 text-emerald-400 shadow-sm'
            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
        }`}
      >
        <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 .895-2 3-2c.767 0 1.464.195 2 .516M9 19c0-1.105 1.343-2 3-2s3 .895 3 2-.895 2-3 2c-.767 0-1.464-.195-2-.516M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 .895-2 3-2c.767 0 1.464.195 2 .516" />
        </svg>
        <span>All Tracks ({songs.filter(s => !songSpecialSection(s)).length})</span>
      </button>

      <button
        onClick={() => selectFilter('anirudh')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
          activeFilter === 'anirudh'
            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-sm'
            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
        }`}
      >
        <span className="text-base shrink-0">⚡</span>
        <span>Anirudh Collection ({anirudhCount})</span>
      </button>

      <button
        onClick={() => selectFilter('yuvan')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
          activeFilter === 'yuvan'
            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30 shadow-sm'
            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
        }`}
      >
        <span className="text-base shrink-0">🎸</span>
        <span>Yuvan Shankar Raja ({yuvanCount})</span>
      </button>

      <button
        onClick={() => selectFilter('ashu')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
          activeFilter === 'ashu'
            ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-sm'
            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
        }`}
      >
        <span className="text-base shrink-0">✨</span>
        <span>Ashu Collection ({ashuCount})</span>
      </button>

      <button
        onClick={() => selectFilter('special')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
          activeFilter === 'special'
            ? 'bg-violet-500/20 text-violet-400 border border-violet-500/30 shadow-sm'
            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
        }`}
      >
        <span className="text-base shrink-0">🌟</span>
        <span>Special Collection{specialCount > 0 ? ` (${specialCount})` : ''}</span>
      </button>

      {/* Sub-collection nested under Special Collection */}
      <div className="pl-4 ml-3 border-l border-pink-400/25 space-y-1">
        <button
          type="button"
          onClick={() => selectFilter('little-new-world')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
            activeFilter === 'little-new-world'
              ? 'bg-pink-500/20 text-pink-200 border border-pink-400/40 shadow-sm shadow-pink-500/15'
              : 'text-zinc-400 hover:text-pink-200 hover:bg-pink-950/35'
          }`}
        >
          <span className="text-sm shrink-0">🌙</span>
          <span className="truncate">Little New World</span>
        </button>
        <button
          type="button"
          onClick={() => selectFilter('midnight-room')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
            activeFilter === 'midnight-room'
              ? 'bg-amber-500/20 text-amber-100 border border-amber-300/45 shadow-sm shadow-amber-500/15'
              : 'text-zinc-400 hover:text-amber-200 hover:bg-amber-950/30'
          }`}
        >
          <span className="text-sm shrink-0">📖</span>
          <span className="truncate">Diary</span>
        </button>
        <button
          type="button"
          onClick={() => selectFilter('catch-my-hearts')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
            activeFilter === 'catch-my-hearts'
              ? 'bg-pink-500/25 text-pink-100 border border-pink-300/50 shadow-sm shadow-pink-500/20'
              : 'text-zinc-400 hover:text-pink-200 hover:bg-pink-950/35'
          }`}
        >
          <span className="text-sm shrink-0">💝</span>
          <span className="truncate">Catch My Hearts</span>
        </button>
        <button
          type="button"
          onClick={() => selectFilter('memory-match')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
            activeFilter === 'memory-match'
              ? 'bg-purple-500/25 text-pink-100 border border-pink-200/50 shadow-sm shadow-purple-500/20'
              : 'text-zinc-400 hover:text-pink-200 hover:bg-purple-950/35'
          }`}
        >
          <span className="text-sm shrink-0">🧸</span>
          <span className="truncate">Memory Match</span>
        </button>
        <button
          type="button"
          onClick={() => selectFilter('time-capsule')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
            activeFilter === 'time-capsule'
              ? 'bg-amber-500/25 text-amber-100 border border-amber-200/50 shadow-sm shadow-amber-500/20'
              : 'text-zinc-400 hover:text-amber-200 hover:bg-amber-950/35'
          }`}
        >
          <span className="text-sm shrink-0">⏳</span>
          <span className="truncate">Time Capsule</span>
        </button>
      </div>

      <button
        onClick={() => selectFilter('favorites')}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
          activeFilter === 'favorites'
            ? 'bg-zinc-800/90 text-emerald-400 shadow-sm'
            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
        }`}
      >
        <svg className={`w-5 h-5 shrink-0 ${activeFilter === 'favorites' ? 'fill-emerald-400' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
        </svg>
        <span>Favorites ({favorites.length})</span>
      </button>
    </nav>
  );

  return (
    <div
      className="flex flex-col h-[100dvh] w-full bg-[#09090b] text-zinc-100 select-none overflow-hidden"
      onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
      onDragLeave={(e) => { if (e.currentTarget.contains(e.relatedTarget as Node)) return; setIsDragOver(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleUploadFile(e.dataTransfer.files[0]);
        }
      }}
    >
      {/* Hidden Audio Element */}
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) setDuration(audioRef.current.duration);
        }}
        onEnded={handleSongEnd}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          if (currentSong) {
            setUploadError(`Cannot play "${currentSong.title}". Ensure the audio file or external audio_url is reachable.`);
          }
        }}
      />

      {/* Top Navbar */}
      <header className="h-14 sm:h-16 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-3 z-20 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open menu"
            className="lg:hidden p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-900 border border-zinc-800 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-emerald-300 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <svg className="w-5 h-5 sm:w-6 sm:h-6 text-black fill-current" viewBox="0 0 24 24">
              <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
            </svg>
          </div>
          <span className="text-lg sm:text-xl font-bold tracking-tight bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
            SpotFree
          </span>
        </div>

        {/* Search Bar (Tablet/Desktop) */}
        <div className="relative flex-1 max-w-md hidden sm:block">
          <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search songs or artists..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-10 py-2 bg-zinc-900/90 border border-zinc-800 rounded-full text-sm placeholder-zinc-500 text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>

        {/* Admin & Add Music Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={() => {
              setAdminTokenInput(adminToken);
              setShowAdminModal(true);
            }}
            className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-full text-xs font-semibold border transition-all ${
              adminStatus.admin_required && !adminStatus.authorized
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-300 hover:bg-amber-500/20'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
            }`}
            title="Admin settings & external storage configuration"
          >
            {adminStatus.admin_required ? (adminStatus.authorized ? 'Admin ✓' : 'Admin 🔒') : 'Admin'}
          </button>

          <button
            onClick={() => {
              setUploadError(null);
              if (activeFilter === 'ashu' && !newArtist) setNewArtist('Ashu');
              if (activeFilter === 'special' && !newArtist) setNewArtist('Special');
              setShowAddModal(true);
            }}
            disabled={isUploading}
            className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full font-semibold text-xs sm:text-sm transition-all duration-200 shadow-lg shadow-emerald-500/20 ${
              isUploading ? 'bg-zinc-800 text-zinc-400 cursor-not-allowed' : 'bg-emerald-500 hover:bg-emerald-400 text-black active:scale-95'
            }`}
          >
            <svg className={`w-4 h-4 ${isUploading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            <span className="hidden sm:inline">{isUploading ? 'Saving...' : 'Add / Upload'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.flac,.m4a,.ogg,.webm,.opus"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleUploadFile(e.target.files[0]);
                e.target.value = '';
              }
            }}
            disabled={isUploading}
          />
        </div>
      </header>

      {/* Mobile Search Bar */}
      <div className="sm:hidden px-3 py-2 border-b border-zinc-800/80 bg-[#09090b]/95 shrink-0">
        <div className="relative w-full">
          <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search songs or artists..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-9 py-2 bg-zinc-900/90 border border-zinc-800 rounded-full text-base sm:text-sm placeholder-zinc-500 text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Quick Collection Strip */}
      <div className="lg:hidden px-3 py-2 border-b border-zinc-800/80 bg-[#09090b]/95 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          <button
            type="button"
            onClick={() => selectFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'all'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
            }`}
          >
            All ({songs.filter(s => !songSpecialSection(s)).length})
          </button>
          <button
            type="button"
            onClick={() => selectFilter('special')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'special'
                ? 'bg-pink-500/25 text-pink-200 border border-pink-400/50 shadow-sm'
                : 'bg-pink-950/50 text-pink-200 border border-pink-500/30'
            }`}
          >
            🌟 Special 🎂
          </button>
          <button
            type="button"
            onClick={() => selectFilter('little-new-world')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'little-new-world'
                ? 'bg-rose-500/30 text-rose-100 border border-rose-300/60 shadow-sm'
                : 'bg-rose-950/50 text-rose-200 border border-rose-400/30'
            }`}
          >
            🌙 Little New World
          </button>
          <button
            type="button"
            onClick={() => selectFilter('midnight-room')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'midnight-room'
                ? 'bg-amber-500/30 text-amber-100 border border-amber-300/60 shadow-sm'
                : 'bg-slate-900/75 text-amber-200/90 border border-amber-400/30'
            }`}
          >
            📖 Diary
          </button>
          <button
            type="button"
            onClick={() => selectFilter('catch-my-hearts')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'catch-my-hearts'
                ? 'bg-pink-500/35 text-pink-100 border border-pink-300/60 shadow-sm'
                : 'bg-fuchsia-950/60 text-pink-200 border border-pink-400/30'
            }`}
          >
            💝 Catch My Hearts
          </button>
          <button
            type="button"
            onClick={() => selectFilter('memory-match')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'memory-match'
                ? 'bg-purple-500/35 text-pink-100 border border-pink-200/60 shadow-sm'
                : 'bg-purple-950/60 text-pink-200 border border-purple-400/30'
            }`}
          >
            🧸 Memory Match
          </button>
          <button
            type="button"
            onClick={() => selectFilter('time-capsule')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'time-capsule'
                ? 'bg-amber-500/35 text-amber-100 border border-amber-200/60 shadow-sm'
                : 'bg-amber-950/60 text-amber-200 border border-amber-400/30'
            }`}
          >
            ⏳ Time Capsule
          </button>
          <button
            type="button"
            onClick={() => selectFilter('ashu')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'ashu'
                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
                : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
            }`}
          >
            ✨ Ashu ({ashuCount})
          </button>
          <button
            type="button"
            onClick={() => selectFilter('anirudh')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'anirudh'
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
            }`}
          >
            ⚡ Anirudh ({anirudhCount})
          </button>
          <button
            type="button"
            onClick={() => selectFilter('yuvan')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'yuvan'
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
            }`}
          >
            🎸 Yuvan ({yuvanCount})
          </button>
          <button
            type="button"
            onClick={() => selectFilter('favorites')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
              activeFilter === 'favorites'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
            }`}
          >
            ❤️ Favorites ({favorites.length})
          </button>
        </div>
      </div>

      {/* Mobile Three-Line Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[82vw] h-full min-h-0 overflow-y-auto overscroll-contain bg-[#09090b] border-r border-zinc-800 p-5 pb-28 flex flex-col justify-between gap-6 shadow-2xl"
            style={{ WebkitOverflowScrolling: 'touch' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-emerald-500 to-emerald-300 flex items-center justify-center">
                    <svg className="w-4 h-4 text-black fill-current" viewBox="0 0 24 24">
                      <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
                    </svg>
                  </div>
                  <span className="text-lg font-bold text-white">SpotFree</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900"
                  aria-label="Close menu"
                >
                  ✕
                </button>
              </div>
              <div>
                <p className="text-xs font-bold text-zinc-500 tracking-wider uppercase mb-3">Menu</p>
                {renderMenuNav()}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-950 border border-zinc-800/80">
              <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-1">SpotFree Cloud</h4>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Music streaming powered by SQLite, Flask/FastAPI, and external audio storage.
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Upload Drag Overlay Banner */}
      {isDragOver && (
        <div className="absolute inset-0 bg-emerald-500/20 backdrop-blur-md border-4 border-dashed border-emerald-500 z-50 flex flex-col items-center justify-center pointer-events-none transition-all">
          <div className="w-20 h-20 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow-2xl mb-4 animate-bounce">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-white mb-1">Drop audio file here to upload</h2>
          <p className="text-emerald-300 font-medium">Supports MP3, WAV, FLAC, M4A, OGG</p>
        </div>
      )}

      {/* Main Layout Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-64 min-h-0 overflow-y-auto overscroll-contain border-r border-zinc-800/80 bg-[#09090b] p-6 pb-28 hidden lg:flex flex-col justify-between gap-6">
          <div className="space-y-6 shrink-0">
            <div>
              <p className="text-xs font-bold text-zinc-500 tracking-wider uppercase mb-3">Menu</p>
              {renderMenuNav()}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-950 border border-zinc-800/80">
            <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-1">SpotFree Cloud</h4>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Music streaming powered by SQLite, Flask/FastAPI, and external audio storage.
            </p>
          </div>
        </aside>

        {/* Main Content Grid */}
        <main className={activeFilter === 'special' ? 'flex-1 overflow-y-auto overflow-x-hidden pb-44 sm:pb-32 relative special-birthday-theme' : activeFilter === 'little-new-world' ? 'flex-1 overflow-y-auto overflow-x-hidden pb-44 sm:pb-32 relative hp-stage' : activeFilter === 'midnight-room' ? 'flex-1 overflow-y-auto overflow-x-hidden pb-44 sm:pb-32 relative bg-[#070a11]' : activeFilter === 'catch-my-hearts' ? 'flex-1 overflow-y-auto overflow-x-hidden pb-44 sm:pb-32 relative cmh-bg' : activeFilter === 'memory-match' ? 'flex-1 overflow-y-auto overflow-x-hidden pb-44 sm:pb-32 relative mm-bg' : activeFilter === 'time-capsule' ? 'flex-1 overflow-y-auto overflow-x-hidden pb-44 sm:pb-32 relative tc-stage' : 'flex-1 p-4 sm:p-6 md:p-8 overflow-y-auto overflow-x-hidden pb-44 sm:pb-32'}>
          {activeFilter === 'special' ? (
            <>
            <div id="special-collection-content" className="relative min-h-full overflow-hidden px-3 py-4 sm:px-8 sm:py-8">
              {/* Floating Romantic Hearts Layer */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
                {SPECIAL_HEART_PARTICLES.map((p, idx) => (
                  <span
                    key={idx}
                    className={`absolute bottom-[-10%] opacity-0 animate-special-heart ${p.size}`}
                    style={{
                      left: p.left,
                      ['--dur' as string]: p.dur,
                      ['--delay' as string]: p.delay,
                    }}
                  >
                    {p.char}
                  </span>
                ))}
              </div>

              {/* Sparkles & Birthday Balloons */}
              <div className="pointer-events-none absolute top-2.5 left-3 sm:top-4 sm:left-8 flex gap-2 sm:gap-3 z-0 opacity-85">
                <span className="text-xl sm:text-4xl animate-special-balloon" style={{ ['--dur' as string]: '4.8s', ['--delay' as string]: '0s' }}>🎈</span>
                <span className="text-lg sm:text-3xl animate-special-balloon" style={{ ['--dur' as string]: '5.6s', ['--delay' as string]: '0.8s' }}>🩷</span>
              </div>
              <div className="pointer-events-none absolute top-2.5 right-3 sm:top-4 sm:right-8 flex gap-2 sm:gap-3 z-0 opacity-85">
                <span className="text-lg sm:text-3xl animate-special-balloon" style={{ ['--dur' as string]: '5.2s', ['--delay' as string]: '0.4s' }}>✨</span>
                <span className="text-xl sm:text-4xl animate-special-balloon" style={{ ['--dur' as string]: '4.6s', ['--delay' as string]: '1.2s' }}>🎈</span>
              </div>
              <div className="pointer-events-none absolute top-24 left-1/4 w-2 h-2 rounded-full bg-pink-200 shadow-[0_0_12px_#f9a8d4] animate-special-sparkle" style={{ ['--dur' as string]: '2.4s' }} />
              <div className="pointer-events-none absolute top-32 right-1/4 w-2.5 h-2.5 rounded-full bg-rose-200 shadow-[0_0_14px_#fda4af] animate-special-sparkle" style={{ ['--dur' as string]: '3.1s', ['--delay' as string]: '0.9s' }} />

              <div className="relative z-10 max-w-6xl mx-auto space-y-5 sm:space-y-8">
                {/* Romantic Hero + Live Birthday Countdown */}
                <section className="mt-6 sm:mt-0 rounded-2xl sm:rounded-3xl border border-pink-300/25 bg-gradient-to-br from-rose-950/75 via-pink-950/65 to-fuchsia-950/70 backdrop-blur-xl p-4 sm:p-8 text-center shadow-[0_0_55px_rgba(244,114,182,0.2)]">
                  <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1 sm:py-1.5 rounded-full bg-pink-500/20 border border-pink-300/30 text-pink-200 text-[11px] sm:text-sm font-semibold mb-3 sm:mb-4 shadow-sm">
                    <span>💞</span>
                    <span>Dedicated to My Angry Bird</span>
                    <span>🫶🏻</span>
                  </div>
                  <h1 className="special-script text-3xl sm:text-5xl md:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-pink-200 via-rose-100 to-amber-100 drop-shadow-sm mb-2">
                    Birthday Surprise 🎂
                  </h1>
                  <p className="special-serif italic text-xs sm:text-base text-pink-200/90 max-w-xl mx-auto mb-5 sm:mb-6 px-1">
                    Three magical days leading up to January 10 — made with all my love 💗🫰🏻
                  </p>

                  {countdown.reachedZero || specialStatus?.is_birthday ? (
                    <div className="max-w-2xl mx-auto rounded-2xl border border-rose-300/40 bg-gradient-to-r from-rose-500/25 via-pink-500/25 to-red-500/25 p-4 sm:p-6 shadow-[0_0_35px_rgba(251,113,133,0.35)]">
                      <p className="special-serif text-lg sm:text-2xl md:text-3xl font-bold text-rose-50">
                        {BIRTHDAY_CELEBRATION_MSG}
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-[11px] sm:text-xs uppercase tracking-[0.16em] sm:tracking-[0.22em] text-pink-300/80 font-semibold mb-2.5 sm:mb-3">
                        Countdown to January 10 (IST) ⏳💞
                      </p>
                      <div className="grid grid-cols-4 gap-1.5 sm:gap-4 max-w-xl mx-auto">
                        {[
                          { label: 'Days', value: countdown.days },
                          { label: 'Hours', value: countdown.hours },
                          { label: 'Minutes', value: countdown.minutes },
                          { label: 'Seconds', value: countdown.seconds },
                        ].map((unit) => (
                          <div
                            key={unit.label}
                            className="rounded-xl sm:rounded-2xl border border-pink-300/25 bg-white/10 backdrop-blur-md py-2.5 sm:py-4 px-1 sm:px-2 shadow-inner"
                          >
                            <div className="text-xl sm:text-4xl font-extrabold text-pink-50 tabular-nums">
                              {String(unit.value).padStart(2, '0')}
                            </div>
                            <div className="text-[10px] sm:text-xs uppercase tracking-normal sm:tracking-wider text-pink-200/80 mt-0.5 sm:mt-1 font-medium">
                              {unit.label}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* Three Date-Based Sections */}
                <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
                  {(specialStatus?.sections || [
                    { id: 'jan8' as const, label: 'January 8', emoji: '💗', tagline: 'Chapter 1 • The First Spark', open_date: '', date_unlocked: false, early_unlocked: false, unlocked: false, attempts_used: 0, attempts_remaining: 3, max_attempts: 3, locked_out: false },
                    { id: 'jan9' as const, label: 'January 9', emoji: '💞', tagline: 'Chapter 2 • Birthday Eve Magic', open_date: '', date_unlocked: false, early_unlocked: false, unlocked: false, attempts_used: 0, attempts_remaining: 3, max_attempts: 3, locked_out: false },
                    { id: 'jan10' as const, label: 'January 10', emoji: '❤️', tagline: 'Chapter 3 • Happy Birthday ❤️🎂', open_date: '', date_unlocked: false, early_unlocked: false, unlocked: false, attempts_used: 0, attempts_remaining: 3, max_attempts: 3, locked_out: false },
                  ]).map((sec) => {
                    const secSongs = songs.filter(s => songSpecialSection(s) === sec.id);
                    const fb = specialFeedback[sec.id] || {};
                    const cardGradient =
                      sec.id === 'jan8'
                        ? 'from-pink-950/75 via-rose-950/65 to-pink-900/55 border-pink-300/30'
                        : sec.id === 'jan9'
                        ? 'from-rose-950/80 via-fuchsia-950/60 to-pink-950/70 border-rose-300/30'
                        : 'from-red-950/80 via-rose-950/75 to-pink-950/75 border-red-300/35';

                    return (
                      <div
                        key={sec.id}
                        className={`rounded-2xl sm:rounded-3xl border bg-gradient-to-br ${cardGradient} backdrop-blur-xl p-4 sm:p-6 flex flex-col justify-between shadow-[0_12px_40px_rgba(0,0,0,0.35)] transition-all duration-300 hover:border-pink-200/45`}
                      >
                        <div>
                          <div className="flex flex-wrap items-start justify-between gap-2.5 mb-3 sm:mb-4">
                            <div className="min-w-0">
                              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full bg-pink-400/15 border border-pink-300/25 text-pink-200 mb-2">
                                {sec.unlocked ? (sec.date_unlocked ? '🌸 Date Unlocked' : '🔓 Early Access') : '💌 Sealed Surprise'}
                              </span>
                              <h2 className="special-serif text-xl sm:text-2xl font-bold text-rose-50 flex items-center gap-2">
                                <span>{sec.label}</span>
                                <span>{sec.emoji}</span>
                              </h2>
                              <p className="text-xs text-pink-200/80 mt-0.5">{sec.tagline}</p>
                            </div>
                            {sec.unlocked && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setRevealingSection(sec)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-full bg-pink-500/25 hover:bg-pink-500/40 border border-pink-300/35 text-pink-100 text-xs font-semibold transition-all touch-manipulation"
                                  title="Replay Envelope Reveal"
                                >
                                  💌 Open
                                </button>
                                {sec.early_unlocked && (
                                  <button
                                    type="button"
                                    onClick={() => handleSpecialLock(sec.id)}
                                    className="min-h-[36px] px-2.5 py-1.5 rounded-full bg-black/30 hover:bg-black/50 border border-pink-300/25 text-pink-200 text-xs font-semibold transition-all touch-manipulation"
                                    title="Seal & Lock Again"
                                  >
                                    🔒 Lock
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {!sec.unlocked ? (
                            <div className="mt-3 rounded-2xl bg-black/25 border border-pink-300/20 p-3.5 sm:p-5">
                              <div className="flex flex-col items-center text-center mb-3.5 sm:mb-4">
                                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-pink-400/30 to-rose-500/30 border border-pink-200/30 flex items-center justify-center text-xl sm:text-2xl shadow-lg mb-2">
                                  💌
                                </div>
                                <p className="text-xs text-pink-200/90">
                                  Automatically opens on <span className="font-semibold text-pink-100">{sec.label}</span> (IST)
                                </p>
                              </div>

                              {sec.locked_out ? (
                                <div className="rounded-xl bg-rose-500/20 border border-rose-300/40 p-3.5 sm:p-4 text-center space-y-2">
                                  <p className="text-sm font-semibold text-rose-100 leading-relaxed">
                                    {sec.lockout_message || "ennodaiya Angry Bird inniku limit over nallaiku try pannu 🫶🏻"}
                                  </p>
                                  <p className="text-[11px] text-pink-200/75">
                                    Resets at midnight (12:00 AM IST)
                                  </p>
                                </div>
                              ) : (
                                <form onSubmit={(e) => handleSpecialUnlock(sec.id, e)} className="space-y-3">
                                  <div className="relative">
                                    <input
                                      type={showSpecialPassword[sec.id] ? 'text' : 'password'}
                                      value={specialPasswords[sec.id] || ''}
                                      onChange={(e) => setSpecialPasswords(prev => ({ ...prev, [sec.id]: e.target.value }))}
                                      placeholder="Enter early-access password..."
                                      disabled={fb.loading}
                                      className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl bg-rose-950/70 border border-pink-300/30 text-base sm:text-sm text-pink-50 placeholder-pink-300/50 focus:outline-none focus:border-pink-300 focus:ring-1 focus:ring-pink-300 transition-all"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowSpecialPassword(prev => ({ ...prev, [sec.id]: !prev[sec.id] }))}
                                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 text-sm text-pink-200/75 hover:text-white touch-manipulation"
                                      aria-label={showSpecialPassword[sec.id] ? 'Hide password' : 'Show password'}
                                    >
                                      {showSpecialPassword[sec.id] ? '🙈' : '👁️'}
                                    </button>
                                  </div>

                                  {fb.error && (
                                    <p className="text-xs font-medium text-rose-200 bg-rose-500/20 border border-rose-400/30 rounded-lg px-3 py-2">
                                      {fb.error}
                                    </p>
                                  )}

                                  <div className="flex items-center justify-between text-[11px] text-pink-200/80 px-0.5">
                                    <span>Daily attempts left:</span>
                                    <span className="font-bold text-pink-100">
                                      {sec.attempts_remaining} / {sec.max_attempts}
                                    </span>
                                  </div>

                                  <button
                                    type="submit"
                                    disabled={fb.loading}
                                    className="w-full min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-red-500 hover:from-pink-400 hover:to-rose-400 text-white font-semibold text-sm shadow-lg shadow-rose-500/30 transition-all active:scale-[0.98] disabled:opacity-60 touch-manipulation"
                                  >
                                    {fb.loading ? 'Unlocking... 💗' : 'Unlock Surprise 💞'}
                                  </button>
                                </form>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-4 mt-2">
                              {sec.letter && (
                                <div className="rounded-2xl bg-pink-100/10 border border-pink-200/25 p-3.5 sm:p-4 text-sm text-pink-100/95 leading-relaxed special-serif italic">
                                  “{sec.letter}”
                                </div>
                              )}

                              <div className="space-y-2">
                                <p className="text-[11px] uppercase tracking-wider font-bold text-pink-200/75">
                                  Dedicated Song{secSongs.length === 1 ? '' : 's'} ({secSongs.length})
                                </p>
                                {secSongs.length === 0 ? (
                                  <div className="rounded-2xl border border-dashed border-pink-300/25 bg-black/20 p-4 text-center">
                                    <p className="text-xs text-pink-200/85">
                                      Special song for {sec.label} will be added here soon 🎀
                                    </p>
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {secSongs.map((song) => {
                                      const isSelected = currentSong?.id === song.id;
                                      return (
                                        <button
                                          key={song.id}
                                          type="button"
                                          onClick={() => playSong(song)}
                                          className={`w-full min-h-[56px] text-left flex items-center gap-3 p-3 rounded-2xl border transition-all touch-manipulation ${
                                            isSelected
                                              ? 'bg-pink-500/25 border-pink-300/60 shadow-md shadow-pink-500/20'
                                              : 'bg-black/25 border-pink-300/20 hover:bg-pink-500/15 hover:border-pink-300/40'
                                          }`}
                                        >
                                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-400 to-rose-500 text-white flex items-center justify-center shrink-0 shadow">
                                            {isSelected && isPlaying ? '⏸' : '▶'}
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-sm font-bold text-pink-50 truncate">{song.title}</p>
                                            <p className="text-xs text-pink-200/80 truncate">{song.artist}</p>
                                          </div>
                                          <span className="text-base shrink-0">{sec.emoji}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </section>

                {/* =====================================================
                    10 Hidden Hearts – Ennodaiya Angry Bird 💝
                   ===================================================== */}
                <section className="hidden-hearts-stage relative rounded-3xl border border-rose-300/25 p-5 sm:p-8 md:p-10 shadow-[0_18px_60px_rgba(0,0,0,0.55)] overflow-hidden">
                  {/* Subtle glowing particles & floating 💝 decorations */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
                    {HIDDEN_HEART_DECORATIONS.map((p, idx) => (
                      <span
                        key={idx}
                        className={`absolute bottom-[-8%] opacity-0 animate-special-heart ${p.size}`}
                        style={{ left: p.left, ['--dur' as string]: p.dur, ['--delay' as string]: p.delay }}
                      >
                        {p.char}
                      </span>
                    ))}
                    <div className="absolute top-12 left-[14%] w-1.5 h-1.5 rounded-full bg-amber-100/70 shadow-[0_0_10px_rgba(253,224,200,0.8)] animate-special-sparkle" style={{ ['--dur' as string]: '2.6s' }} />
                    <div className="absolute top-28 right-[18%] w-2 h-2 rounded-full bg-zinc-200/60 shadow-[0_0_12px_rgba(228,228,231,0.7)] animate-special-sparkle" style={{ ['--dur' as string]: '3.2s', ['--delay' as string]: '1.1s' }} />
                    <div className="absolute bottom-24 left-[26%] w-1.5 h-1.5 rounded-full bg-pink-200/60 shadow-[0_0_10px_rgba(244,180,150,0.75)] animate-special-sparkle" style={{ ['--dur' as string]: '2.9s', ['--delay' as string]: '0.6s' }} />
                  </div>

                  {/* Hidden Silver Cupid Arrow (Camouflaged in shadow corner until explored) */}
                  {!arrowFound && (
                    <button
                      type="button"
                      onClick={() => {
                        setArrowFound(true);
                        setArrowArmed(true);
                        setHeartHint('You found the Silver Cupid Arrow 🏹 Drag it onto any locked 💝 heart — or tap a heart to unlock!');
                      }}
                      aria-label="Discover hidden silver Cupid arrow"
                      className="absolute bottom-3 right-3 sm:bottom-5 sm:right-6 z-20 w-12 h-12 rounded-full flex items-center justify-center opacity-25 hover:opacity-85 active:opacity-100 transition-opacity duration-300 focus:outline-none touch-manipulation"
                    >
                      <svg className="w-8 h-4 text-zinc-200 drop-shadow-[0_0_6px_rgba(228,228,231,0.6)] -rotate-12" viewBox="0 0 64 20" fill="none">
                        <path d="M4 10H54" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        <path d="M46 4L58 10L46 16L49 10L46 4Z" fill="currentColor" />
                        <path d="M2 5L9 10L2 15M8 6L14 10L8 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  )}

                  <div className="relative z-10 max-w-4xl mx-auto">
                    {/* Header & Progress */}
                    <div className="text-center space-y-2.5 sm:space-y-3 mb-6 sm:mb-8">
                      <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-rose-950/80 border border-amber-200/30 text-amber-100/90 text-[11px] sm:text-xs font-semibold tracking-wide shadow">
                        <span>💝</span>
                        <span>Ennodaiya Angry Bird</span>
                        <span>•</span>
                        <span>{(heartsStatus?.unlocked_count ?? 0)}/10 Hearts Unlocked</span>
                      </div>

                      <h2 className="special-serif text-2xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-100 to-zinc-200 leading-tight px-1">
                        10 Little Memories, One Beautiful Journey 💝
                      </h2>

                      <p className="special-serif italic text-xs sm:text-base text-pink-200/85 max-w-xl mx-auto px-2">
                        Every heart holds a memory. Every memory holds a piece of my heart.
                      </p>

                      {/* Progress Bar */}
                      <div className="max-w-xs mx-auto pt-1">
                        <div className="h-1.5 w-full rounded-full bg-black/45 border border-rose-300/20 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-rose-400 via-amber-200 to-pink-300 transition-all duration-500"
                            style={{ width: `${((heartsStatus?.unlocked_count ?? 0) / 10) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Key to My Heart – Arrow Dock */}
                    <div className="mb-6 sm:mb-8 flex flex-col items-center justify-center gap-2.5 text-center">
                      {!arrowFound ? (
                        <div className="flex flex-col items-center gap-2 max-w-md w-full">
                          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-black/35 border border-zinc-400/20 text-zinc-300/90 text-xs sm:text-sm">
                            <span>✨</span>
                            <span className="italic">
                              Explore the dark shadows carefully… a hidden silver Cupid arrow is waiting to unlock these 💝 hearts.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setOpenClues(prev => ({ ...prev, arrow: !prev.arrow }))}
                            className="text-xs font-medium text-amber-200/85 hover:text-amber-100 underline underline-offset-4 py-1 touch-manipulation"
                          >
                            {openClues.arrow ? 'Hide Arrow Clues 🏹' : '🏹 Need a Hint to Find the Key? (2 Clues)'}
                          </button>
                          {openClues.arrow && (
                            <div className="w-full rounded-2xl bg-black/45 border border-amber-200/25 p-3.5 text-left space-y-1.5 text-xs text-amber-100/90">
                              <p><span className="font-bold text-amber-200">Clue 1:</span> Look away from the glowing hearts in the center and scan the quiet shadows near the bottom edge.</p>
                              <p><span className="font-bold text-amber-200">Clue 2:</span> Check the bottom-right corner of this burgundy box and tap the faint silver arrow glint 🏹</p>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row items-center gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-black/50 via-rose-950/60 to-black/50 border border-amber-200/35 shadow-[0_0_24px_rgba(232,168,139,0.2)]">
                          <button
                            type="button"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              dragStartRef.current = { x: e.clientX, y: e.clientY };
                              setArrowDrag({ active: true, x: e.clientX, y: e.clientY, hoverHeartId: null });
                            }}
                            className={`touch-none select-none cursor-grab active:cursor-grabbing flex items-center gap-2.5 px-4 py-2.5 rounded-xl border transition-all min-h-[44px] ${
                              arrowArmed
                                ? 'bg-gradient-to-r from-zinc-200/25 to-amber-200/25 border-amber-200/70 shadow-[0_0_20px_rgba(253,224,200,0.4)] scale-[1.03]'
                                : 'bg-white/10 border-zinc-300/35 hover:border-amber-200/60'
                            }`}
                          >
                            <svg className="w-9 h-5 text-zinc-100 animate-silver-arrow-glow -rotate-6 shrink-0" viewBox="0 0 64 20" fill="none">
                              <path d="M4 10H54" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                              <path d="M46 4L59 10L46 16L49.5 10L46 4Z" fill="#fde68a" />
                              <path d="M2 5L9 10L2 15M8 6L14 10L8 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            <span className="text-xs sm:text-sm font-semibold text-amber-100 whitespace-nowrap">
                              {arrowArmed ? '🏹 Arrow Ready (Tap or Drag)' : '🏹 Key to My Heart'}
                            </span>
                          </button>
                          <p className="text-[11px] sm:text-xs text-pink-200/85 max-w-xs">
                            Drag onto any locked 💝 heart, or tap the arrow and tap a heart (reusable for all 10).
                          </p>
                        </div>
                      )}

                      {heartHint && (
                        <p className="text-xs sm:text-sm text-amber-100/95 bg-rose-950/80 border border-amber-200/30 rounded-xl px-4 py-2 max-w-md shadow">
                          {heartHint}
                        </p>
                      )}
                    </div>

                    {/* Artistic Staggered Constellation of Hearts 01 – 09 */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-7 sm:gap-x-8 sm:gap-y-10 max-w-3xl mx-auto py-2">
                      {(heartsStatus?.hearts || FALLBACK_HEARTS).slice(0, 9).map((heart, idx) => {
                        const isHoveredTarget = arrowDrag.active && arrowDrag.hoverHeartId === heart.id && !heart.unlocked;
                        const isStriking = strikingHeartId === heart.id;
                        const offsetClass =
                          idx % 2 === 1
                            ? 'translate-y-4 sm:translate-y-0' + (idx % 3 === 1 ? ' sm:translate-y-5' : '')
                            : idx % 3 === 1
                            ? 'sm:translate-y-5'
                            : '';

                        return (
                          <div key={heart.id} className={`flex flex-col items-center ${offsetClass}`}>
                            <button
                              type="button"
                              data-hidden-heart-id={heart.id}
                              onClick={() => handleHeartClick(heart)}
                              className={`group relative w-24 h-24 sm:w-28 sm:h-28 rounded-full flex flex-col items-center justify-center transition-all duration-300 touch-manipulation animate-orb-bob ${
                                heart.unlocked
                                  ? 'heart-orb-rosegold border border-amber-200/60 hover:scale-105'
                                  : isHoveredTarget
                                  ? 'heart-orb-rosegold border-2 border-amber-100 scale-110 shadow-[0_0_30px_rgba(253,224,200,0.65)]'
                                  : arrowFound && arrowArmed
                                  ? 'heart-orb-3d border border-amber-200/45 hover:scale-105 hover:border-amber-100'
                                  : 'heart-orb-3d border border-pink-300/25 hover:scale-105'
                              }`}
                              style={{ ['--dur' as string]: `${4.0 + (idx % 4) * 0.45}s`, ['--delay' as string]: `${idx * 0.25}s` }}
                            >
                              <span className="text-3xl sm:text-4xl drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)] transition-transform duration-300 group-hover:scale-110">
                                💝
                              </span>
                              <span className={`mt-1 text-[11px] font-bold tracking-widest px-2 py-0.5 rounded-full border ${
                                heart.unlocked
                                  ? 'bg-amber-200/20 border-amber-200/50 text-amber-100'
                                  : 'bg-black/45 border-zinc-300/25 text-zinc-200'
                              }`}>
                                {heart.number} {heart.unlocked ? '✨' : '🔒'}
                              </span>

                              {isStriking && (
                                <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-30">
                                  <svg className="w-12 h-6 text-zinc-100 animate-arrow-strike drop-shadow-[0_0_10px_#fde68a]" viewBox="0 0 64 20" fill="none">
                                    <path d="M4 10H54" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                                    <path d="M46 4L59 10L46 16L49.5 10L46 4Z" fill="#fde68a" />
                                  </svg>
                                </div>
                              )}
                            </button>
                            <span className="mt-2.5 text-[11px] font-medium text-pink-200/80">
                              {heart.unlocked ? 'Tap to read 💝' : `Memory ${heart.number}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Special Final Heart 10 💝 */}
                    {(() => {
                      const finalHeart = (heartsStatus?.hearts || FALLBACK_HEARTS)[9];
                      const isHoveredFinal = arrowDrag.active && arrowDrag.hoverHeartId === 10 && !finalHeart.unlocked;
                      const isStrikingFinal = strikingHeartId === 10;

                      return (
                        <div className="mt-10 sm:mt-12 pt-6 border-t border-rose-300/20 flex flex-col items-center text-center">
                          <span className="text-[11px] uppercase tracking-[0.22em] text-amber-200/85 font-bold mb-3">
                            ✨ Final Chapter ✨
                          </span>
                          <button
                            type="button"
                            data-hidden-heart-id={10}
                            onClick={() => handleHeartClick(finalHeart)}
                            className={`group relative w-32 h-32 sm:w-36 sm:h-36 rounded-full flex flex-col items-center justify-center transition-all duration-300 touch-manipulation animate-orb-bob ${
                              finalHeart.unlocked
                                ? 'heart-orb-rosegold border-2 border-amber-200/80 hover:scale-105'
                                : isHoveredFinal
                                ? 'heart-orb-rosegold border-2 border-amber-100 scale-110 shadow-[0_0_40px_rgba(253,224,200,0.75)]'
                                : 'heart-orb-final-3d border-2 border-amber-200/45 hover:scale-105'
                            }`}
                            style={{ ['--dur' as string]: '4.8s', ['--delay' as string]: '0.3s' }}
                          >
                            <span className="text-5xl sm:text-6xl drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)] transition-transform duration-300 group-hover:scale-110">
                              💝
                            </span>
                            <span className={`mt-1.5 text-xs font-extrabold tracking-widest px-3 py-0.5 rounded-full border ${
                              finalHeart.unlocked
                                ? 'bg-amber-200/25 border-amber-200/60 text-amber-100'
                                : 'bg-black/50 border-amber-200/35 text-amber-100'
                            }`}>
                              10 {finalHeart.unlocked ? '✨' : '🔒'}
                            </span>

                            {isStrikingFinal && (
                              <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-30">
                                <svg className="w-14 h-7 text-zinc-100 animate-arrow-strike drop-shadow-[0_0_12px_#fde68a]" viewBox="0 0 64 20" fill="none">
                                  <path d="M4 10H54" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                                  <path d="M46 4L59 10L46 16L49.5 10L46 4Z" fill="#fde68a" />
                                </svg>
                              </div>
                            )}
                          </button>
                          <p className="mt-3 text-xs sm:text-sm font-semibold text-amber-100/90">
                            {finalHeart.unlocked ? 'Heart 10 Unlocked • Tap to open finale 💝' : 'Heart 10 • The Final Surprise 💝'}
                          </p>
                        </div>
                      );
                    })()}
                  </div>

                    {/* Floating Dragged Cupid Arrow */}
                  {arrowDrag.active && (
                    <div
                      className="pointer-events-none fixed z-50"
                      style={{
                        left: arrowDrag.x,
                        top: arrowDrag.y,
                        transform: 'translate(-50%, -50%) rotate(-18deg)',
                      }}
                    >
                      <svg className="w-14 h-7 text-zinc-100 animate-silver-arrow-glow" viewBox="0 0 64 20" fill="none">
                        <path d="M4 10H54" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                        <path d="M46 4L59 10L46 16L49.5 10L46 4Z" fill="#fde68a" />
                        <path d="M2 5L9 10L2 15M8 6L14 10L8 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                  )}
                </section>

                {/* =====================================================
                    Secret Love Museum – The Hidden World of My Angry Bird 💝 (Localhost Preview Only unless live enabled)
                   ===================================================== */}
                {museumState?.visible === true && (
                <section className="museum-sanctuary relative rounded-3xl border border-amber-200/25 p-5 sm:p-8 md:p-10 shadow-[0_20px_70px_rgba(0,0,0,0.65)] overflow-hidden">
                  {/* Ambient particles & 💝 */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
                    {MUSEUM_DECOR_PARTICLES.map((p, idx) => (
                      <span
                        key={idx}
                        className={`absolute bottom-[-8%] opacity-0 animate-special-heart ${p.size}`}
                        style={{ left: p.left, ['--dur' as string]: p.dur, ['--delay' as string]: p.delay }}
                      >
                        {p.char}
                      </span>
                    ))}
                  </div>

                  <div className="relative z-10 max-w-5xl mx-auto">
                    {/* Subtle Stage Progress Bar & Curator Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/45 border border-amber-200/25 text-amber-100/90 text-[11px] font-semibold tracking-wider uppercase">
                        <span>🏛️</span>
                        <span>Secret Love Museum</span>
                        <span>•</span>
                        <span>
                          {(museumState?.stage || 1) < 5
                            ? `Discovery ${museumState?.stage || 1}/4`
                            : museumState?.final_room_unlocked
                            ? 'Final Sanctuary 💝'
                            : `${museumState?.explored_count || 0}/${museumState?.total_artworks || 14} Explored`}
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        {(!adminStatus.admin_required || adminStatus.authorized) && (museumState?.stage || 1) >= 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCuratorRiddleQ(museumState?.riddle_question || '');
                              setCuratorRiddleHints((museumState?.riddle_hints || []).join('\n'));
                              setCuratorFinalLetter(museumState?.final_letter || '');
                              setShowCuratorConfig(true);
                            }}
                            className="px-3 py-1 rounded-full bg-amber-200/15 hover:bg-amber-200/25 border border-amber-200/35 text-amber-100 text-[11px] font-semibold transition-all"
                          >
                            ✏️ Curator Edit
                          </button>
                        )}
                        {(museumState?.stage || 1) > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setMuseumWelcomeBanner(false);
                              setMuseumSceneMsg(null);
                              setMuseumKeyDiscoveredFlash(false);
                              advanceMuseumStage('reset');
                            }}
                            className="px-3 py-1 rounded-full bg-black/35 hover:bg-black/55 border border-zinc-400/25 text-zinc-300 text-[11px] font-medium transition-all"
                          >
                            ↺ Replay Hunt
                          </button>
                        )}
                      </div>
                    </div>

                    {/* STAGE 1 – Discover the Hidden Entrance 🔎 */}
                    {(museumState?.stage || 1) === 1 && (
                      <div className="relative rounded-3xl border border-amber-200/20 bg-black/45 p-6 sm:p-12 text-center overflow-hidden min-h-[300px] flex flex-col items-center justify-center">
                        {/* Ornate Antique Filigree Corners (💝 camouflaged in top-left carving) */}
                        <button
                          type="button"
                          onClick={handleDiscoverMuseumSymbol}
                          aria-label="Inspect antique corner carving"
                          className={`absolute top-2 left-2 sm:top-4 sm:left-4 w-12 h-12 rounded-full flex items-center justify-center transition-all duration-500 touch-manipulation ${
                            symbolGlowing
                              ? 'opacity-100 scale-125 bg-amber-200/25 shadow-[0_0_28px_rgba(253,224,200,0.85)]'
                              : 'opacity-20 hover:opacity-75'
                          }`}
                        >
                          <span className="text-base sm:text-lg">💝</span>
                        </button>
                        <div className="pointer-events-none absolute top-3 right-3 sm:top-5 sm:right-5 w-10 h-10 border-t-2 border-r-2 border-amber-200/25 rounded-tr-xl flex items-center justify-center text-amber-200/25 text-sm">
                          ⚜️
                        </div>
                        <div className="pointer-events-none absolute bottom-3 left-3 sm:bottom-5 sm:left-5 w-10 h-10 border-b-2 border-l-2 border-amber-200/25 rounded-bl-xl flex items-center justify-center text-amber-200/25 text-sm">
                          🕯️
                        </div>
                        <div className="pointer-events-none absolute bottom-3 right-3 sm:bottom-5 sm:right-5 w-10 h-10 border-b-2 border-r-2 border-amber-200/25 rounded-br-xl flex items-center justify-center text-amber-200/25 text-sm">
                          🖼️
                        </div>

                        <div className="max-w-lg mx-auto space-y-4">
                          <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-b from-amber-200/15 to-rose-950/60 border border-amber-200/25 flex items-center justify-center text-2xl shadow-inner">
                            🕯️
                          </div>
                          <h3 className="special-serif text-xl sm:text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-100 to-zinc-200 leading-snug">
                            Some beautiful things are not meant to be found easily...
                          </h3>
                          <p className="special-serif italic text-sm sm:text-base text-pink-200/85">
                            Are you ready to discover something I created especially for you? 💝
                          </p>
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => setOpenClues(prev => ({ ...prev, museumStage1: !prev.museumStage1 }))}
                              className="text-xs text-amber-200/75 hover:text-amber-100 underline underline-offset-4 py-1 touch-manipulation"
                            >
                              {openClues.museumStage1 ? 'Hide Subtle Clue' : 'Need a quiet clue?'}
                            </button>
                            {openClues.museumStage1 && (
                              <p className="mt-2 text-xs text-amber-100/85 bg-black/40 border border-amber-200/20 rounded-xl px-4 py-2.5 max-w-sm mx-auto">
                                Inspect the antique corner carvings silently watching over this dark hall… one tiny seal belongs to you.
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STAGE 2 – Personal Mystery Riddle 🧩 */}
                    {museumState?.stage === 2 && (
                      <div className="rounded-3xl border border-amber-200/30 bg-black/50 p-5 sm:p-9 max-w-xl mx-auto text-center space-y-5 shadow-[0_0_45px_rgba(232,168,139,0.16)]">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-200/15 border border-amber-200/30 text-amber-100 text-xs font-semibold">
                          <span>🧩</span>
                          <span>Stage 2 • Personal Mystery Riddle</span>
                        </div>

                        <p className="special-serif italic text-base sm:text-xl text-rose-50 leading-relaxed bg-white/5 border border-rose-200/20 rounded-2xl p-4 sm:p-6">
                          “{museumState.riddle_question}”
                        </p>

                        <form onSubmit={handleSubmitMuseumRiddle} className="space-y-3">
                          <input
                            type="text"
                            value={museumRiddleAnswer}
                            onChange={(e) => setMuseumRiddleAnswer(e.target.value)}
                            placeholder="Enter your answer..."
                            disabled={museumRiddleBusy}
                            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-950/70 border border-amber-200/35 text-base sm:text-sm text-pink-50 placeholder-pink-200/45 focus:outline-none focus:border-amber-200 focus:ring-1 focus:ring-amber-200"
                          />

                          {museumRiddleMsg && (
                            <p className={`text-xs sm:text-sm font-medium rounded-xl px-3.5 py-2 border ${
                              museumRiddleMsg.ok
                                ? 'bg-amber-200/20 border-amber-200/50 text-amber-100'
                                : 'bg-rose-500/20 border-rose-300/35 text-rose-100'
                            }`}>
                              {museumRiddleMsg.text}
                            </p>
                          )}

                          <button
                            type="submit"
                            disabled={museumRiddleBusy}
                            className="w-full min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-amber-500/80 via-rose-500 to-pink-500 hover:opacity-95 text-white font-bold text-sm shadow-lg shadow-rose-500/25 transition-all touch-manipulation"
                          >
                            {museumRiddleBusy ? 'Checking Memory...' : 'Answer Riddle 💝'}
                          </button>
                        </form>

                        {museumState.riddle_hints && museumState.riddle_hints.length > 0 && (
                          <div>
                            <button
                              type="button"
                              onClick={() => setMuseumHintVisible(prev => !prev)}
                              className="text-xs text-amber-200/80 hover:text-amber-100 underline underline-offset-4 py-1"
                            >
                              {museumHintVisible ? 'Hide Hints' : 'Need a subtle hint? 💭'}
                            </button>
                            {museumHintVisible && (
                              <div className="mt-2.5 rounded-xl bg-black/45 border border-amber-200/20 p-3.5 text-left space-y-1.5 text-xs text-pink-100/90">
                                {museumState.riddle_hints.map((h, i) => (
                                  <p key={i}><span className="font-bold text-amber-200">Hint {i + 1}:</span> {h}</p>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* STAGE 3 – Find the Hidden Museum Key 🗝️ */}
                    {museumState?.stage === 3 && (
                      <div className="space-y-5">
                        <div className="text-center space-y-1.5">
                          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-200/15 border border-amber-200/30 text-amber-100 text-xs font-semibold">
                            <span>🗝️</span>
                            <span>Stage 3 • Curator’s Shadowed Study</span>
                          </span>
                          <h3 className="special-serif text-xl sm:text-3xl font-bold text-amber-100">
                            Find the Antique Golden Key 🗝️
                          </h3>
                          <p className="text-xs sm:text-sm text-pink-200/80 max-w-lg mx-auto">
                            Somewhere among these antique museum relics lies the key to the secret door. Explore carefully…
                          </p>
                        </div>

                        {/* Interactive Antique Shelf Scene */}
                        <div className="relative rounded-3xl border border-amber-200/25 bg-gradient-to-b from-[#17040b] via-[#120308] to-[#0a0104] p-5 sm:p-8 min-h-[290px] sm:min-h-[330px] shadow-inner overflow-hidden">
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-4 sm:gap-6 items-end pb-6 border-b border-amber-200/20">
                            {[
                            { icon: '🕰️', label: 'Pocket Watch', msg: 'Time stands still inside this antique pocket watch… nothing sits behind the dial.' },
                            { icon: '🕯️', label: 'Silver Candelabra', msg: 'Only flickering wax and dark soot cling to this silver candelabra.' },
                            { icon: '🪶', label: 'Old Quill', msg: 'Dried ink on an old quill… its shadow hides nothing.' },
                            { icon: '🏺', label: 'Porcelain Vase', msg: 'Empty porcelain echoing softly — try searching somewhere darker.' },
                          ].map((obj, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setMuseumSceneMsg(obj.msg)}
                              className="min-h-[60px] flex flex-col items-center justify-center rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-amber-200/10 p-2.5 transition-all touch-manipulation"
                            >
                              <span className="text-2xl sm:text-3xl opacity-75">{obj.icon}</span>
                              <span className="text-[10px] text-zinc-400 mt-1">{obj.label}</span>
                            </button>
                          ))}
                        </div>

                        {/* Middle Curiosities Shelf */}
                        <div className="pt-5 pb-5 border-b border-amber-200/15 grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-5 items-end">
                          {[
                            { icon: '🌍', label: 'Brass Globe', msg: 'Old oceans spun silently in dust — not where this secret key sleeps.' },
                            { icon: '🎼', label: 'Music Box', msg: 'A faint melody hums from within, yet the clasp stays empty.' },
                            { icon: '🥀', label: 'Pressed Rose', msg: 'Fragile velvet petals preserved in silence… look beyond the bright shelves.' },
                            { icon: '📜', label: 'Wax Seal', msg: 'Crimson wax still stamped shut — the key belongs deeper in the dark trim.' },
                          ].map((obj, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setMuseumSceneMsg(obj.msg)}
                              className="min-h-[60px] flex flex-col items-center justify-center rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-amber-200/10 p-2.5 transition-all touch-manipulation"
                            >
                              <span className="text-2xl sm:text-3xl opacity-75">{obj.icon}</span>
                              <span className="text-[10px] text-zinc-400 mt-1">{obj.label}</span>
                            </button>
                          ))}
                        </div>

                        {/* Lower Shelf + Camouflaged Antique Key deep inside dark wood filigree */}
                        <div className="relative pt-5 pb-3 grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-5 items-end">
                          {[
                            { icon: '🧭', label: 'Brass Compass', msg: 'The needle trembles faintly… keep inspecting the shadowed borders of this room.' },
                            { icon: '🔭', label: 'Spyglass', msg: 'Through misty glass, you sense antique metal hidden far from the center spotlights.' },
                            { icon: '📚', label: 'Leather Volumes', msg: 'Heavy dusty books guard old stories… yet the key is not sitting openly on the shelf.' },
                            { icon: '🪞', label: 'Velvet Mirror', msg: 'Only your reflection glows here 💝 Look patiently into the darkest ornament of the study.' },
                          ].map((obj, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setMuseumSceneMsg(obj.msg)}
                              className="min-h-[60px] flex flex-col items-center justify-center rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-amber-200/10 p-2.5 transition-all touch-manipulation"
                            >
                              <span className="text-2xl sm:text-3xl opacity-75">{obj.icon}</span>
                              <span className="text-[10px] text-zinc-400 mt-1">{obj.label}</span>
                            </button>
                          ))}

                          {/* Subtle Filigree Decorations + Deeply Camouflaged Antique Key */}
                          <span className="pointer-events-none absolute -bottom-1 left-2 text-[11px] text-amber-200/20 select-none">❦</span>
                          <span className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 text-[11px] text-amber-200/20 select-none">❧</span>
                          <button
                            type="button"
                            onClick={handleFindMuseumKey}
                            aria-label="Inspect shadowed antique filigree"
                            className={`absolute -bottom-1 right-1 sm:right-2 w-10 h-10 rounded-full flex items-center justify-center transition-all duration-500 touch-manipulation ${
                              museumKeyDiscoveredFlash
                                ? 'scale-125 opacity-100 bg-amber-300/30 shadow-[0_0_28px_rgba(251,191,36,0.9)]'
                                : 'opacity-[0.14] hover:opacity-25'
                            }`}
                          >
                            <svg className="w-5 h-3 text-[#8a6a35] -rotate-[32deg]" viewBox="0 0 48 20" fill="none">
                              <circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="2.1" />
                              <path d="M16 10H44M36 10V16M42 10V15" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
                            </svg>
                          </button>
                        </div>
                        </div>

                        {museumSceneMsg && (
                          <div className="max-w-lg mx-auto rounded-2xl bg-black/50 border border-amber-200/30 px-4 py-3 text-center text-xs sm:text-sm text-amber-100">
                            {museumSceneMsg}
                          </div>
                        )}
                      </div>
                    )}

                    {/* STAGE 4 – The Secret Museum Door 🚪 */}
                    {museumState?.stage === 4 && (
                      <div className="space-y-6 text-center">
                        <div className="space-y-1.5">
                          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-200/15 border border-amber-200/30 text-amber-100 text-xs font-semibold">
                            <span>🚪</span>
                            <span>Stage 4 • The Secret Museum Door</span>
                          </span>
                          <h3 className="special-serif text-xl sm:text-3xl font-bold text-amber-100">
                            You found the key! But something is still waiting to be unlocked... 💝
                          </h3>
                          <p className="text-xs sm:text-sm text-pink-200/85">
                            Drag the Antique Golden Key into the keyhole — or tap the key, then tap the keyhole.
                          </p>
                        </div>

                        {/* Draggable / Tap-to-Arm Golden Key */}
                        <div className="flex justify-center">
                          <button
                            type="button"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              museumKeyStartRef.current = { x: e.clientX, y: e.clientY };
                              setMuseumKeyDrag({ active: true, x: e.clientX, y: e.clientY, overKeyhole: false });
                            }}
                            className={`touch-none select-none cursor-grab active:cursor-grabbing flex items-center gap-2.5 px-5 py-3 rounded-2xl border min-h-[48px] transition-all ${
                              museumKeyArmed
                                ? 'bg-amber-300/25 border-amber-200 shadow-[0_0_24px_rgba(251,191,36,0.5)] scale-105'
                                : 'bg-black/45 border-amber-200/40 hover:border-amber-200'
                            }`}
                          >
                            <span className="text-2xl">🗝️</span>
                            <span className="text-xs sm:text-sm font-bold text-amber-100">
                              {museumKeyArmed ? 'Key Ready — Tap Keyhole 🔒' : 'Drag Antique Key 🗝️'}
                            </span>
                          </button>
                        </div>

                        {/* Grand Wooden Double Museum Door */}
                        <div className="relative max-w-sm mx-auto h-72 sm:h-80 rounded-t-[140px] border-4 border-amber-200/40 bg-black/70 overflow-hidden shadow-[0_0_60px_rgba(232,168,139,0.2)] flex">
                          {/* Inner Glowing Reveal Behind Door */}
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-amber-100/25 via-rose-500/25 to-black/60 p-4">
                            <span className="text-4xl mb-2">💝</span>
                            <p className="special-script text-2xl sm:text-3xl text-amber-100">
                              Opening Your Secret World…
                            </p>
                          </div>

                          {/* Left Door Wing */}
                          <div className={`w-1/2 h-full museum-door-wood border-r border-amber-200/25 relative ${museumDoorOpening ? 'museum-door-left-open' : ''}`}>
                            <div className="absolute inset-4 rounded-tl-[110px] border border-amber-200/25" />
                          </div>
                          {/* Right Door Wing */}
                          <div className={`w-1/2 h-full museum-door-wood border-l border-amber-200/25 relative ${museumDoorOpening ? 'museum-door-right-open' : ''}`}>
                            <div className="absolute inset-4 rounded-tr-[110px] border border-amber-200/25" />
                          </div>

                          {/* Center Keyhole Lock */}
                          <button
                            type="button"
                            data-museum-keyhole="1"
                            onClick={() => {
                              if (museumKeyArmed) handleOpenMuseumDoor();
                              else setMuseumKeyArmed(true);
                            }}
                            aria-label="Museum door keyhole"
                            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-16 h-20 rounded-2xl border-2 flex flex-col items-center justify-center transition-all touch-manipulation ${
                              museumKeyDrag.overKeyhole
                                ? 'bg-amber-300/35 border-amber-100 scale-115 shadow-[0_0_32px_rgba(253,224,200,0.9)]'
                                : museumKeyArmed
                                ? 'bg-amber-400/25 border-amber-200 animate-pulse'
                                : 'bg-black/75 border-amber-200/50 hover:border-amber-200'
                            }`}
                          >
                            {museumDoorOpening ? (
                              <span className="text-2xl museum-key-turn">🗝️</span>
                            ) : (
                              <>
                                <div className="w-3.5 h-3.5 rounded-full bg-amber-200/85" />
                                <div className="w-2 h-4 bg-amber-200/85 -mt-0.5 rounded-b" />
                              </>
                            )}
                          </button>
                        </div>

                        {museumKeyDrag.active && (
                          <div
                            className="pointer-events-none fixed z-50 text-3xl drop-shadow-[0_0_12px_rgba(251,191,36,0.9)]"
                            style={{ left: museumKeyDrag.x, top: museumKeyDrag.y, transform: 'translate(-50%, -50%) rotate(-15deg)' }}
                          >
                            🗝️
                          </div>
                        )}
                      </div>
                    )}

                    {/* STAGE 5 & 6 – The Secret Love Museum 🎨 */}
                    {(museumState?.stage || 1) >= 5 && (
                      <div className="space-y-8">
                        <div className="text-center space-y-2">
                          <h3 className="special-script text-3xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-100 to-rose-200">
                            The Secret Love Museum 🎨
                          </h3>
                          <p className="special-serif italic text-sm sm:text-lg text-pink-100/90 max-w-2xl mx-auto">
                            {museumWelcomeBanner
                              ? 'Welcome to a little world created especially for you, my Angry Bird. 💝'
                              : 'Every frame holds an original piece drawn for you — explore them one by one.'}
                          </p>
                          <div className="max-w-xs mx-auto pt-1">
                            <div className="h-1.5 rounded-full bg-black/50 border border-amber-200/20 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-200 via-rose-400 to-pink-300 transition-all duration-500"
                                style={{ width: `${((museumState?.explored_count || 0) / (museumState?.total_artworks || 14)) * 100}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Exhibition Gallery Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
                          {(museumState?.artworks || []).map((art) => (
                            <div
                              key={art.id}
                              className={`relative pt-6 ${art.is_paired ? 'sm:col-span-2 lg:col-span-3 max-w-3xl mx-auto w-full' : ''}`}
                            >
                              {/* Overhead Spotlight Beam */}
                              <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-28 h-12 museum-spotlight rounded-b-full" />

                              <div
                                onClick={() => openMuseumArtwork(art)}
                                className={`museum-frame relative rounded-2xl p-4 sm:p-5 transition-all duration-300 ${
                                  art.available
                                    ? 'cursor-pointer hover:border-amber-200 hover:-translate-y-1'
                                    : 'opacity-55 cursor-not-allowed'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 mb-3">
                                  <span className="text-[11px] font-bold tracking-widest uppercase px-2.5 py-0.5 rounded-full bg-amber-200/15 border border-amber-200/35 text-amber-100">
                                    Exhibit {art.number}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-medium text-pink-200/85">
                                      {art.explored ? '💝 Explored' : art.available ? '✨ Ready to Open' : '🔒 Next Exhibit'}
                                    </span>
                                    {(!adminStatus.admin_required || adminStatus.authorized) && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setCuratorEditArt(art);
                                          setCuratorArtTitle(art.title);
                                          setCuratorArtDesc(art.description || '');
                                          setCuratorArtWhy(art.why_drew || '');
                                        }}
                                        className="p-1 rounded-lg bg-black/40 text-amber-200 hover:text-white text-xs"
                                        title="Edit artwork title & notes"
                                      >
                                        ✏️
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {art.available ? (
                                  <div className={`rounded-xl bg-black/40 border border-amber-200/15 p-2 overflow-hidden ${art.is_paired ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}`}>
                                    {art.images.map((imgName, idx) => (
                                      <div key={idx} className="w-full flex items-center justify-center bg-[#0d0206] rounded-lg overflow-hidden">
                                        <img
                                          src={museumImageUrl(imgName)}
                                          alt={`${art.title} ${idx + 1}`}
                                          loading="lazy"
                                          className="w-full max-h-64 sm:max-h-72 object-contain"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="h-48 rounded-xl bg-black/45 border border-dashed border-amber-200/20 flex flex-col items-center justify-center text-center p-4 space-y-2">
                                    <span className="text-2xl opacity-75">🕯️</span>
                                    <p className="text-xs text-pink-200/75">
                                      Explore Exhibit {String(art.id - 1).padStart(2, '0')} to unveil this drawing 💝
                                    </p>
                                  </div>
                                )}

                                <div className="mt-3 text-center">
                                  <h4 className="special-serif text-base sm:text-lg font-bold text-amber-100 truncate">
                                    {art.title}
                                  </h4>
                                  {art.description && (
                                    <p className="text-xs text-pink-200/80 line-clamp-2 mt-1">{art.description}</p>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* STAGE 7 – The Final Museum Room 💝 */}
                        {museumState?.final_room_unlocked && (
                          <div className="mt-10 rounded-3xl border-2 border-amber-200/50 bg-gradient-to-b from-[#330816] via-[#240510] to-[#140208] p-6 sm:p-10 text-center space-y-6 shadow-[0_0_70px_rgba(232,168,139,0.28)]">
                            <span className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-amber-200/20 border border-amber-200/45 text-amber-100 text-xs font-semibold">
                              <span>💝</span>
                              <span>Final Museum Room • Ennodaiya Angry Bird</span>
                              <span>💝</span>
                            </span>

                            {/* Grand Central Angry Bird Frame */}
                            <div className="max-w-sm mx-auto museum-frame rounded-2xl p-4 shadow-[0_0_45px_rgba(244,180,150,0.3)]">
                              <img
                                src={museumImageUrl('drawing_01.jpg')}
                                alt="Ennodaiya Angry Bird"
                                className="w-full max-h-72 object-contain rounded-lg bg-[#0d0206]"
                              />
                              <p className="special-script text-2xl sm:text-3xl text-amber-100 mt-3">
                                Ennodaiya Angry Bird! 💝
                              </p>
                            </div>

                            <p className="special-serif italic text-base sm:text-xl text-rose-50 max-w-2xl mx-auto leading-relaxed">
                              “These are not just drawings. These are little pieces of my feelings, created especially for you, my Angry Bird. 💝”
                            </p>

                            <button
                              type="button"
                              onClick={() => setShowFinalMuseumLetter(true)}
                              className="min-h-[48px] px-7 py-3 rounded-2xl bg-gradient-to-r from-amber-500/85 via-rose-500 to-pink-500 hover:opacity-95 text-white font-bold text-sm sm:text-base shadow-lg shadow-rose-500/35 transition-all touch-manipulation"
                            >
                              One Last Thing... 💌
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </section>
                )}

                {/* =====================================================
                    The Heart Puzzle Surprise & Dudu–Bubu New Year Video ❤️
                   ===================================================== */}
                <div className="rounded-3xl overflow-hidden border border-rose-300/25 shadow-[0_20px_70px_rgba(0,0,0,0.65)]">
                  <HeartPuzzleSurprise
                    apiBaseUrl={API_BASE_URL}
                    onContinueToCollection={() => {
                      const el = document.getElementById('special-collection-content');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  />
                </div>
              </div>

              {/* Interactive Artwork Viewer Modal (Zoom, Pinch, Swipe & Story Behind Drawing) */}
              {museumState?.visible === true && activeMuseumArtwork && (
                <div
                  className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 overflow-hidden"
                  onClick={() => setActiveMuseumArtwork(null)}
                >
                  <div
                    className="relative max-w-3xl w-full max-h-[92dvh] flex flex-col rounded-3xl border border-amber-200/40 bg-gradient-to-b from-[#23050f] to-[#120208] shadow-[0_0_70px_rgba(0,0,0,0.85)] overflow-hidden"
                    onClick={(e) => e.stopPropagation()}
                    onTouchStart={(e) => {
                      if (e.touches.length === 2) {
                        const dx = e.touches[0].clientX - e.touches[1].clientX;
                        const dy = e.touches[0].clientY - e.touches[1].clientY;
                        artworkPinchDistRef.current = Math.hypot(dx, dy);
                      } else if (e.touches.length === 1 && artworkZoom <= 1.05) {
                        artworkSwipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                      }
                    }}
                    onTouchMove={(e) => {
                      if (e.touches.length === 2 && artworkPinchDistRef.current) {
                        const dx = e.touches[0].clientX - e.touches[1].clientX;
                        const dy = e.touches[0].clientY - e.touches[1].clientY;
                        const dist = Math.hypot(dx, dy);
                        const ratio = dist / artworkPinchDistRef.current;
                        if (Math.abs(ratio - 1) > 0.04) {
                          setArtworkZoom(prev => Math.min(2.6, Math.max(1, Number((prev * ratio).toFixed(2)))));
                          artworkPinchDistRef.current = dist;
                        }
                      }
                    }}
                    onTouchEnd={(e) => {
                      artworkPinchDistRef.current = null;
                      if (artworkSwipeStartRef.current && e.changedTouches.length === 1 && artworkZoom <= 1.05) {
                        const dx = e.changedTouches[0].clientX - artworkSwipeStartRef.current.x;
                        const dy = e.changedTouches[0].clientY - artworkSwipeStartRef.current.y;
                        artworkSwipeStartRef.current = null;
                        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                          navigateArtwork(dx < 0 ? 1 : -1);
                        }
                      }
                    }}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-amber-200/20 shrink-0">
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-widest text-amber-200/85">
                          Exhibit {activeMuseumArtwork.number}
                        </span>
                        <h4 className="special-serif text-base sm:text-xl font-bold text-amber-50 truncate">
                          {activeMuseumArtwork.title}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setArtworkZoom(z => Math.max(1, Number((z - 0.5).toFixed(1))))}
                          className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 text-amber-100 text-sm font-bold"
                          title="Zoom out"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          onClick={() => setArtworkZoom(z => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
                          className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 text-amber-100 text-sm font-bold"
                          title="Zoom in"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveMuseumArtwork(null)}
                          className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-500/25 text-rose-100 text-sm font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Scrollable Image(s) + Description */}
                    <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4">
                      <div className="overflow-auto rounded-2xl bg-black/55 border border-amber-200/20 p-2">
                        <div
                          className={`transition-transform duration-200 origin-center ${activeMuseumArtwork.is_paired ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'flex justify-center'}`}
                          style={{ transform: `scale(${artworkZoom})` }}
                        >
                          {activeMuseumArtwork.images.map((imgName, idx) => (
                            <img
                              key={idx}
                              src={museumImageUrl(imgName)}
                              alt={`${activeMuseumArtwork.title} ${idx + 1}`}
                              className="max-h-[55dvh] w-auto object-contain rounded-lg mx-auto"
                            />
                          ))}
                        </div>
                      </div>

                      {activeMuseumArtwork.description && (
                        <p className="text-sm sm:text-base text-pink-100/90 text-center max-w-xl mx-auto">
                          {activeMuseumArtwork.description}
                        </p>
                      )}

                      {/* Stage 6 – Why I drew this for you 💝 */}
                      <div className="text-center space-y-3">
                        <button
                          type="button"
                          onClick={() => setShowWhyDrew(prev => !prev)}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-200/20 hover:bg-amber-200/30 border border-amber-200/45 text-amber-100 font-semibold text-sm transition-all touch-manipulation"
                        >
                          Why I drew this for you 💝
                        </button>

                        {showWhyDrew && (
                          <div className="museum-parchment rounded-2xl border border-amber-200/30 p-4 sm:p-6 max-w-xl mx-auto text-center space-y-2 animate-envelope-pop">
                            <p className="special-script text-2xl sm:text-3xl text-amber-100 leading-relaxed whitespace-pre-line">
                              {activeMuseumArtwork.why_drew || 'My personal story for this drawing will appear here once I write it for you 💝'}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Prev / Next */}
                    <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-t border-amber-200/20 bg-black/40 shrink-0">
                      <button
                        type="button"
                        disabled={activeMuseumArtwork.id <= 1}
                        onClick={() => navigateArtwork(-1)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 text-amber-100 text-xs sm:text-sm font-semibold touch-manipulation"
                      >
                        ← Previous
                      </button>
                      <span className="text-[11px] text-pink-200/75 hidden sm:inline">
                        Pinch to zoom • Swipe to navigate
                      </span>
                      <button
                        type="button"
                        disabled={!museumState?.artworks?.find(a => a.id === activeMuseumArtwork.id + 1 && a.available)}
                        onClick={() => navigateArtwork(1)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500/80 to-rose-500 disabled:opacity-35 text-white text-xs sm:text-sm font-semibold touch-manipulation"
                      >
                        Next Drawing →
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Final Emotional Letter Modal */}
              {museumState?.visible === true && showFinalMuseumLetter && (
                <div
                  className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-hidden"
                  onClick={() => setShowFinalMuseumLetter(false)}
                >
                  <div
                    className="relative max-w-lg w-full max-h-[88dvh] flex flex-col rounded-3xl border border-amber-200/50 bg-gradient-to-b from-[#2e0614] via-[#3c091a] to-[#1a030b] p-5 sm:p-8 text-center shadow-[0_0_75px_rgba(244,180,150,0.4)] animate-envelope-pop"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="special-envelope-flap mx-auto mb-3 w-20 h-14 rounded-2xl bg-amber-200/20 border border-amber-200/45 flex items-center justify-center shrink-0">
                      <span className="text-4xl">💝</span>
                    </div>
                    <h4 className="special-script text-3xl sm:text-4xl font-bold text-amber-100 mb-3 shrink-0">
                      One Last Thing... ❤️
                    </h4>
                    <div className="flex-1 overflow-y-auto px-1">
                      <div className="museum-parchment rounded-2xl border border-amber-200/30 p-4 sm:p-6 space-y-3">
                        {(museumState?.final_letter || '').split('\n\n').map((para, pIdx) => (
                          <p
                            key={pIdx}
                            className={
                              para.includes('Ennodaiya Angry Bird')
                                ? 'special-serif text-lg sm:text-2xl font-bold text-amber-100 pt-1 drop-shadow-sm'
                                : 'special-serif text-sm sm:text-base text-rose-50 leading-relaxed whitespace-pre-line'
                            }
                          >
                            {para}
                          </p>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFinalMuseumLetter(false)}
                      className="mt-5 min-h-[44px] w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500/85 via-rose-500 to-pink-500 text-white font-bold text-sm shadow-lg touch-manipulation"
                    >
                      Close Sanctuary 💝
                    </button>
                  </div>
                </div>
              )}

              {/* Curator Edit Artwork Modal */}
              {museumState?.visible === true && curatorEditArt && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setCuratorEditArt(null)}>
                  <div className="bg-zinc-900 border border-amber-200/35 rounded-2xl p-5 max-w-md w-full space-y-3" onClick={(e) => e.stopPropagation()}>
                    <h4 className="text-base font-bold text-amber-100">Edit Exhibit {curatorEditArt.number}</h4>
                    <form onSubmit={handleSaveCuratorArtwork} className="space-y-3">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Drawing Title</label>
                        <input
                          type="text"
                          value={curatorArtTitle}
                          onChange={(e) => setCuratorArtTitle(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Personal Description</label>
                        <textarea
                          rows={2}
                          value={curatorArtDesc}
                          onChange={(e) => setCuratorArtDesc(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Why I drew this for you 💝</label>
                        <textarea
                          rows={3}
                          value={curatorArtWhy}
                          onChange={(e) => setCuratorArtWhy(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setCuratorEditArt(null)} className="px-4 py-2 rounded-lg bg-zinc-800 text-xs text-zinc-300">Cancel</button>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-amber-400 text-xs font-bold text-black">Save</button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Curator Edit Riddle & Final Letter Modal */}
              {museumState?.visible === true && showCuratorConfig && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowCuratorConfig(false)}>
                  <div className="bg-zinc-900 border border-amber-200/35 rounded-2xl p-5 max-w-md w-full space-y-3" onClick={(e) => e.stopPropagation()}>
                    <h4 className="text-base font-bold text-amber-100">Edit Museum Riddle & Final Letter</h4>
                    <form onSubmit={handleSaveCuratorConfig} className="space-y-3">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Mystery Riddle Question</label>
                        <textarea
                          rows={2}
                          value={curatorRiddleQ}
                          onChange={(e) => setCuratorRiddleQ(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Hints (one per line)</label>
                        <textarea
                          rows={2}
                          value={curatorRiddleHints}
                          onChange={(e) => setCuratorRiddleHints(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Final Personal Letter</label>
                        <textarea
                          rows={3}
                          value={curatorFinalLetter}
                          onChange={(e) => setCuratorFinalLetter(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowCuratorConfig(false)} className="px-4 py-2 rounded-lg bg-zinc-800 text-xs text-zinc-300">Cancel</button>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-amber-400 text-xs font-bold text-black">Save Config</button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Unlocked Hidden Heart Memory Reveal Modal */}
              {activeHeartModal && (
                <div
                  className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center overflow-hidden p-3 sm:p-4"
                  onClick={() => setActiveHeartModal(null)}
                >
                  <div
                    className={`relative w-full animate-envelope-pop flex flex-col max-h-[88dvh] overflow-hidden rounded-3xl border shadow-[0_0_65px_rgba(232,168,139,0.38)] ${
                      activeHeartModal.is_final
                        ? 'max-w-lg border-amber-200/50 bg-gradient-to-b from-[#2c0512] via-[#3f091b] to-[#1a030b]'
                        : 'max-w-md border-rose-300/40 bg-gradient-to-b from-[#280612] via-[#340917] to-[#1b040c]'
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {activeHeartModal.is_final && (
                      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
                        {SPECIAL_BURST_HEARTS.map((h, i) => (
                          <span
                            key={i}
                            className="absolute left-1/2 top-1/3 text-2xl sm:text-3xl animate-burst-heart"
                            style={{ ['--tx' as string]: h.tx, ['--ty' as string]: h.ty, ['--rot' as string]: h.rot, ['--delay' as string]: h.delay }}
                          >
                            💝
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="relative z-10 flex flex-col max-h-[88dvh] p-5 sm:p-8 text-center">
                      {activeHeartModal.is_final ? (
                        <div className="special-envelope-flap mx-auto mb-3 w-24 h-16 rounded-2xl bg-gradient-to-b from-amber-200/25 to-rose-500/35 border border-amber-200/50 flex items-center justify-center shadow-lg shrink-0">
                          <span className="text-4xl sm:text-5xl">💝</span>
                        </div>
                      ) : (
                        <div className="mx-auto mb-3 w-16 h-16 rounded-full heart-orb-rosegold border border-amber-200/50 flex items-center justify-center shadow-lg shrink-0">
                          <span className="text-3xl">💝</span>
                        </div>
                      )}

                      <div className="inline-flex items-center justify-center gap-2 mx-auto px-3 py-1 rounded-full bg-amber-200/15 border border-amber-200/35 text-amber-100 text-xs font-semibold mb-3 shrink-0">
                        <span>Memory {activeHeartModal.number} of 10</span>
                        <span>💝</span>
                      </div>

                      <div className={`overflow-y-auto px-1 space-y-4 flex-1 ${activeHeartModal.is_final ? 'animate-letter-rise' : ''}`}>
                        <div className="rounded-2xl bg-white/10 border border-rose-200/25 p-4 sm:p-5 text-left sm:text-center">
                          <p className="special-serif text-base sm:text-lg text-rose-50 leading-relaxed whitespace-pre-line">
                            {activeHeartModal.message}
                          </p>
                        </div>

                        {activeHeartModal.is_final && activeHeartModal.final_signature && (
                          <div className="pt-2 pb-1">
                            <p className="special-script text-3xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-100 via-pink-200 to-rose-200 drop-shadow-[0_2px_12px_rgba(244,114,182,0.45)] leading-snug">
                              {activeHeartModal.final_signature}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="mt-5 pt-3 border-t border-rose-300/20 flex flex-wrap gap-2.5 justify-center shrink-0">
                        {(() => {
                          const heartsList = heartsStatus?.hearts || [];
                          const nextHeart = heartsList.find(h => h.id === activeHeartModal.id + 1 && h.unlocked);
                          return nextHeart ? (
                            <button
                              type="button"
                              onClick={() => setActiveHeartModal(nextHeart)}
                              className="flex-1 min-w-[130px] min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-200/20 hover:bg-amber-200/30 border border-amber-200/45 text-amber-100 font-semibold text-sm transition-all touch-manipulation"
                            >
                              Heart {nextHeart.number} →
                            </button>
                          ) : null;
                        })()}
                        <button
                          type="button"
                          onClick={() => setActiveHeartModal(null)}
                          className="flex-1 min-w-[130px] min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500/90 hover:opacity-95 text-white font-bold text-sm shadow-lg shadow-rose-500/30 transition-all touch-manipulation"
                        >
                          Close 💝
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Romantic Envelope-Opening Animation Modal */}
              {revealingSection && (
                <div
                  className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center overflow-hidden p-3 sm:p-4"
                  onClick={() => setRevealingSection(null)}
                >
                  <div
                    className="relative max-w-sm sm:max-w-md w-full animate-envelope-pop"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Floating burst hearts */}
                    <div className="pointer-events-none absolute left-1/2 top-1/2 z-20">
                      {SPECIAL_BURST_HEARTS.map((h, i) => (
                        <span
                          key={i}
                          className="absolute text-2xl sm:text-3xl animate-burst-heart"
                          style={{
                            ['--tx' as string]: h.tx,
                            ['--ty' as string]: h.ty,
                            ['--rot' as string]: h.rot,
                            ['--delay' as string]: h.delay,
                          }}
                        >
                          {h.char}
                        </span>
                      ))}
                    </div>

                    {/* Envelope Graphic + Emerging Letter */}
                    <div className="relative rounded-3xl border border-pink-300/40 bg-gradient-to-b from-rose-950 via-pink-950 to-rose-900 p-5 sm:p-8 shadow-[0_0_60px_rgba(244,114,182,0.4)] overflow-hidden text-center">
                      <div
                        className="special-envelope-flap mx-auto mb-4 w-20 h-12 sm:w-24 sm:h-14 rounded-t-2xl bg-gradient-to-b from-pink-400/40 to-rose-500/40 border border-pink-200/40 flex items-center justify-center shadow-inner"
                      >
                        <span className="text-2xl sm:text-3xl">{revealingSection.emoji}</span>
                      </div>

                      <div className="animate-letter-rise space-y-3.5 sm:space-y-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-400/20 border border-pink-200/30 text-pink-100 text-xs font-semibold">
                          <span>💌</span>
                          <span>{revealingSection.label} Surprise Unlocked</span>
                        </div>
                        <h3 className="special-script text-3xl sm:text-4xl font-bold text-pink-100">
                          For My Angry Bird {revealingSection.emoji}
                        </h3>
                        <p className="special-serif italic text-sm sm:text-base text-pink-100/95 leading-relaxed bg-white/10 rounded-2xl p-3.5 sm:p-4 border border-pink-200/25">
                          “{revealingSection.letter || revealingSection.tagline}”
                        </p>
                        <button
                          type="button"
                          onClick={() => setRevealingSection(null)}
                          className="w-full min-h-[44px] py-3 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-red-500 hover:from-pink-400 hover:to-rose-400 text-white font-bold text-sm shadow-lg shadow-rose-500/30 transition-all touch-manipulation"
                        >
                          Open Today’s Surprise ✨
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            </>
          ) : activeFilter === 'little-new-world' ? (
            <TreasureHunt
              apiBaseUrl={API_BASE_URL}
              onBackToSpecial={() => selectFilter('special')}
            />
          ) : activeFilter === 'midnight-room' ? (
            <MidnightRoom
              apiBaseUrl={API_BASE_URL}
              onBackToSpecial={() => selectFilter('special')}
            />
          ) : activeFilter === 'catch-my-hearts' ? (
            <CatchHeartsGame
              apiBaseUrl={API_BASE_URL}
              onBackToSpecial={() => selectFilter('special')}
            />
          ) : activeFilter === 'memory-match' ? (
            <MemoryMatchGame
              apiBaseUrl={API_BASE_URL}
              onBackToSpecial={() => selectFilter('special')}
            />
          ) : activeFilter === 'time-capsule' ? (
            <TimeCapsule
              apiBaseUrl={API_BASE_URL}
              onBackToSpecial={() => selectFilter('special')}
            />
          ) : (
          <>
          {uploadError && (
            <div className="mb-6 p-4 rounded-xl bg-red-950/50 border border-red-800/80 text-red-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-lg">⚠️</span>
                <p className="text-sm font-medium">{uploadError}</p>
              </div>
              <button
                onClick={() => setUploadError(null)}
                className="text-red-400 hover:text-red-100 text-sm font-bold px-2 py-1"
              >
                Dismiss
              </button>
            </div>
          )}

          {statusMessage && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-950/50 border border-emerald-800/80 text-emerald-200 flex items-center justify-between">
              <p className="text-sm font-medium">{statusMessage}</p>
              <button
                onClick={() => setStatusMessage(null)}
                className="text-emerald-400 hover:text-emerald-100 text-sm font-bold px-2 py-1"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-1">
                {activeFilter === 'favorites' ? 'Your Favorite Songs' :
                  activeFilter === 'anirudh' ? '⚡ Anirudh Ravichander Hits' :
                  activeFilter === 'yuvan' ? '🎸 Yuvan Shankar Raja Hits' :
                  activeFilter === 'ashu' ? '✨ Ashu Collection' :
                  activeFilter === 'special' ? '🌟 Special Collection' :
                  'Library Songs'}
              </h1>
              <p className="text-sm text-zinc-400">
                {filteredSongs.length} {filteredSongs.length === 1 ? 'track' : 'tracks'} available
              </p>
            </div>
          </div>

          {filteredSongs.length === 0 ? (
            <div className="text-center py-20 px-6 rounded-2xl bg-zinc-900/40 border border-dashed border-zinc-800 flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-zinc-800/80 text-zinc-500 flex items-center justify-center mb-4">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 .895-2 3-2c.767 0 1.464.195 2 .516M9 19c0-1.105 1.343-2 3-2s3 .895 3 2-.895 2-3 2c-.767 0-1.464-.195-2-.516M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 .895-2 3-2c.767 0 1.464.195 2 .516" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-zinc-200 mb-1">
                {searchQuery ? 'No matching songs found' : 'No music in library'}
              </h3>
              <p className="text-sm text-zinc-400 max-w-sm mb-6">
                {searchQuery
                  ? 'Try searching for a different keyword or clear your filter.'
                  : 'Add an external audio URL or upload a track to start streaming.'}
              </p>
              {!searchQuery && (
                <button
                  onClick={() => {
                    if (activeFilter === 'ashu' && !newArtist) setNewArtist('Ashu');
                    if (activeFilter === 'special' && !newArtist) setNewArtist('Special');
                    setShowAddModal(true);
                  }}
                  className="px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-sm transition-all shadow-lg shadow-emerald-500/20"
                >
                  Add First Song
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
              {filteredSongs.map((song) => {
                const isSelected = currentSong?.id === song.id;
                const isFav = favorites.includes(song.id);
                const inAshu = isSongInAshu(song);

                return (
                  <div
                    key={song.id}
                    onClick={() => playSong(song)}
                    className={`group relative p-3.5 rounded-xl transition-all duration-200 cursor-pointer border ${
                      isSelected
                        ? 'bg-zinc-800/90 border-emerald-500/50 shadow-lg shadow-emerald-500/10'
                        : 'bg-zinc-900/60 border-zinc-800/60 hover:bg-zinc-800/60 hover:border-zinc-700'
                    }`}
                  >
                    <div className="w-full aspect-square rounded-lg bg-zinc-800 overflow-hidden relative mb-3 shadow-md flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-900 group">
                      <svg className={`w-12 h-12 transition-transform duration-300 group-hover:scale-110 ${isSelected ? 'text-emerald-400' : 'text-zinc-600'}`} fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
                      </svg>

                      {isSelected && isPlaying && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center gap-1 backdrop-blur-[2px]">
                          <div className="w-1 bg-emerald-400 rounded-full animate-eq-1" />
                          <div className="w-1 bg-emerald-400 rounded-full animate-eq-2" />
                          <div className="w-1 bg-emerald-400 rounded-full animate-eq-3" />
                        </div>
                      )}

                      <div className={`absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity duration-200 ${
                        isSelected && !isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}>
                        <button
                          onClick={(e) => { e.stopPropagation(); playSong(song); }}
                          className="w-11 h-11 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow-xl transform group-hover:scale-105 transition-all hover:bg-emerald-400 pl-0.5"
                        >
                          {isSelected && isPlaying ? (
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
                            </svg>
                          ) : (
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z"/>
                            </svg>
                          )}
                        </button>
                      </div>

                      {isSelected && (
                        <button
                          type="button"
                          onClick={(e) => toggleAshuCollection(song, e)}
                          aria-label={inAshu ? 'Remove from Ashu Collection' : 'Add to Ashu Collection'}
                          title={inAshu ? 'In Ashu Collection (click to remove)' : 'Add to Ashu Collection'}
                          className={`absolute top-2 left-2 z-10 p-1.5 rounded-full bg-black/50 backdrop-blur-sm transition-all ${
                            inAshu ? 'text-cyan-400' : 'text-zinc-300 hover:text-white'
                          }`}
                        >
                          <svg className={`w-4 h-4 ${inAshu ? 'fill-current' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="8" />
                          </svg>
                        </button>
                      )}

                      <button
                        onClick={(e) => toggleFavorite(song.id, e)}
                        className={`absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/50 backdrop-blur-sm transition-all ${
                          isFav ? 'text-emerald-400 opacity-100' : 'text-zinc-300 opacity-90 lg:opacity-0 lg:group-hover:opacity-100 hover:text-white'
                        }`}
                      >
                        <svg className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                        </svg>
                      </button>
                    </div>

                    <div className="min-w-0 pr-11 relative">
                      <h4 className={`font-bold text-sm truncate leading-snug ${isSelected ? 'text-emerald-400' : 'text-zinc-100'}`}>
                        {song.title}
                      </h4>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">{song.artist}</p>

                      <button
                        onClick={(e) => openEditModal(song, e)}
                        className="absolute top-0 right-5 text-zinc-400 hover:text-emerald-400 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity p-0.5"
                        title="Edit track"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>

                      <button
                        onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(song.id); }}
                        className="absolute top-0 right-0 text-zinc-400 hover:text-red-400 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity p-0.5"
                        title="Delete song"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </>
          )}
        </main>
      </div>

      {/* Add / Upload Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Add Music</h3>
              <button onClick={() => setShowAddModal(false)} className="text-zinc-400 hover:text-white text-sm">✕</button>
            </div>

            <div className="flex gap-2 mb-4 bg-zinc-950 p-1 rounded-lg border border-zinc-800">
              <button
                type="button"
                onClick={() => setAddMode('url')}
                className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  addMode === 'url' ? 'bg-emerald-500 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                External Audio URL
              </button>
              <button
                type="button"
                onClick={() => setAddMode('file')}
                className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  addMode === 'file' ? 'bg-emerald-500 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Upload File
              </button>
            </div>

            {addMode === 'url' ? (
              <form onSubmit={handleAddExternalSong} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">Song Title</label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Why This Kolaveri Di"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">Artist (optional)</label>
                  <input
                    type="text"
                    value={newArtist}
                    onChange={(e) => setNewArtist(e.target.value)}
                    placeholder="e.g. Anirudh Ravichander"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">Permanent Audio URL *</label>
                  <input
                    type="url"
                    required
                    value={newAudioUrl}
                    onChange={(e) => setNewAudioUrl(e.target.value)}
                    placeholder="https://cdn.example.com/music/song.mp3"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="flex gap-2 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-black disabled:opacity-50"
                  >
                    {isUploading ? 'Adding...' : 'Add Track'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                {!adminStatus.allow_local_upload && (
                  <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/60 p-3 rounded-lg">
                    Direct file uploads are disabled on this host to protect storage limits. Use the External Audio URL tab instead.
                  </p>
                )}
                <div className="space-y-3">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Optional Title"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                  <input
                    type="text"
                    value={newArtist}
                    onChange={(e) => setNewArtist(e.target.value)}
                    placeholder="Optional Artist"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isUploading || !adminStatus.allow_local_upload}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-black disabled:opacity-40"
                  >
                    Choose Audio File
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Track Modal */}
      {editingSong && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-4">Edit Track</h3>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">Artist</label>
                <input
                  type="text"
                  required
                  value={editArtist}
                  onChange={(e) => setEditArtist(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1">External Audio URL (optional)</label>
                <input
                  type="url"
                  value={editAudioUrl}
                  onChange={(e) => setEditAudioUrl(e.target.value)}
                  placeholder="https://cdn.example.com/music/track.mp3"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSong(null)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adminBusy}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-black disabled:opacity-50"
                >
                  {adminBusy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Panel Modal */}
      {showAdminModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Admin & Storage Settings</h3>
              <button onClick={() => setShowAdminModal(false)} className="text-zinc-400 hover:text-white text-sm">✕</button>
            </div>

            <div className="text-xs text-zinc-400 bg-zinc-950 border border-zinc-800 rounded-lg p-3 space-y-1">
              <div>API: <span className="text-zinc-200">{API_BASE_URL}</span></div>
              <div>Tracks loaded: <span className="text-zinc-200">{songs.length}</span></div>
              <div>Admin auth: <span className="text-zinc-200">{adminStatus.admin_required ? (adminStatus.authorized ? 'Unlocked' : 'Locked') : 'Not required'}</span></div>
              <div>Local upload: <span className="text-zinc-200">{adminStatus.allow_local_upload ? 'Enabled' : 'Disabled (External URL only)'}</span></div>
            </div>

            <form onSubmit={handleVerifyAdmin} className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-400">Admin Token</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={adminTokenInput}
                  onChange={(e) => setAdminTokenInput(e.target.value)}
                  placeholder="Enter ADMIN_TOKEN"
                  className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={adminBusy}
                  className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-black"
                >
                  Verify
                </button>
              </div>
            </form>

            <div className="space-y-2 pt-2 border-t border-zinc-800">
              <label className="block text-xs font-semibold text-zinc-400">Bulk-Assign External Audio Base URL</label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={bulkBaseUrl}
                  onChange={(e) => setBulkBaseUrl(e.target.value)}
                  placeholder="https://pub-xxx.r2.dev/music"
                  className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  disabled={adminBusy || !bulkBaseUrl.trim()}
                  onClick={handleBulkBaseUrl}
                  className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Apply
                </button>
              </div>
              <p className="text-[11px] text-zinc-500">
                Attaches permanent audio URLs to tracks that do not have one yet without deleting existing rows.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDeleteId !== null && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Delete Track?</h3>
            <p className="text-sm text-zinc-400 mb-6">This will remove the track from the library and delete any local file on disk.</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-zinc-300"
              >
                Cancel
              </button>
              <button
                onClick={(e) => handleDeleteSong(confirmDeleteId, e)}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-sm font-semibold text-white shadow-lg shadow-red-600/30"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Bottom Player Bar */}
      <footer className="h-auto pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] px-3 md:h-24 md:py-0 md:px-8 bg-zinc-950/95 border-t border-zinc-800/80 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 md:gap-4 relative z-40 backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3 w-full md:w-1/4 md:min-w-[200px]">
          {currentSong ? (
            <>
              <div className="w-10 h-10 md:w-14 md:h-14 rounded-lg bg-zinc-800 border border-zinc-700/50 flex items-center justify-center text-emerald-400 shadow-md shrink-0 relative overflow-hidden">
                <svg className="w-5 h-5 md:w-7 md:h-7" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-semibold text-xs sm:text-sm text-white truncate">{currentSong.title}</h4>
                <p className="text-[11px] sm:text-xs text-zinc-400 truncate mt-0.5">{currentSong.artist}</p>
              </div>
              <button
                type="button"
                onClick={(e) => toggleAshuCollection(currentSong, e)}
                aria-label={isSongInAshu(currentSong) ? 'Remove from Ashu Collection' : 'Add to Ashu Collection'}
                title={isSongInAshu(currentSong) ? 'In Ashu Collection (click to remove)' : 'Add to Ashu Collection'}
                className={`ml-1 p-1.5 transition-colors shrink-0 ${
                  isSongInAshu(currentSong) ? 'text-cyan-400' : 'text-zinc-500 hover:text-white'
                }`}
              >
                <svg className={`w-5 h-5 ${isSongInAshu(currentSong) ? 'fill-current' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="8" />
                </svg>
              </button>
              <button
                onClick={(e) => toggleFavorite(currentSong.id, e)}
                className={`ml-0.5 p-1.5 transition-colors shrink-0 ${
                  favorites.includes(currentSong.id) ? 'text-emerald-400' : 'text-zinc-500 hover:text-white'
                }`}
              >
                <svg className={`w-5 h-5 ${favorites.includes(currentSong.id) ? 'fill-current' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                </svg>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-3 text-zinc-500">
              <div className="w-10 h-10 md:w-12 md:h-12 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                ♪
              </div>
              <span className="text-xs font-medium">Select a song to start playing</span>
            </div>
          )}
        </div>

        <div className="w-full md:flex-1 md:max-w-2xl px-0 md:px-4 flex flex-col items-center gap-1.5 md:gap-2">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsShuffle(!isShuffle)}
              className={`p-2 rounded-full transition-colors ${isShuffle ? 'text-emerald-400' : 'text-zinc-400 hover:text-white'}`}
              title="Shuffle"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
              </svg>
            </button>

            <button
              onClick={handlePrevTrack}
              disabled={!currentSong}
              className="text-zinc-300 hover:text-white disabled:text-zinc-600 transition-colors p-1"
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
              </svg>
            </button>

            <button
              onClick={togglePlayPause}
              disabled={!currentSong}
              className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-600 text-black flex items-center justify-center transition-transform active:scale-95 shadow-lg shadow-emerald-500/20 pl-0.5"
            >
              {isPlaying ? (
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
                </svg>
              ) : (
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z"/>
                </svg>
              )}
            </button>

            <button
              onClick={handleNextTrack}
              disabled={!currentSong}
              className="text-zinc-300 hover:text-white disabled:text-zinc-600 transition-colors p-1"
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
              </svg>
            </button>

            <button
              onClick={() => setIsLoop(!isLoop)}
              className={`p-2 rounded-full transition-colors ${isLoop ? 'text-emerald-400' : 'text-zinc-400 hover:text-white'}`}
              title="Repeat"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          </div>

          <div className="w-full flex items-center gap-3">
            <span className="text-[11px] font-medium text-zinc-400 w-9 text-right">{formatTime(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(e) => {
                const newTime = parseFloat(e.target.value);
                setCurrentTime(newTime);
                if (audioRef.current) audioRef.current.currentTime = newTime;
              }}
              disabled={!currentSong}
              className="flex-1 h-1.5 rounded-lg accent-emerald-500 cursor-pointer disabled:cursor-not-allowed"
            />
            <span className="text-[11px] font-medium text-zinc-400 w-9">{formatTime(duration)}</span>
          </div>
        </div>

        <div className="hidden md:flex md:w-1/4 md:min-w-[140px] justify-end items-center gap-3">
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="text-zinc-400 hover:text-white transition-colors"
          >
            {isMuted || volume === 0 ? (
              <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              </svg>
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => {
              const newVol = parseFloat(e.target.value);
              setVolume(newVol);
              if (isMuted) setIsMuted(false);
            }}
            className="w-24 h-1.5 accent-emerald-500 cursor-pointer"
          />
        </div>
      </footer>
    </div>
  );
}
