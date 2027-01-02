import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Disc3,
  Download,
  ExternalLink,
  Flame,
  FolderPlus,
  Heart,
  Home,
  Library,
  Link2,
  ListMusic,
  Loader2,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  User,
  Volume2,
  VolumeX,
  X
} from 'lucide-react'
import { CLOUD_API_BASE, formatTime } from './services/api'
import { mobileAudio } from './audio/mobileAudioEngine'
import { useMobileStore } from './store/useMobileStore'
import { useAuthStore } from './store/useAuthStore'
import { I18N } from './i18n'
import type { DiscoverSource, MobileTab, TrackItem } from './types'
import { NowPlayingSheet } from './components/NowPlayingSheet'
import { ProfileModal } from './components/ProfileModal'
import { SettingsModal } from './components/SettingsModal'

const SOURCES: Array<{ id: DiscoverSource; label: string }> = [
  { id: 'yandex', label: 'Яндекс' },
  { id: 'deezer', label: 'Deezer' },
  { id: 'itunes', label: 'iTunes' },
  { id: 'soundcloud', label: 'SoundCloud' },
  { id: 'youtube', label: 'YouTube' }
]

const MOOD_IDS = ['personal', 'phonk', 'slowed', 'lofi', 'hiphop', 'nightcore', 'chill'] as const
const MOOD_LABELS: Record<string, string> = {
  phonk: 'Phonk',
  slowed: 'Slowed',
  lofi: 'Lo-Fi',
  hiphop: 'Hip-Hop',
  nightcore: 'Nightcore',
  chill: 'Chill'
}

const QUICK_SEARCH_CHIPS = [
  'Phonk',
  'Slowed',
  'Lo-Fi',
  'Miyagi',
  'The Weeknd',
  'Instasamka',
  'Billie Eilish',
  'Synthwave'
]

const TrackRow = memo(function TrackRow({
  track,
  list,
  rank,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onMoveUp,
  onMoveDown,
  moveUpDisabled,
  moveDownDisabled,
  reorderMode = false
}: {
  track: TrackItem
  list: TrackItem[]
  rank?: number
  onAddToPlaylist?: (track: TrackItem) => void
  onRemoveFromPlaylist?: (trackKey: string) => void
  onMoveUp?: () => void
  onMoveDown?: () => void
  moveUpDisabled?: boolean
  moveDownDisabled?: boolean
  reorderMode?: boolean
}): React.JSX.Element {
  const currentTrack = useMobileStore((s) => s.currentTrack)
  const isPlaying = useMobileStore((s) => s.isPlaying)
  const isLoadingStream = useMobileStore((s) => s.isLoadingStream)
  const favorites = useMobileStore((s) => s.favorites)
  const offlineKeys = useMobileStore((s) => s.offlineKeys)
  const downloadingKeys = useMobileStore((s) => s.downloadingKeys)
  const playTrack = useMobileStore((s) => s.playTrack)
  const toggleFavorite = useMobileStore((s) => s.toggleFavorite)
  const downloadTrackOffline = useMobileStore((s) => s.downloadTrackOffline)
  const removeOfflineTrack = useMobileStore((s) => s.removeOfflineTrack)

  const active = currentTrack?.key === track.key
  const isFav = favorites.some((f) => f.key === track.key)
  const isOffline = Boolean(offlineKeys[track.key])
  const isDownloading = Boolean(downloadingKeys[track.key])

  return (
    <div
      className={`sx-track-row flex items-center gap-3 rounded-2xl p-2 transition-colors ${
        active ? 'bg-violet-500/18 border border-violet-400/30' : 'bg-white/[0.03] border border-transparent'
      }`}
    >
      {typeof rank === 'number' && (
        <span className="w-5 shrink-0 text-center font-mono text-xs font-bold text-zinc-500">
          {rank}
        </span>
      )}
      <button
        type="button"
        onClick={() => void playTrack(track, list)}
        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-zinc-900"
      >
        {track.cover_url ? (
          <img src={track.cover_url} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-600/30 to-emerald-500/20">
            <Disc3 className="h-5 w-5 text-zinc-300" />
          </div>
        )}
        {active && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            {isLoadingStream ? (
              <Loader2 className="h-4 w-4 animate-spin text-white" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-white text-white" />
            ) : (
              <Play className="h-4 w-4 fill-white text-white" />
            )}
          </div>
        )}
      </button>

      <button
        type="button"
        onClick={() => void playTrack(track, list)}
        className="min-w-0 flex-1 text-left"
      >
        <div className={`truncate text-sm font-semibold ${active ? 'text-violet-200' : 'text-white'}`}>
          {track.title}
        </div>
        <div className="truncate text-xs text-zinc-400">
          {track.artist}
          {track.duration > 0 ? ` • ${formatTime(track.duration)}` : ''}
        </div>
      </button>

      {reorderMode ? (
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={moveUpDisabled}
            onClick={onMoveUp}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-200 active:bg-violet-500/30 disabled:opacity-25"
            aria-label="Move up"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={moveDownDisabled}
            onClick={onMoveDown}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-200 active:bg-violet-500/30 disabled:opacity-25"
            aria-label="Move down"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => {
              if (isOffline) void removeOfflineTrack(track.key)
              else void downloadTrackOffline(track)
            }}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              isOffline ? 'text-emerald-400' : 'text-zinc-500 active:bg-white/10 active:text-white'
            }`}
            aria-label="Offline"
          >
            {isDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-300" />
            ) : isOffline ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
          </button>
          {onAddToPlaylist && (
            <button
              type="button"
              onClick={() => onAddToPlaylist(track)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-500 active:bg-white/10 active:text-white"
              aria-label="Add to playlist"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
          {onRemoveFromPlaylist && (
            <button
              type="button"
              onClick={() => onRemoveFromPlaylist(track.key)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-500 active:bg-rose-500/15 active:text-rose-300"
              aria-label="Remove"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleFavorite(track)}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isFav ? 'text-rose-400' : 'text-zinc-500'
            }`}
            aria-label="Favorite"
          >
            <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
          </button>
        </>
      )}
    </div>
  )
})

const MiniPlayer = memo(function MiniPlayer(): React.JSX.Element | null {
  const currentTrack = useMobileStore((s) => s.currentTrack)
  const isPlaying = useMobileStore((s) => s.isPlaying)
  const isLoadingStream = useMobileStore((s) => s.isLoadingStream)
  const currentTime = useMobileStore((s) => s.currentTime)
  const duration = useMobileStore((s) => s.duration)
  const favorites = useMobileStore((s) => s.favorites)
  const effectPreset = useMobileStore((s) => s.effectPreset)
  const setNowPlayingOpen = useMobileStore((s) => s.setNowPlayingOpen)
  const togglePlay = useMobileStore((s) => s.togglePlay)
  const nextTrack = useMobileStore((s) => s.nextTrack)
  const prevTrack = useMobileStore((s) => s.prevTrack)
  const seek = useMobileStore((s) => s.seek)
  const toggleFavorite = useMobileStore((s) => s.toggleFavorite)
  const setEffectPreset = useMobileStore((s) => s.setEffectPreset)

  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)

  if (!currentTrack) return null
  const miniPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
  const isFav = favorites.some((f) => f.key === currentTrack.key)

  const handleVolumeChange = (next: number): void => {
    const v = Math.max(0, Math.min(1, next))
    setVolume(v)
    setMuted(v === 0)
    mobileAudio.setVolume(v)
  }

  const toggleMute = (): void => {
    if (muted || volume === 0) {
      const restore = volume > 0 ? volume : 0.8
      setMuted(false)
      setVolume(restore)
      mobileAudio.setVolume(restore)
    } else {
      setMuted(true)
      mobileAudio.setVolume(0)
    }
  }

  return (
    <>
      {/* Mobile Floating Pill */}
      <div
        onClick={() => setNowPlayingOpen(true)}
        className="fixed right-3 bottom-[74px] left-3 z-30 overflow-hidden rounded-2xl border border-white/12 bg-[#12141e]/94 backdrop-blur-xl shadow-2xl lg:hidden"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-center gap-2.5 p-2">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-zinc-800">
            {currentTrack.cover_url ? (
              <img src={currentTrack.cover_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center">♪</div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-white">{currentTrack.title}</div>
            <div className="truncate text-[10.5px] text-zinc-400">{currentTrack.artist}</div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              void togglePlay()
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black"
          >
            {isLoadingStream ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              void nextTrack(false)
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-200"
          >
            <SkipForward className="h-4 w-4 fill-current" />
          </button>
        </div>
        <div className="h-[2px] w-full bg-white/10">
          <div
            className="h-full bg-gradient-to-r from-violet-400 to-emerald-400"
            style={{ width: `${miniPct}%` }}
          />
        </div>
      </div>

      {/* Desktop Full-Width Studio Dock */}
      <div className="fixed right-0 bottom-0 left-0 z-30 hidden h-[82px] items-center justify-between gap-6 border-t border-white/[0.08] bg-[#07080d]/92 px-6 backdrop-blur-2xl lg:flex">
        {/* Left: Track info */}
        <div className="flex w-[30%] min-w-0 items-center gap-3.5">
          <button
            type="button"
            onClick={() => setNowPlayingOpen(true)}
            className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-zinc-900"
          >
            {currentTrack.cover_url ? (
              <img src={currentTrack.cover_url} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-zinc-400">
                <Disc3 className="h-5 w-5" />
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setNowPlayingOpen(true)}
            className="min-w-0 flex-1 text-left"
          >
            <div className="truncate text-[13px] font-semibold text-white hover:underline">
              {currentTrack.title}
            </div>
            <div className="truncate text-[11.5px] text-zinc-400">{currentTrack.artist}</div>
          </button>
          <button
            type="button"
            onClick={() => toggleFavorite(currentTrack)}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/10 ${
              isFav ? 'text-rose-400' : 'text-zinc-400 hover:text-white'
            }`}
            aria-label="Favorite"
          >
            <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Center: Controls & Seek */}
        <div className="flex w-[40%] max-w-xl flex-col items-center gap-1.5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void prevTrack()}
              className="text-zinc-300 transition-colors hover:text-white"
              aria-label="Previous"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlay()}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 active:scale-95"
              aria-label="Play or Pause"
            >
              {isLoadingStream ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void nextTrack(false)}
              className="text-zinc-300 transition-colors hover:text-white"
              aria-label="Next"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
          </div>
          <div className="flex w-full items-center gap-2.5">
            <span className="w-9 text-right font-mono text-[10.5px] text-zinc-500">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.1}
              value={Math.min(currentTime, duration > 0 ? duration : 1)}
              onChange={(e) => seek(Number(e.target.value))}
              className="sx-slider flex-1 cursor-pointer"
            />
            <span className="w-9 font-mono text-[10.5px] text-zinc-500">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right: Sound modes, Lyrics, Volume, Expand */}
        <div className="flex w-[30%] items-center justify-end gap-3">
          <div className="hidden items-center rounded-full border border-white/[0.08] bg-white/[0.03] p-0.5 xl:flex">
            {(
              [
                ['normal', 'Normal'],
                ['slowed', 'Slowed'],
                ['nightcore', 'Nightcore']
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => setEffectPreset(preset)}
                className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                  effectPreset === preset
                    ? 'bg-white text-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setNowPlayingOpen(true)}
            title="Текст и эффекты (L)"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Mic2 className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              className="text-zinc-400 transition-colors hover:text-white"
              aria-label="Mute"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="sx-slider w-20 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setNowPlayingOpen(true)}
            title="Развернуть плеер"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </>
  )
})

export function App(): React.JSX.Element {
  const lang = useMobileStore((s) => s.lang)
  const setLang = useMobileStore((s) => s.setLang)
  const liteMode = useMobileStore((s) => s.liteMode)
  const t = I18N[lang]

  const tab = useMobileStore((s) => s.tab)
  const cloudOnline = useMobileStore((s) => s.cloudOnline)
  const cloudLatencyMs = useMobileStore((s) => s.cloudLatencyMs)
  const waveMood = useMobileStore((s) => s.waveMood)
  const waveTracks = useMobileStore((s) => s.waveTracks)
  const waveBasedOn = useMobileStore((s) => s.waveBasedOn)
  const waveLoading = useMobileStore((s) => s.waveLoading)
  const mixes = useMobileStore((s) => s.mixes)
  const mixesLoading = useMobileStore((s) => s.mixesLoading)
  const refreshingMixIds = useMobileStore((s) => s.refreshingMixIds)
  const openMix = useMobileStore((s) => s.openMix)
  const chartRegion = useMobileStore((s) => s.chartRegion)
  const charts = useMobileStore((s) => s.charts)
  const chartsLoading = useMobileStore((s) => s.chartsLoading)
  const searchQuery = useMobileStore((s) => s.searchQuery)
  const searchSource = useMobileStore((s) => s.searchSource)
  const searchResults = useMobileStore((s) => s.searchResults)
  const searching = useMobileStore((s) => s.searching)
  const favorites = useMobileStore((s) => s.favorites)
  const history = useMobileStore((s) => s.history)
  const playlists = useMobileStore((s) => s.playlists)
  const pcLibrary = useMobileStore((s) => s.pcLibrary)
  const offlineTracks = useMobileStore((s) => s.offlineTracks)
  const offlineBytes = useMobileStore((s) => s.offlineBytes)
  const clearAllOffline = useMobileStore((s) => s.clearAllOffline)
  const syncingCloud = useMobileStore((s) => s.syncingCloud)
  const syncWithCloud = useMobileStore((s) => s.syncWithCloud)
  const importedPlaylists = useMobileStore((s) => s.importedPlaylists)
  const importingUrl = useMobileStore((s) => s.importingUrl)
  const importingLocal = useMobileStore((s) => s.importingLocal)
  const importLocalFiles = useMobileStore((s) => s.importLocalFiles)
  const error = useMobileStore((s) => s.error)

  const init = useMobileStore((s) => s.init)
  const setTab = useMobileStore((s) => s.setTab)
  const setOpenMix = useMobileStore((s) => s.setOpenMix)
  const loadWave = useMobileStore((s) => s.loadWave)
  const loadMixes = useMobileStore((s) => s.loadMixes)
  const refreshSingleMix = useMobileStore((s) => s.refreshSingleMix)
  const loadCharts = useMobileStore((s) => s.loadCharts)
  const setSearchQuery = useMobileStore((s) => s.setSearchQuery)
  const setSearchSource = useMobileStore((s) => s.setSearchSource)
  const runSearch = useMobileStore((s) => s.runSearch)
  const importFromUrl = useMobileStore((s) => s.importFromUrl)
  const deleteImportedPlaylist = useMobileStore((s) => s.deleteImportedPlaylist)
  const createPlaylist = useMobileStore((s) => s.createPlaylist)
  const deletePlaylist = useMobileStore((s) => s.deletePlaylist)
  const addTrackToPlaylist = useMobileStore((s) => s.addTrackToPlaylist)
  const removeTrackFromPlaylist = useMobileStore((s) => s.removeTrackFromPlaylist)
  const reorderPlaylistTrack = useMobileStore((s) => s.reorderPlaylistTrack)
  const playTrack = useMobileStore((s) => s.playTrack)
  const clearError = useMobileStore((s) => s.clearError)

  const [reorderingPlaylist, setReorderingPlaylist] = useState(false)
  const [mixSearch, setMixSearch] = useState('')
  const [mixReversed, setMixReversed] = useState(false)
  useEffect(() => {
    setReorderingPlaylist(false)
    setMixSearch('')
    setMixReversed(false)
  }, [openMix?.id])

  const currentTrackCover = useMobileStore((s) => s.currentTrack?.cover_url ?? null)

  // Global desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toUpperCase()
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return
      }
      const store = useMobileStore.getState()
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        store.setOpenMix(null)
        store.setTab('search')
        return
      }
      if (e.key === '/') {
        e.preventDefault()
        store.setOpenMix(null)
        store.setTab('search')
        return
      }
      if (e.code === 'Space') {
        if (store.currentTrack) {
          e.preventDefault()
          void store.togglePlay()
        }
        return
      }
      if (e.code === 'ArrowRight' && store.currentTrack) {
        e.preventDefault()
        if (e.shiftKey) void store.nextTrack(false)
        else store.seek(Math.min(store.duration || 0, store.currentTime + 5))
        return
      }
      if (e.code === 'ArrowLeft' && store.currentTrack) {
        e.preventDefault()
        if (e.shiftKey) void store.prevTrack()
        else store.seek(Math.max(0, store.currentTime - 5))
        return
      }
      if (e.code === 'KeyL' && store.currentTrack) {
        store.setNowPlayingOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const displayedMixTracks = useMemo(() => {
    if (!openMix) return []
    const needle = mixSearch.trim().toLowerCase()
    const base = needle
      ? openMix.tracks.filter(
          (tr) =>
            (tr.title || '').toLowerCase().includes(needle) ||
            (tr.artist || '').toLowerCase().includes(needle) ||
            (tr.album || '').toLowerCase().includes(needle)
        )
      : openMix.tracks.slice()
    return mixReversed ? base.reverse() : base
  }, [openMix, mixSearch, mixReversed])

  const shuffleAndPlay = (items: TrackItem[]): void => {
    if (items.length === 0) return
    const copy = items.slice()
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = copy[i]
      copy[i] = copy[j]
      copy[j] = tmp
    }
    void playTrack(copy[0], copy)
  }
  const [homeFeedTab, setHomeFeedTab] = useState<'recs' | 'charts'>('recs')
  const [libMode, setLibMode] = useState<'pc' | 'fav' | 'playlists' | 'offline' | 'hist' | 'import'>('pc')
  const [librarySearch, setLibrarySearch] = useState('')

  const formatDurationMinutes = (sec: number): string => {
    const totalMin = Math.max(0, Math.round((sec || 0) / 60))
    if (totalMin <= 0) return ''
    const h = Math.floor(totalMin / 60)
    const m = totalMin % 60
    return h > 0 ? `${h} ${t.hrShort} ${m} ${t.minShort}` : `${m} ${t.minShort}`
  }
  const [newPlaylistName, setNewPlaylistName] = useState('')
  const [pickerTrack, setPickerTrack] = useState<TrackItem | null>(null)
  const [pickerNewName, setPickerNewName] = useState('')
  const [importInput, setImportInput] = useState('')
  const [roomInput, setRoomInput] = useState('')
  const [roomEmbedUrl, setRoomEmbedUrl] = useState<string | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const authProfile = useAuthStore((s) => s.profile)
  const initAuth = useAuthStore((s) => s.init)

  const mainRef = useRef<HTMLElement | null>(null)
  const localFileInputRef = useRef<HTMLInputElement | null>(null)
  const pullStartYRef = useRef<number | null>(null)
  const pullValRef = useRef(0)
  const pullBoxRef = useRef<HTMLDivElement | null>(null)
  const pullLabelRef = useRef<HTMLSpanElement | null>(null)
  const [pullRefreshing, setPullRefreshing] = useState(false)

  const suggestedTracks = useMemo(() => {
    const seen = new Set<string>()
    const out: TrackItem[] = []
    for (const tr of [...waveTracks, ...charts]) {
      if (seen.has(tr.key)) continue
      seen.add(tr.key)
      out.push(tr)
      if (out.length >= 15) break
    }
    return out
  }, [waveTracks, charts])

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>): void => {
    if (tab !== 'home' || openMix || pullRefreshing) {
      pullStartYRef.current = null
      return
    }
    const el = mainRef.current
    if (!el || el.scrollTop > 0) {
      pullStartYRef.current = null
      return
    }
    pullStartYRef.current = e.touches[0]?.clientY ?? null
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>): void => {
    const startY = pullStartYRef.current
    if (startY === null || pullRefreshing) return
    const curY = e.touches[0]?.clientY ?? startY
    const delta = curY - startY
    const next = delta > 0 && (mainRef.current?.scrollTop ?? 0) <= 0 ? Math.min(84, Math.round(delta * 0.45)) : 0
    if (next === pullValRef.current) return
    pullValRef.current = next
    if (pullBoxRef.current) {
      pullBoxRef.current.style.height = `${next}px`
      pullBoxRef.current.style.opacity = next > 4 ? '1' : '0'
    }
    if (pullLabelRef.current) {
      pullLabelRef.current.textContent = next >= 56 ? t.releaseToRefresh : t.pullToRefresh
    }
  }

  const handleTouchEnd = (): void => {
    const released = pullValRef.current
    pullStartYRef.current = null
    if (released >= 56 && !pullRefreshing && tab === 'home' && !openMix) {
      setPullRefreshing(true)
      pullValRef.current = 44
      if (pullBoxRef.current) {
        pullBoxRef.current.style.height = '44px'
        pullBoxRef.current.style.opacity = '1'
      }
      if (pullLabelRef.current) {
        pullLabelRef.current.textContent = t.refreshing
      }
      void Promise.allSettled([loadWave(waveMood, true), loadMixes(true), loadCharts(chartRegion)]).finally(() => {
        setPullRefreshing(false)
        pullValRef.current = 0
        if (pullBoxRef.current) {
          pullBoxRef.current.style.height = '0px'
          pullBoxRef.current.style.opacity = '0'
        }
      })
    } else {
      pullValRef.current = 0
      if (pullBoxRef.current) {
        pullBoxRef.current.style.height = '0px'
        pullBoxRef.current.style.opacity = '0'
      }
    }
  }

  useEffect(() => {
    void init()
    void initAuth()
  }, [init, initAuth])

  useEffect(() => {
    if (tab !== 'search') return
    const q = searchQuery.trim()
    if (q.length < 2) return
    const timer = setTimeout(() => void runSearch(q, searchSource), 350)
    return () => clearTimeout(timer)
  }, [searchQuery, searchSource, tab, runSearch])

  useEffect(() => {
    const onBack = (): void => {
      if (pickerTrack) {
        setPickerTrack(null)
        return
      }
      if (profileOpen) {
        setProfileOpen(false)
        return
      }
      if (settingsOpen) {
        setSettingsOpen(false)
        return
      }
      const st = useMobileStore.getState()
      if (st.nowPlayingOpen) {
        st.setNowPlayingOpen(false)
        return
      }
      if (st.openMix) {
        st.setOpenMix(null)
        return
      }
      if (st.tab !== 'home') {
        st.setTab('home')
        return
      }
      mobileAudio.minimizeApp()
    }
    window.addEventListener('soundlexBack', onBack)
    return () => window.removeEventListener('soundlexBack', onBack)
  }, [pickerTrack, profileOpen, settingsOpen])

  const openRoomFromInput = (): void => {
    const raw = roomInput.trim()
    if (!raw) return
    if (/^https?:\/\//i.test(raw)) {
      setRoomEmbedUrl(raw)
      return
    }
    const cleanCode = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
    if (cleanCode.length >= 4) {
      setRoomEmbedUrl(`${CLOUD_API_BASE}/room/${cleanCode}`)
    }
  }

  const handleImportSubmit = async (): Promise<void> => {
    const ok = await importFromUrl(importInput)
    if (ok) setImportInput('')
  }

  const handleLocalFilesChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const files = e.target.files
    if (!files || files.length === 0) return
    const count = await importLocalFiles(files)
    e.target.value = ''
    if (count > 0) setLibMode('offline')
  }

  const libNeedle = librarySearch.trim().toLowerCase()
  const filterTracks = (items: TrackItem[]): TrackItem[] => {
    if (!libNeedle) return items
    return items.filter(
      (tr) =>
        (tr.title || '').toLowerCase().includes(libNeedle) ||
        (tr.artist || '').toLowerCase().includes(libNeedle) ||
        (tr.album || '').toLowerCase().includes(libNeedle)
    )
  }
  const filteredPcLibrary = useMemo(() => filterTracks(pcLibrary), [pcLibrary, libNeedle])
  const filteredOfflineTracks = useMemo(() => filterTracks(offlineTracks), [offlineTracks, libNeedle])
  const filteredFavorites = useMemo(() => filterTracks(favorites), [favorites, libNeedle])
  const filteredHistory = useMemo(() => filterTracks(history), [history, libNeedle])
  const filteredPlaylists = useMemo(() => {
    if (!libNeedle) return playlists
    return playlists.filter(
      (pl) =>
        pl.name.toLowerCase().includes(libNeedle) ||
        pl.tracks.some(
          (tr) =>
            (tr.title || '').toLowerCase().includes(libNeedle) ||
            (tr.artist || '').toLowerCase().includes(libNeedle)
        )
    )
  }, [playlists, libNeedle])
  const filteredImports = useMemo(() => {
    if (!libNeedle) return importedPlaylists
    return importedPlaylists.filter(
      (pl) =>
        pl.name.toLowerCase().includes(libNeedle) ||
        pl.tracks.some(
          (tr) =>
            (tr.title || '').toLowerCase().includes(libNeedle) ||
            (tr.artist || '').toLowerCase().includes(libNeedle)
        )
    )
  }, [importedPlaylists, libNeedle])

  return (
    <div
      data-lite={liteMode ? 'true' : undefined}
      className="relative flex h-full overflow-hidden bg-[#050508] text-white"
    >
      {/* Dynamic Ambient Cover Backdrop */}
      {currentTrackCover && !liteMode && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={currentTrackCover}
            alt=""
            className="h-full w-full scale-110 object-cover opacity-[0.14] blur-[90px] transition-opacity duration-700"
          />
          <div className="absolute inset-0 bg-[#050508]/75" />
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="relative z-10 hidden w-64 shrink-0 flex-col border-r border-white/[0.07] bg-[#07080d]/82 px-3 py-4 backdrop-blur-xl lg:flex lg:pb-24">
        <a href="/" className="mb-5 flex items-center gap-2.5 px-2 text-white no-underline">
          <img
            src={`${import.meta.env.BASE_URL}icon.png`}
            alt="Soundlex"
            className="h-8 w-8 rounded-xl border border-white/10"
          />
          <div className="min-w-0">
            <div className="font-display text-base leading-tight font-bold">Soundlex</div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  cloudOnline ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-zinc-600'
                }`}
              />
              <span className="truncate">
                {cloudOnline ? `Cloud DE • ${cloudLatencyMs ?? '—'} ms` : t.connectingCloud}
              </span>
            </div>
          </div>
        </a>

        <nav className="space-y-1">
          {(
            [
              ['home', t.tabHome, Home],
              ['search', t.tabSearch, Search],
              ['library', t.tabLibrary, Library],
              ['room', t.tabRoom, Radio]
            ] as Array<[MobileTab, string, typeof Home]>
          ).map(([id, label, Icon]) => {
            const active = tab === id && !openMix
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setOpenMix(null)
                  setTab(id)
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-violet-300' : ''}`} />
                <span>{label}</span>
              </button>
            )
          })}
        </nav>

        <div className="mt-6 flex min-h-0 flex-1 flex-col">
          <div className="mb-2 px-3 font-mono text-[10px] font-medium tracking-widest text-zinc-500 uppercase">
            {t.playlistsTab}
          </div>
          <div className="sx-scroll flex-1 space-y-0.5 overflow-y-auto pr-1">
            {playlists.map((pl) => {
              const isOpen = openMix?.id === pl.id
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() =>
                    setOpenMix({
                      id: pl.id,
                      title: pl.name,
                      subtitle: `${pl.tracks.length} ${t.tracksShort}`,
                      tag: t.playlistsTab,
                      covers: pl.tracks.map((tr) => tr.cover_url || '').filter(Boolean).slice(0, 4),
                      track_count: pl.tracks.length,
                      total_duration: pl.tracks.reduce((sum, tr) => sum + (tr.duration || 0), 0),
                      tracks: pl.tracks
                    })
                  }
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                    isOpen
                      ? 'bg-violet-500/18 text-white'
                      : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                  }`}
                >
                  <span className="truncate">{pl.name}</span>
                  <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                    {pl.tracks.length}
                  </span>
                </button>
              )
            })}
            {playlists.length === 0 && (
              <div className="px-3 py-2 text-[11px] text-zinc-600">{t.emptyPlaylists}</div>
            )}
          </div>
        </div>

        <div className="mt-3 space-y-1.5 border-t border-white/[0.07] pt-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-2 text-left text-xs text-zinc-200 transition-colors hover:bg-white/[0.08]"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-violet-500/40 to-emerald-500/30">
                {authProfile?.avatar_url ? (
                  <img src={authProfile.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <User className="h-3.5 w-3.5" />
                )}
              </span>
              <span className="truncate font-medium">
                {authProfile?.display_name || authProfile?.username || (lang === 'ru' ? 'Войти в аккаунт' : 'Sign in')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center justify-between px-2 text-[10.5px] text-zinc-500">
            <a href="/" className="hover:text-zinc-200">
              Скачать ПК / APK ↗
            </a>
            <button
              type="button"
              onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}
              className="font-mono uppercase hover:text-white"
            >
              {lang === 'ru' ? 'RU' : 'EN'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
      {/* Top Status Bar with RU/EN Language Switcher (mobile only) */}
      <header className="safe-top flex shrink-0 items-center justify-between px-4 pb-2 lg:hidden">
        <div className="flex items-center gap-2.5">
          <img src={`${import.meta.env.BASE_URL}icon.png`} alt="Soundlex" className="h-8 w-8 rounded-xl shadow-lg" />
          <div>
            <div className="text-sm leading-tight font-bold tracking-tight">Soundlex</div>
            <div className="text-[10px] text-zinc-400">
              {cloudOnline
                ? `Cloud DE • ${cloudLatencyMs ?? '—'} ms`
                : t.connectingCloud}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}
            className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold tracking-wide text-zinc-200 uppercase active:scale-95"
          >
            {lang === 'ru' ? 'RU' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-zinc-200 active:scale-95"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Profile"
            className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-gradient-to-br from-violet-500/35 to-emerald-500/25 text-white active:scale-95"
          >
            {authProfile?.avatar_url ? (
              <img src={authProfile.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <User className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {error && (
        <div className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-950/60 px-3 py-2 text-xs text-rose-100">
          <span className="truncate">{error}</span>
          <button type="button" onClick={clearError} className="shrink-0 p-0.5">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Scroll Area */}
      <main
        ref={mainRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="sx-scroll no-scrollbar flex-1 overflow-y-auto px-4 pb-40 lg:px-8 lg:pt-6 lg:pb-28"
      >
        <div className="mx-auto w-full max-w-6xl">
        {tab === 'home' && !openMix && (
          <div
            ref={pullBoxRef}
            style={{ height: pullRefreshing ? 44 : 0, opacity: pullRefreshing ? 1 : 0 }}
            className="flex items-center justify-center overflow-hidden transition-[height,opacity] duration-150"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-[11px] font-semibold text-violet-100">
              <RefreshCw className={`h-3.5 w-3.5 ${pullRefreshing ? 'animate-spin' : ''}`} />
              <span ref={pullLabelRef}>
                {pullRefreshing ? t.refreshing : t.pullToRefresh}
              </span>
            </div>
          </div>
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${tab}-${openMix?.id ?? 'main'}-${libMode}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {openMix ? (
              <div className="space-y-4 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReorderingPlaylist(false)
                      setOpenMix(null)
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{t.back}</span>
                  </button>
                  {openMix.id.startsWith('pl-') && openMix.tracks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setReorderingPlaylist((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                        reorderingPlaylist
                          ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100'
                          : 'border-violet-400/30 bg-violet-500/15 text-violet-100'
                      }`}
                    >
                      {reorderingPlaylist ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      )}
                      <span>{reorderingPlaylist ? t.doneBtn : t.reorderBtn}</span>
                    </button>
                  )}
                  {!openMix.id.startsWith('imp-') && !openMix.id.startsWith('pl-') && (
                    <button
                      type="button"
                      disabled={Boolean(refreshingMixIds[openMix.id])}
                      onClick={() => void refreshSingleMix(openMix)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-100"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${refreshingMixIds[openMix.id] ? 'animate-spin' : ''}`}
                      />
                      <span>{t.otherTracks}</span>
                    </button>
                  )}
                </div>

                <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-violet-600/25 via-transparent to-emerald-500/15 p-4">
                  <div className="text-[10px] font-semibold tracking-wider text-violet-200 uppercase">
                    {openMix.tag || t.collection}
                  </div>
                  <h1 className="mt-1 text-xl font-bold">{openMix.title}</h1>
                  <p className="mt-0.5 text-xs text-zinc-300">{openMix.subtitle}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        displayedMixTracks[0] && void playTrack(displayedMixTracks[0], displayedMixTracks)
                      }
                      className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold text-black transition-transform hover:scale-[1.03]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{t.playMix}</span>
                    </button>
                    {displayedMixTracks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => shuffleAndPlay(displayedMixTracks)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.14]"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                        <span>Смешать</span>
                      </button>
                    )}
                    {openMix.tracks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setMixReversed((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          mixReversed
                            ? 'border-violet-400/40 bg-violet-500/20 text-violet-100'
                            : 'border-white/12 bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12]'
                        }`}
                      >
                        <ArrowUpDown className="h-3.5 w-3.5" />
                        <span>Перевернуть</span>
                      </button>
                    )}
                    {mixReversed && (
                      <button
                        type="button"
                        onClick={() => setMixReversed(false)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[0.12]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Изначальный порядок</span>
                      </button>
                    )}
                  </div>
                </div>

                {openMix.tracks.length > 3 && (
                  <div className="flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2">
                    <Search className="h-4 w-4 shrink-0 text-zinc-500" />
                    <input
                      type="text"
                      value={mixSearch}
                      onChange={(e) => setMixSearch(e.target.value)}
                      placeholder="Поиск в плейлисте..."
                      className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder-zinc-500 outline-none"
                    />
                    {mixSearch && (
                      <button
                        type="button"
                        onClick={() => setMixSearch('')}
                        className="text-zinc-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  {displayedMixTracks.map((tr, idx) => (
                    <TrackRow
                      key={tr.key}
                      track={tr}
                      list={displayedMixTracks}
                      rank={idx + 1}
                      reorderMode={
                        reorderingPlaylist &&
                        openMix.id.startsWith('pl-') &&
                        !mixReversed &&
                        !mixSearch.trim()
                      }
                      moveUpDisabled={idx === 0}
                      moveDownDisabled={idx === openMix.tracks.length - 1}
                      onMoveUp={() => reorderPlaylistTrack(openMix.id, idx, idx - 1)}
                      onMoveDown={() => reorderPlaylistTrack(openMix.id, idx, idx + 1)}
                      onAddToPlaylist={setPickerTrack}
                      onRemoveFromPlaylist={
                        openMix.id.startsWith('pl-')
                          ? (k) => removeTrackFromPlaylist(openMix.id, k)
                          : undefined
                      }
                    />
                  ))}
                  {displayedMixTracks.length === 0 && (
                    <div className="py-10 text-center text-xs text-zinc-500">{t.emptyPlaylistTracks}</div>
                  )}
                </div>
              </div>
            ) : tab === 'home' ? (
              <div className="space-y-5 pt-1">
                {/* My Wave Hero */}
                <div
                  className="rounded-3xl border border-white/10 p-4"
                  style={{
                    background:
                      'radial-gradient(ellipse 90% 100% at 10% 10%, rgba(124,92,255,0.34), transparent 60%), radial-gradient(ellipse 80% 90% at 95% 95%, rgba(34,197,94,0.22), transparent 60%), rgba(16,18,28,0.85)'
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wider text-violet-200 uppercase">
                        <Sparkles className="h-3 w-3" />
                        {t.personalFeed}
                      </div>
                      <h1 className="mt-0.5 text-2xl font-bold">{t.myWave}</h1>
                      <p className="mt-0.5 truncate text-xs text-zinc-300/85">
                        {waveBasedOn.length > 0 ? `${t.basedOn} ${waveBasedOn.join(' • ')}` : t.waveSubtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadWave(waveMood, true)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/35 text-zinc-200"
                    >
                      <RefreshCw className={`h-4 w-4 ${waveLoading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
                    {MOOD_IDS.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => void loadWave(id)}
                        className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                          waveMood === id
                            ? 'border-white/30 bg-white text-black'
                            : 'border-white/15 bg-black/25 text-zinc-200'
                        }`}
                      >
                        {id === 'personal' ? t.moodPersonal : MOOD_LABELS[id]}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={waveTracks.length === 0}
                    onClick={() => waveTracks[0] && void playTrack(waveTracks[0], waveTracks)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-400 to-emerald-400 py-2.5 text-xs font-bold text-black disabled:opacity-50"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>{t.startWave}</span>
                  </button>
                </div>

                {/* Recommendations / Top Chart Pill Switcher */}
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-1">
                  <button
                    type="button"
                    onClick={() => setHomeFeedTab('recs')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-all ${
                      homeFeedTab === 'recs'
                        ? 'bg-white/[0.14] text-white shadow-sm'
                        : 'text-zinc-400'
                    }`}
                  >
                    <Sparkles className={`h-3.5 w-3.5 ${homeFeedTab === 'recs' ? 'text-violet-300' : ''}`} />
                    <span>{t.recommendationsTab}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHomeFeedTab('charts')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-all ${
                      homeFeedTab === 'charts'
                        ? 'bg-white/[0.14] text-white shadow-sm'
                        : 'text-zinc-400'
                    }`}
                  >
                    <Flame className={`h-3.5 w-3.5 ${homeFeedTab === 'charts' ? 'text-orange-400' : ''}`} />
                    <span>{t.topChart}</span>
                  </button>
                </div>

                {homeFeedTab === 'recs' ? (
                  <div className="space-y-5">
                    {/* Playlists & Mixes 2x2 Mosaic Grid */}
                    <section className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="flex items-center gap-1.5 text-base font-bold text-white">
                            <ListMusic className="h-4 w-4 shrink-0 text-violet-300" />
                            <span className="truncate">{t.playlistsAndMixes}</span>
                          </h2>
                          <p className="mt-0.5 text-[11px] text-zinc-400">{t.playlistsAndMixesSub}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void loadMixes(true)}
                          aria-label={t.otherTracks}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-200 active:scale-95"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${mixesLoading ? 'animate-spin' : ''}`} />
                        </button>
                      </div>

                      {mixesLoading && mixes.length === 0 ? (
                        <div className="flex justify-center py-8">
                          <Loader2 className="h-5 w-5 animate-spin text-violet-300" />
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                          {mixes.map((pl) => {
                            const refreshing = Boolean(refreshingMixIds[pl.id])
                            const covers = (pl.covers || []).filter(Boolean)
                            const durLabel = formatDurationMinutes(pl.total_duration)
                            return (
                              <motion.div
                                key={pl.id}
                                whileTap={{ scale: 0.96 }}
                                onClick={() => setOpenMix(pl)}
                                className="flex flex-col rounded-2xl border border-white/[0.08] bg-white/[0.035] p-2.5"
                              >
                                <div className="relative aspect-square overflow-hidden rounded-xl bg-zinc-900">
                                  {covers.length >= 2 ? (
                                    <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-[1px] bg-black/50">
                                      {[0, 1, 2, 3].map((ci) => {
                                        const url = covers[ci % covers.length]
                                        return (
                                          <img
                                            key={ci}
                                            src={url}
                                            alt=""
                                            className="h-full w-full object-cover"
                                            loading="lazy"
                                          />
                                        )
                                      })}
                                    </div>
                                  ) : covers[0] ? (
                                    <img src={covers[0]} alt="" className="h-full w-full object-cover" loading="lazy" />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-600/35 to-emerald-500/20">
                                      <Sparkles className="h-8 w-8 text-zinc-200" />
                                    </div>
                                  )}

                                  <span className="absolute top-1.5 left-1.5 max-w-[70%] truncate rounded-full bg-black/70 px-2 py-0.5 text-[9px] font-semibold text-zinc-100 backdrop-blur">
                                    {pl.tag || t.collection}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      void refreshSingleMix(pl)
                                    }}
                                    aria-label={t.otherTracks}
                                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur active:scale-90"
                                  >
                                    <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
                                  </button>
                                </div>

                                <div className="mt-2 truncate text-[12.5px] font-bold text-white">{pl.title}</div>
                                <div className="mt-0.5 line-clamp-1 text-[10px] text-zinc-400">
                                  {pl.subtitle || t.collection}
                                </div>
                                <div className="mt-1 text-[10px] font-medium text-zinc-500">
                                  {pl.track_count} {t.tracksShort}
                                  {durLabel ? ` • ${durLabel}` : ''}
                                </div>
                              </motion.div>
                            )
                          })}
                        </div>
                      )}
                    </section>

                    {/* Recommended Tracks List */}
                    {waveTracks.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="h-4 w-4 text-violet-300" />
                          <h2 className="text-base font-bold">{t.suggestedForYou}</h2>
                        </div>
                        <div className="space-y-1.5">
                          {waveTracks.slice(0, 16).map((tr) => (
                            <TrackRow
                              key={tr.key}
                              track={tr}
                              list={waveTracks}
                              onAddToPlaylist={setPickerTrack}
                            />
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                ) : (
                  /* Charts */
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Flame className="h-4 w-4 text-orange-400" />
                        <h2 className="text-base font-bold">{t.topChart}</h2>
                      </div>
                      <div className="flex gap-1 rounded-full bg-white/[0.06] p-0.5 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => void loadCharts('ru')}
                          className={`rounded-full px-2.5 py-1 ${chartRegion === 'ru' ? 'bg-white text-black' : 'text-zinc-300'}`}
                        >
                          {t.regionRu}
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadCharts('global')}
                          className={`rounded-full px-2.5 py-1 ${chartRegion === 'global' ? 'bg-white text-black' : 'text-zinc-300'}`}
                        >
                          {t.regionGlobal}
                        </button>
                      </div>
                    </div>
                    {chartsLoading && charts.length === 0 ? (
                      <div className="flex justify-center py-8">
                        <Loader2 className="h-5 w-5 animate-spin text-violet-300" />
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {charts.slice(0, 20).map((tr, i) => (
                          <TrackRow
                            key={tr.key}
                            track={tr}
                            list={charts}
                            rank={i + 1}
                            onAddToPlaylist={setPickerTrack}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            ) : tab === 'search' ? (
              <div className="space-y-4 pt-1">
                <h1 className="text-xl font-bold">{t.searchTitle}</h1>
                <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5">
                  <Search className="h-4 w-4 shrink-0 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
                  />
                  {searching && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-violet-300" />}
                </div>
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                  {SOURCES.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setSearchSource(src.id)}
                      className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                        searchSource === src.id
                          ? 'border-white/30 bg-white text-black'
                          : 'border-white/10 bg-white/[0.04] text-zinc-300'
                      }`}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>
                {searchQuery.trim().length < 2 ? (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-zinc-400">{t.quickGenres}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_SEARCH_CHIPS.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => {
                              setSearchQuery(chip)
                              void runSearch(chip, searchSource)
                            }}
                            className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-zinc-200 active:scale-95"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                        <Sparkles className="h-4 w-4 text-violet-300" />
                        <span>{t.suggestedForYou}</span>
                      </div>
                      <div className="space-y-1.5">
                        {suggestedTracks.map((tr) => (
                          <TrackRow
                            key={tr.key}
                            track={tr}
                            list={suggestedTracks}
                            onAddToPlaylist={setPickerTrack}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {searchResults.map((tr) => (
                      <TrackRow
                        key={tr.key}
                        track={tr}
                        list={searchResults}
                        onAddToPlaylist={setPickerTrack}
                      />
                    ))}
                    {!searching && searchResults.length === 0 && (
                      <div className="py-10 text-center text-xs text-zinc-500">{t.nothingFound}</div>
                    )}
                  </div>
                )}
              </div>
            ) : tab === 'library' ? (
              <div className="space-y-4 pt-1">
                <h1 className="text-xl font-bold">{t.libraryTitle}</h1>
                <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2">
                  <Search className="h-4 w-4 shrink-0 text-zinc-400" />
                  <input
                    type="text"
                    value={librarySearch}
                    onChange={(e) => setLibrarySearch(e.target.value)}
                    placeholder={t.searchMyMusic}
                    className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
                  />
                  {librarySearch && (
                    <button
                      type="button"
                      onClick={() => setLibrarySearch('')}
                      className="shrink-0 rounded-full p-0.5 text-zinc-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl bg-white/[0.06] p-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setLibMode('pc')}
                    className={`shrink-0 rounded-xl px-3 py-2 ${libMode === 'pc' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'}`}
                  >
                    {t.pcLibraryTab} ({pcLibrary.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibMode('fav')}
                    className={`shrink-0 rounded-xl px-3 py-2 ${libMode === 'fav' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'}`}
                  >
                    {t.favorites} ({favorites.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibMode('playlists')}
                    className={`shrink-0 rounded-xl px-3 py-2 ${libMode === 'playlists' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'}`}
                  >
                    {t.playlistsTab} ({playlists.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibMode('offline')}
                    className={`shrink-0 rounded-xl px-3 py-2 ${libMode === 'offline' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'}`}
                  >
                    {t.offlineTab} ({offlineTracks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibMode('hist')}
                    className={`shrink-0 rounded-xl px-3 py-2 ${libMode === 'hist' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'}`}
                  >
                    {t.recent} ({history.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibMode('import')}
                    className={`shrink-0 rounded-xl px-3 py-2 ${libMode === 'import' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'}`}
                  >
                    {t.importTab} ({importedPlaylists.length})
                  </button>
                </div>

                {libMode === 'pc' ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-zinc-400">
                        {pcLibrary.length} {t.tracksShort}
                      </span>
                      <button
                        type="button"
                        disabled={syncingCloud}
                        onClick={() => void syncWithCloud('merge')}
                        className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1.5 text-[11px] font-semibold text-violet-100 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${syncingCloud ? 'animate-spin' : ''}`} />
                        <span>{syncingCloud ? t.syncing : t.syncNow}</span>
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {filteredPcLibrary.map((tr) => (
                        <TrackRow
                          key={tr.key}
                          track={tr}
                          list={filteredPcLibrary}
                          onAddToPlaylist={setPickerTrack}
                        />
                      ))}
                      {filteredPcLibrary.length === 0 && (
                        <div className="py-10 text-center text-xs leading-relaxed text-zinc-500">
                          {libNeedle ? t.nothingFound : t.emptyPcLibrary}
                        </div>
                      )}
                    </div>
                  </div>
                ) : libMode === 'offline' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-zinc-400">
                        {offlineTracks.length} {t.tracksShort} • {(offlineBytes / (1024 * 1024)).toFixed(1)} MB
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={importingLocal}
                          onClick={() => localFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-100 disabled:opacity-50"
                        >
                          {importingLocal ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <FolderPlus className="h-3 w-3" />
                          )}
                          <span>{importingLocal ? t.importingLocal : t.importLocalBtn}</span>
                        </button>
                        {offlineTracks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void clearAllOffline()}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/12 px-3 py-1 text-[11px] font-semibold text-rose-200"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{t.clearCache}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {filteredOfflineTracks.map((tr) => (
                        <TrackRow
                          key={tr.key}
                          track={tr}
                          list={filteredOfflineTracks}
                          onAddToPlaylist={setPickerTrack}
                        />
                      ))}
                      {filteredOfflineTracks.length === 0 && (
                        <div className="py-10 text-center text-xs leading-relaxed text-zinc-500">
                          {libNeedle ? t.nothingFound : t.emptyOffline}
                        </div>
                      )}
                    </div>
                  </div>
                ) : libMode === 'playlists' ? (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        placeholder={t.playlistNamePlaceholder}
                        className="min-w-0 flex-1 rounded-2xl border border-white/12 bg-white/[0.05] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none"
                      />
                      <button
                        type="button"
                        disabled={!newPlaylistName.trim()}
                        onClick={() => {
                          if (createPlaylist(newPlaylistName)) setNewPlaylistName('')
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-violet-400 to-emerald-400 px-4 py-2.5 text-xs font-bold text-black disabled:opacity-45"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{t.createBtn}</span>
                      </button>
                    </div>
                    <div className="space-y-2">
                      {filteredPlaylists.map((pl) => (
                        <div
                          key={pl.id}
                          onClick={() =>
                            setOpenMix({
                              id: pl.id,
                              title: pl.name,
                              subtitle: `${pl.tracks.length} ${t.tracksShort}`,
                              tag: t.playlistsTab,
                              covers: pl.tracks.map((x) => x.cover_url || '').filter(Boolean).slice(0, 4),
                              track_count: pl.tracks.length,
                              total_duration: pl.tracks.reduce((a, b) => a + (b.duration || 0), 0),
                              tracks: pl.tracks
                            })
                          }
                          className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-2.5"
                        >
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-zinc-900">
                            {pl.tracks[0]?.cover_url ? (
                              <img src={pl.tracks[0].cover_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-500/30 to-emerald-500/20">
                                <ListMusic className="h-5 w-5 text-violet-200" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold">{pl.name}</div>
                            <div className="text-xs text-zinc-400">
                              {pl.tracks.length} {t.tracksShort}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              deletePlaylist(pl.id)
                            }}
                            aria-label={t.delete}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      {playlists.length === 0 && (
                        <div className="py-10 text-center text-xs text-zinc-500">{t.emptyPlaylists}</div>
                      )}
                    </div>
                  </div>
                ) : libMode === 'import' ? (
                  <div className="space-y-4">
                    <div className="space-y-2.5 rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.06] p-3.5">
                      <p className="text-xs leading-relaxed text-zinc-300">{t.importLocalHint}</p>
                      <button
                        type="button"
                        disabled={importingLocal}
                        onClick={() => localFileInputRef.current?.click()}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/20 py-2.5 text-xs font-bold text-emerald-100 disabled:opacity-50"
                      >
                        {importingLocal ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FolderPlus className="h-4 w-4" />
                        )}
                        <span>{importingLocal ? t.importingLocal : t.importLocalBtn}</span>
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-400">{t.importHint}</p>
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.05] px-3.5 py-2.5">
                        <Link2 className="h-4 w-4 shrink-0 text-violet-300" />
                        <input
                          type="url"
                          value={importInput}
                          onChange={(e) => setImportInput(e.target.value)}
                          placeholder={t.importPlaceholder}
                          className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={importingUrl || !importInput.trim()}
                        onClick={() => void handleImportSubmit()}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-400 to-emerald-400 py-2.5 text-xs font-bold text-black disabled:opacity-50"
                      >
                        {importingUrl && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>{importingUrl ? t.importing : t.importBtn}</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {filteredImports.map((pl) => (
                        <div
                          key={pl.id}
                          onClick={() =>
                            setOpenMix({
                              id: pl.id,
                              title: pl.name,
                              subtitle: `${pl.source.toUpperCase()} • ${pl.tracks.length} ${t.tracksShort}`,
                              tag: t.importTab,
                              covers: pl.tracks.map((x) => x.cover_url || '').filter(Boolean).slice(0, 4),
                              track_count: pl.tracks.length,
                              total_duration: pl.tracks.reduce((a, b) => a + (b.duration || 0), 0),
                              tracks: pl.tracks
                            })
                          }
                          className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-2.5"
                        >
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-zinc-900">
                            {pl.tracks[0]?.cover_url ? (
                              <img src={pl.tracks[0].cover_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-violet-500/25">
                                <Link2 className="h-5 w-5 text-violet-200" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold">{pl.name}</div>
                            <div className="text-xs text-zinc-400">
                              {pl.source.toUpperCase()} • {pl.tracks.length} {t.tracksShort}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              deleteImportedPlaylist(pl.id)
                            }}
                            aria-label={t.delete}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      {importedPlaylists.length === 0 && (
                        <div className="py-10 text-center text-xs text-zinc-500">{t.emptyImports}</div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {(libMode === 'fav' ? filteredFavorites : filteredHistory).map((tr) => (
                      <TrackRow
                        key={tr.key}
                        track={tr}
                        list={libMode === 'fav' ? filteredFavorites : filteredHistory}
                        onAddToPlaylist={setPickerTrack}
                      />
                    ))}
                    {(libMode === 'fav' ? filteredFavorites : filteredHistory).length === 0 && (
                      <div className="py-12 text-center text-xs text-zinc-500">
                        {libNeedle ? t.nothingFound : libMode === 'fav' ? t.emptyFavorites : t.emptyHistory}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 pt-1">
                <h1 className="text-xl font-bold">{t.roomsTitle}</h1>
                <p className="text-xs text-zinc-400">{t.roomsSubtitle}</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value)}
                    placeholder={t.roomPlaceholder}
                    className="flex-1 rounded-2xl border border-white/12 bg-white/[0.05] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={openRoomFromInput}
                    className="rounded-2xl bg-gradient-to-r from-violet-500 to-emerald-400 px-4 py-2.5 text-xs font-bold text-black"
                  >
                    {t.enterBtn}
                  </button>
                </div>

                {roomEmbedUrl && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-zinc-300">
                      <span className="truncate font-mono">{roomEmbedUrl}</span>
                      <a
                        href={roomEmbedUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-violet-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{t.openBtn}</span>
                      </a>
                    </div>
                    <iframe
                      src={roomEmbedUrl}
                      title="Soundlex Room"
                      allow="autoplay; encrypted-media"
                      className="h-[460px] w-full rounded-2xl border border-white/10 bg-[#08090f]"
                    />
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        </div>
      </main>
      </div>

      {/* Floating Mini-Player (mobile pill) & Studio Dock (desktop) */}
      <MiniPlayer />

      {/* Bottom 4-Tab Navigation (mobile only) */}
      <nav className="safe-bottom fixed right-0 bottom-0 left-0 z-20 grid grid-cols-4 border-t border-white/[0.08] bg-[#0a0b12]/94 pt-2 backdrop-blur-xl lg:hidden">
        {(
          [
            ['home', t.tabHome, Home],
            ['search', t.tabSearch, Search],
            ['library', t.tabLibrary, Library],
            ['room', t.tabRoom, Radio]
          ] as Array<[MobileTab, string, typeof Home]>
        ).map(([id, label, Icon]) => {
          const active = tab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setOpenMix(null)
                setTab(id)
              }}
              className={`flex flex-col items-center gap-1 pb-1 text-[10px] font-semibold transition-colors ${
                active ? 'text-white' : 'text-zinc-500'
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? 'text-violet-300' : ''}`} />
              <span>{label}</span>
            </button>
          )
        })}
      </nav>

      <input
        ref={localFileInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac"
        multiple
        onChange={(e) => void handleLocalFilesChange(e)}
        className="hidden"
      />
      <NowPlayingSheet />
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* Add-to-Playlist Picker Sheet */}
      <AnimatePresence>
        {pickerTrack && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPickerTrack(null)}
              className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="safe-bottom fixed right-0 bottom-0 left-0 z-[90] max-h-[70vh] overflow-y-auto rounded-t-3xl border-t border-white/15 bg-[#0e1019] px-5 pt-3 pb-7 shadow-2xl"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">{t.addToPlaylist}</div>
                  <div className="truncate text-xs text-zinc-400">
                    {pickerTrack.artist} — {pickerTrack.title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerTrack(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-3 flex gap-2">
                <input
                  type="text"
                  value={pickerNewName}
                  onChange={(e) => setPickerNewName(e.target.value)}
                  placeholder={t.playlistNamePlaceholder}
                  className="min-w-0 flex-1 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none"
                />
                <button
                  type="button"
                  disabled={!pickerNewName.trim()}
                  onClick={() => {
                    const created = createPlaylist(pickerNewName)
                    if (created && pickerTrack) {
                      addTrackToPlaylist(created.id, pickerTrack)
                      setPickerNewName('')
                      setPickerTrack(null)
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-black disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.createBtn}</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {playlists.map((pl) => {
                  const exists = pl.tracks.some((tr) => tr.key === pickerTrack.key)
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        addTrackToPlaylist(pl.id, pickerTrack)
                        setPickerTrack(null)
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5 text-left"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{pl.name}</div>
                        <div className="text-[10px] text-zinc-400">
                          {pl.tracks.length} {t.tracksShort}
                        </div>
                      </div>
                      {exists ? (
                        <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <Plus className="h-4 w-4 shrink-0 text-zinc-400" />
                      )}
                    </button>
                  )
                })}
                {playlists.length === 0 && (
                  <div className="py-6 text-center text-xs text-zinc-500">{t.emptyPlaylists}</div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}

export default App
