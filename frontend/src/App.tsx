import React, { useState, useEffect, useRef, useMemo } from 'react';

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
  const [activeFilter, setActiveFilter] = useState<'all' | 'favorites' | 'anirudh' | 'yuvan' | 'ashu' | 'special'>('all');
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

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const adminHeaders = (tokenOverride?: string): Record<string, string> => {
    const token = (tokenOverride !== undefined ? tokenOverride : adminToken).trim();
    return token ? { 'X-Admin-Token': token } : {};
  };

  const fetchSongs = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/songs`);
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
  }, []);

  useEffect(() => {
    localStorage.setItem('spotfree_favorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('spotfree_ashu_ids', JSON.stringify(ashuIds));
  }, [ashuIds]);

  useEffect(() => {
    if (currentSong && audioRef.current) {
      const streamUrl = currentSong.audio_url || `${API_BASE_URL}/songs/${currentSong.id}/stream`;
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

  const selectFilter = (filterKey: 'all' | 'favorites' | 'anirudh' | 'yuvan' | 'ashu' | 'special') => {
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
        <span>All Tracks ({songs.length})</span>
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
        <span>Special Collection ({specialCount})</span>
      </button>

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
            className="w-full pl-10 pr-9 py-2 bg-zinc-900/90 border border-zinc-800 rounded-full text-sm placeholder-zinc-500 text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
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

      {/* Mobile Three-Line Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[82vw] h-full bg-[#09090b] border-r border-zinc-800 p-5 flex flex-col justify-between shadow-2xl"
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
        <aside className="w-64 border-r border-zinc-800/80 bg-[#09090b] p-6 hidden lg:flex flex-col justify-between">
          <div className="space-y-6">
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
        <main className="flex-1 p-4 sm:p-6 md:p-8 overflow-y-auto pb-36 sm:pb-32">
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
      <footer className="h-auto py-2.5 px-3 md:h-24 md:py-0 md:px-8 bg-zinc-950/95 border-t border-zinc-800/80 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 md:gap-4 relative z-40 backdrop-blur-xl shrink-0">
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
