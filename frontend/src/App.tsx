import React, { useState, useEffect, useRef, useMemo } from 'react';

interface Song {
  id: number;
  title: string;
  artist: string;
  file_path: string;
  duration?: number;
}

const API_BASE_URL = typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname || '127.0.0.1'}:8000/api` : 'http://127.0.0.1:8000/api';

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
  const [activeFilter, setActiveFilter] = useState<'all' | 'favorites' | 'anirudh' | 'ilaiyaraaja' | 'kakkisattai'>('all');
  const [favorites, setFavorites] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('spotfree_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Fetch all songs
  const fetchSongs = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/songs`);
      if (res.ok) {
        const data = await res.json();
        setSongs(data);
      }
    } catch (err) {
      console.error("Failed to fetch songs:", err);
    }
  };

  useEffect(() => {
    fetchSongs();
  }, []);

  // Save favorites
  useEffect(() => {
    localStorage.setItem('spotfree_favorites', JSON.stringify(favorites));
  }, [favorites]);

  // Audio effect when current song changes
  useEffect(() => {
    if (currentSong && audioRef.current) {
      audioRef.current.src = `${API_BASE_URL}/songs/${currentSong.id}/stream`;
      audioRef.current.play().then(() => {
        setIsPlaying(true);
      }).catch(err => {
        console.warn("Autoplay prevented or playback error:", err);
        setIsPlaying(false);
      });
    }
  }, [currentSong]);

  // Volume effect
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

  const playSong = (song: Song) => {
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

  const ilaiyaraajaCount = useMemo(() => {
    return songs.filter(s => s.artist.toLowerCase().includes('ilaiyaraaja') || s.title.toLowerCase().includes('ilaiyaraaja')).length;
  }, [songs]);

  const kakkiSattaiCount = useMemo(() => {
    return songs.filter(s => 
      s.title.toLowerCase().includes('kakki sattai') || 
      s.artist.toLowerCase().includes('kakki sattai') ||
      s.title.toLowerCase().includes('kadhal kan') ||
      s.title.toLowerCase().includes('cool') ||
      s.title.toLowerCase().includes('kattikida') ||
      s.title.toLowerCase().includes('shake that')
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
      } else if (activeFilter === 'ilaiyaraaja') {
        matchesFilter = song.artist.toLowerCase().includes('ilaiyaraaja') || song.title.toLowerCase().includes('ilaiyaraaja');
      } else if (activeFilter === 'kakkisattai') {
        matchesFilter = song.title.toLowerCase().includes('kakki sattai') || 
                        song.artist.toLowerCase().includes('kakki sattai') ||
                        song.title.toLowerCase().includes('kadhal kan') ||
                        song.title.toLowerCase().includes("i'm so cool") ||
                        song.title.toLowerCase().includes('kattikida') ||
                        song.title.toLowerCase().includes('shake that');
      }

      return matchesSearch && matchesFilter;
    });
  }, [songs, searchQuery, activeFilter, favorites]);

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
    const allowed = ['.mp3', '.wav', '.flac', '.m4a', '.ogg'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!allowed.includes(ext)) {
      setUploadError("Invalid file type. Please upload MP3, WAV, FLAC, M4A, or OGG audio files.");
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${API_BASE_URL}/songs/upload`, {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        const data = await res.json();
        await fetchSongs();
        if (data.song) {
          setCurrentSong(data.song);
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        setUploadError(errData.detail || "Upload failed. Please try again.");
      }
    } catch (err: any) {
      setUploadError("Error uploading file: " + (err.message || "Network error"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteSong = async (songId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`${API_BASE_URL}/songs/${songId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        if (currentSong?.id === songId) {
          if (audioRef.current) audioRef.current.pause();
          setCurrentSong(null);
          setIsPlaying(false);
        }
        setConfirmDeleteId(null);
        fetchSongs();
      }
    } catch (err) {
      console.error("Delete failed:", err);
    }
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const minutes = Math.floor(secs / 60);
    const remainingSeconds = Math.floor(secs % 60);
    return `${minutes}:${remainingSeconds < 10 ? '0' : ''}${remainingSeconds}`;
  };

  return (
    <div 
      className="flex flex-col h-screen w-screen bg-[#09090b] text-zinc-100 select-none overflow-hidden"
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
          console.error("Audio streaming error occurred.");
        }}
      />

      {/* Top Navbar */}
      <header className="h-16 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md px-6 flex items-center justify-between z-20">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-emerald-300 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <svg className="w-6 h-6 text-black fill-current" viewBox="0 0 24 24">
              <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
            </svg>
          </div>
          <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
            SpotFree
          </span>
        </div>

        {/* Search Bar */}
        <div className="relative w-full max-w-md hidden md:block">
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

        {/* Upload Button */}
        <div className="flex items-center gap-3">
          <label className={`group relative flex items-center gap-2 px-4 py-2 rounded-full font-semibold text-sm cursor-pointer transition-all duration-200 shadow-lg shadow-emerald-500/20 ${
            isUploading ? 'bg-zinc-800 text-zinc-400 cursor-not-allowed' : 'bg-emerald-500 hover:bg-emerald-400 text-black active:scale-95'
          }`}>
            <svg className={`w-4 h-4 ${isUploading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {isUploading ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
              )}
            </svg>
            <span>{isUploading ? 'Uploading...' : 'Upload Music'}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,.flac,.m4a,.ogg"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleUploadFile(e.target.files[0]);
                  e.target.value = '';
                }
              }}
              disabled={isUploading}
            />
          </label>
        </div>
      </header>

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
              <nav className="space-y-1">
                <button
                  onClick={() => setActiveFilter('all')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    activeFilter === 'all' 
                      ? 'bg-zinc-800/90 text-emerald-400 shadow-sm' 
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
                  }`}
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 .895-2 3-2c.767 0 1.464.195 2 .516M9 19c0-1.105 1.343-2 3-2s3 .895 3 2-.895 2-3 2c-.767 0-1.464-.195-2-.516M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 .895-2 3-2c.767 0 1.464.195 2 .516" />
                  </svg>
                  <span>All Tracks ({songs.length})</span>
                </button>

                <button
                  onClick={() => setActiveFilter('anirudh')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    activeFilter === 'anirudh' 
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-sm' 
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
                  }`}
                >
                  <span className="text-base">⚡</span>
                  <span>Anirudh Collection ({anirudhCount})</span>
                </button>

                <button
                  onClick={() => setActiveFilter('ilaiyaraaja')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    activeFilter === 'ilaiyaraaja' 
                      ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30 shadow-sm' 
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
                  }`}
                >
                  <span className="text-base">🎼</span>
                  <span>Ilaiyaraaja Classics ({ilaiyaraajaCount})</span>
                </button>

                <button
                  onClick={() => setActiveFilter('kakkisattai')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    activeFilter === 'kakkisattai' 
                      ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30 shadow-sm' 
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
                  }`}
                >
                  <span className="text-base">🚔</span>
                  <span>Kakki Sattai Album ({kakkiSattaiCount})</span>
                </button>

                <button
                  onClick={() => setActiveFilter('favorites')}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    activeFilter === 'favorites' 
                      ? 'bg-zinc-800/90 text-emerald-400 shadow-sm' 
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
                  }`}
                >
                  <svg className={`w-5 h-5 ${activeFilter === 'favorites' ? 'fill-emerald-400' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                  <span>Favorites ({favorites.length})</span>
                </button>
              </nav>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-950 border border-zinc-800/80">
            <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-1">SpotFree Local</h4>
            <p className="text-xs text-zinc-400 leading-relaxed">Spotify-style music streaming powered by SQLite & FastAPI backend.</p>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 p-6 md:p-8 overflow-y-auto pb-32">
          {/* Upload Error Banner */}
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

          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-1">
                {activeFilter === 'favorites' ? 'Your Favorite Songs' :
                 activeFilter === 'anirudh' ? '⚡ Anirudh Ravichander Hits' :
                 activeFilter === 'ilaiyaraaja' ? '🎼 Ilaiyaraaja Classic Collection' :
                 activeFilter === 'kakkisattai' ? '🚔 Kakki Sattai Complete Album' :
                 'Library Songs'}
              </h1>
              <p className="text-sm text-zinc-400">
                {filteredSongs.length} {filteredSongs.length === 1 ? 'track' : 'tracks'} available
              </p>
            </div>
          </div>

          {/* Song Grid */}
          {filteredSongs.length === 0 ? (
            <div className="text-center py-20 px-6 rounded-2xl bg-zinc-900/40 border border-dashed border-zinc-800 flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-zinc-800/80 text-zinc-500 flex items-center justify-center mb-4">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 .895-2 3-2c.767 0 1.464.195 2 .516M9 19c0-1.105 1.343-2 3-2s3 .895 3 2-.895 2-3 2c-.767 0-1.464-.195-2-.516M21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 .895-2 3-2c.767 0-1.464.195 2 .516" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-zinc-200 mb-1">
                {searchQuery ? 'No matching songs found' : 'No music in library'}
              </h3>
              <p className="text-sm text-zinc-400 max-w-sm mb-6">
                {searchQuery ? 'Try searching for a different keyword or clear your filter.' : 'Upload your favorite MP3 or audio files to start streaming instantly.'}
              </p>
              {!searchQuery && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-sm transition-all shadow-lg shadow-emerald-500/20"
                >
                  Upload First Song
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {filteredSongs.map((song) => {
                const isSelected = currentSong?.id === song.id;
                const isFav = favorites.includes(song.id);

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
                    {/* Artwork Container */}
                    <div className="w-full aspect-square rounded-lg bg-zinc-800 overflow-hidden relative mb-3 shadow-md flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-900 group">
                      <svg className={`w-12 h-12 transition-transform duration-300 group-hover:scale-110 ${isSelected ? 'text-emerald-400' : 'text-zinc-600'}`} fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
                      </svg>

                      {/* Animated Playing indicator */}
                      {isSelected && isPlaying && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center gap-1 backdrop-blur-[2px]">
                          <div className="w-1 bg-emerald-400 rounded-full animate-eq-1" />
                          <div className="w-1 bg-emerald-400 rounded-full animate-eq-2" />
                          <div className="w-1 bg-emerald-400 rounded-full animate-eq-3" />
                        </div>
                      )}

                      {/* Overlay Play/Pause Button */}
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

                      {/* Favorite Button Overlay */}
                      <button
                        onClick={(e) => toggleFavorite(song.id, e)}
                        className={`absolute top-2 right-2 p-1.5 rounded-full bg-black/50 backdrop-blur-sm transition-all ${
                          isFav ? 'text-emerald-400 opacity-100' : 'text-zinc-400 opacity-0 group-hover:opacity-100 hover:text-white'
                        }`}
                      >
                        <svg className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                        </svg>
                      </button>
                    </div>

                    {/* Metadata */}
                    <div className="min-w-0 pr-6 relative">
                      <h4 className={`font-bold text-sm truncate leading-snug ${isSelected ? 'text-emerald-400' : 'text-zinc-100'}`}>
                        {song.title}
                      </h4>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">{song.artist}</p>

                      {/* Delete Button */}
                      <button
                        onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(song.id); }}
                        className="absolute top-0 right-0 text-zinc-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity p-0.5"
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

      {/* Confirm Delete Modal */}
      {confirmDeleteId !== null && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Delete Track?</h3>
            <p className="text-sm text-zinc-400 mb-6">This will remove the file permanently from storage and library.</p>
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
      <footer className="h-24 bg-zinc-950/95 border-t border-zinc-800/80 px-4 md:px-8 flex items-center justify-between relative z-40 backdrop-blur-xl">
        {/* Track Info (Left) */}
        <div className="flex items-center gap-4 w-1/4 min-w-[200px]">
          {currentSong ? (
            <>
              <div className="w-14 h-14 rounded-lg bg-zinc-800 border border-zinc-700/50 flex items-center justify-center text-emerald-400 shadow-md shrink-0 relative overflow-hidden">
                <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
                </svg>
              </div>
              <div className="min-w-0">
                <h4 className="font-semibold text-sm text-white truncate">{currentSong.title}</h4>
                <p className="text-xs text-zinc-400 truncate mt-0.5">{currentSong.artist}</p>
              </div>
              <button
                onClick={(e) => toggleFavorite(currentSong.id, e)}
                className={`ml-2 p-1.5 transition-colors hidden sm:block ${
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
              <div className="w-12 h-12 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                ♪
              </div>
              <span className="text-xs font-medium">Select a song to start playing</span>
            </div>
          )}
        </div>

        {/* Player Controls & Seek Bar (Center) */}
        <div className="flex-1 max-w-2xl px-4 flex flex-col items-center gap-2">
          {/* Controls */}
          <div className="flex items-center gap-4">
            {/* Shuffle */}
            <button
              onClick={() => setIsShuffle(!isShuffle)}
              className={`p-2 rounded-full transition-colors ${isShuffle ? 'text-emerald-400' : 'text-zinc-400 hover:text-white'}`}
              title="Shuffle"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
              </svg>
            </button>

            {/* Previous */}
            <button
              onClick={handlePrevTrack}
              disabled={!currentSong}
              className="text-zinc-300 hover:text-white disabled:text-zinc-600 transition-colors p-1"
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
              </svg>
            </button>

            {/* Big Play/Pause Button */}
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

            {/* Next */}
            <button
              onClick={handleNextTrack}
              disabled={!currentSong}
              className="text-zinc-300 hover:text-white disabled:text-zinc-600 transition-colors p-1"
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
              </svg>
            </button>

            {/* Loop */}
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

          {/* Seek Bar */}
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

        {/* Volume Controls (Right) */}
        <div className="w-1/4 min-w-[140px] flex justify-end items-center gap-3">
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
