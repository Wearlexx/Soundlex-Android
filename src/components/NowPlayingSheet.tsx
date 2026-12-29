import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  ChevronDown,
  Disc3,
  Download,
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  Mic2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  X
} from 'lucide-react'
import { formatTime } from '../services/api'
import { useMobileStore } from '../store/useMobileStore'
import { I18N } from '../i18n'

const EQ_LABELS = ['60', '230', '910', '3.6k', '14k']

export function NowPlayingSheet(): React.JSX.Element | null {
  const open = useMobileStore((s) => s.nowPlayingOpen)
  const hasTrack = useMobileStore((s) => Boolean(s.currentTrack))
  if (!open || !hasTrack) return null
  return <NowPlayingContent />
}

function NowPlayingContent(): React.JSX.Element {
  const lang = useMobileStore((s) => s.lang)
  const t = I18N[lang]
  const open = useMobileStore((s) => s.nowPlayingOpen)
  const setOpen = useMobileStore((s) => s.setNowPlayingOpen)
  const currentTrack = useMobileStore((s) => s.currentTrack)
  const queue = useMobileStore((s) => s.queue)
  const isPlaying = useMobileStore((s) => s.isPlaying)
  const isLoadingStream = useMobileStore((s) => s.isLoadingStream)
  const isPreview = useMobileStore((s) => s.isPreview)
  const currentTime = useMobileStore((s) => s.currentTime)
  const duration = useMobileStore((s) => s.duration)
  const shuffle = useMobileStore((s) => s.shuffle)
  const repeat = useMobileStore((s) => s.repeat)
  const effect = useMobileStore((s) => s.effect)
  const eqBands = useMobileStore((s) => s.eqBands)
  const favorites = useMobileStore((s) => s.favorites)
  const offlineKeys = useMobileStore((s) => s.offlineKeys)
  const downloadingKeys = useMobileStore((s) => s.downloadingKeys)
  const downloadTrackOffline = useMobileStore((s) => s.downloadTrackOffline)
  const removeOfflineTrack = useMobileStore((s) => s.removeOfflineTrack)
  const lyrics = useMobileStore((s) => s.lyrics)
  const lyricsLoading = useMobileStore((s) => s.lyricsLoading)
  const lyricOffset = useMobileStore((s) => s.lyricOffset)
  const playlists = useMobileStore((s) => s.playlists)

  const togglePlay = useMobileStore((s) => s.togglePlay)
  const seek = useMobileStore((s) => s.seek)
  const nextTrack = useMobileStore((s) => s.nextTrack)
  const prevTrack = useMobileStore((s) => s.prevTrack)
  const toggleShuffle = useMobileStore((s) => s.toggleShuffle)
  const cycleRepeat = useMobileStore((s) => s.cycleRepeat)
  const setEffectPreset = useMobileStore((s) => s.setEffectPreset)
  const setEffectParams = useMobileStore((s) => s.setEffectParams)
  const setEqBand = useMobileStore((s) => s.setEqBand)
  const resetEq = useMobileStore((s) => s.resetEq)
  const karaokeMode = useMobileStore((s) => s.karaokeMode)
  const toggleKaraokeMinus = useMobileStore((s) => s.toggleKaraokeMinus)
  const nextKaraokeVariant = useMobileStore((s) => s.nextKaraokeVariant)
  const toggleFavorite = useMobileStore((s) => s.toggleFavorite)
  const playTrack = useMobileStore((s) => s.playTrack)
  const adjustLyricOffset = useMobileStore((s) => s.adjustLyricOffset)
  const resetLyricOffset = useMobileStore((s) => s.resetLyricOffset)
  const tryNextLyricsVariant = useMobileStore((s) => s.tryNextLyricsVariant)
  const addTrackToPlaylist = useMobileStore((s) => s.addTrackToPlaylist)
  const createPlaylist = useMobileStore((s) => s.createPlaylist)

  const [drawer, setDrawer] = useState<'fx' | 'lyrics' | 'queue' | 'playlist' | null>(null)
  const [newPlName, setNewPlName] = useState('')
  const [dragTime, setDragTime] = useState<number | null>(null)
  const activeLineRef = useRef<HTMLDivElement | null>(null)

  const anchorTimeRef = useRef(currentTime)
  const anchorWallRef = useRef(performance.now())
  const [liveTime, setLiveTime] = useState(currentTime + lyricOffset)

  useEffect(() => {
    anchorTimeRef.current = currentTime
    anchorWallRef.current = performance.now()
    setLiveTime(currentTime + lyricOffset)
  }, [currentTime, lyricOffset])

  useEffect(() => {
    if (!isPlaying || drawer !== 'lyrics') return
    let rafId = 0
    const tick = (): void => {
      const elapsedSec = (performance.now() - anchorWallRef.current) / 1000
      setLiveTime(Math.max(0, anchorTimeRef.current + elapsedSec * (effect.speed || 1) + lyricOffset))
      rafId = window.requestAnimationFrame(tick)
    }
    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [isPlaying, drawer, effect.speed, lyricOffset])

  const activeLyricIdx =
    lyrics?.synced && lyrics.lines.length > 0
      ? lyrics.lines.reduce((acc, line, i) => (line.time <= liveTime ? i : acc), -1)
      : -1

  let activeSweepPct = 0
  if (lyrics?.synced && activeLyricIdx >= 0 && lyrics.lines[activeLyricIdx]) {
    const start = lyrics.lines[activeLyricIdx].time
    const nextTime =
      activeLyricIdx + 1 < lyrics.lines.length
        ? lyrics.lines[activeLyricIdx + 1].time
        : duration > start
          ? duration
          : start + 5
    const vocalSpan = Math.min(Math.max(0.6, nextTime - start), 7.5)
    activeSweepPct = Math.round(Math.max(0, Math.min(1, (liveTime - start) / vocalSpan)) * 1000) / 10
  }

  const plainLines =
    lyrics?.found && !lyrics.synced && lyrics.plain_lyrics
      ? lyrics.plain_lyrics.split(/\r?\n/).map((l) => l.trim())
      : []

  useEffect(() => {
    if (drawer === 'lyrics' && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [activeLyricIdx, drawer])

  useEffect(() => {
    if (!open) setDrawer(null)
  }, [open])

  const isFav = currentTrack ? favorites.some((f) => f.key === currentTrack.key) : false
  const safeDur = duration > 0 ? duration : 1
  const displayTime = dragTime !== null ? dragTime : currentTime
  const pct = Math.min(100, (displayTime / safeDur) * 100)
  const speedPct = Math.max(0, Math.min(100, ((effect.speed - 0.7) / (1.4 - 0.7)) * 100))
  const reverbPct = Math.max(0, Math.min(100, (effect.reverb / 80) * 100))

  return (
    <AnimatePresence>
      {open && currentTrack && (
        <motion.div
          initial={{ y: '100%', opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.9 }}
          transition={{ type: 'spring', stiffness: 320, damping: 34, mass: 0.9 }}
          className="fixed inset-0 z-50 flex flex-col bg-[#08090f] safe-top safe-bottom"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 95% 52% at 50% 10%, rgba(124,92,255,0.34), transparent 65%), radial-gradient(ellipse 75% 42% at 85% 90%, rgba(34,197,94,0.16), transparent 65%)'
            }}
          />

          {/* Top Header */}
          <div className="relative z-10 flex shrink-0 items-center justify-between px-4 py-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.07] text-zinc-200"
              aria-label="Close"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
            <div className="text-center">
              <div className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">
                {t.nowPlaying}
              </div>
              {isPreview && (
                <div className="text-[10px] font-semibold text-amber-300">{t.preview30s}</div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (offlineKeys[currentTrack.key]) void removeOfflineTrack(currentTrack.key)
                  else void downloadTrackOffline(currentTrack)
                }}
                className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.07] ${
                  offlineKeys[currentTrack.key] ? 'text-emerald-400' : 'text-zinc-300'
                }`}
                aria-label={t.offlineTab}
              >
                {downloadingKeys[currentTrack.key] ? (
                  <Loader2 className="h-4 w-4 animate-spin text-violet-300" />
                ) : offlineKeys[currentTrack.key] ? (
                  <Check className="h-5 w-5" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setDrawer('playlist')}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.07] text-zinc-300"
                aria-label={t.addToPlaylist}
              >
                <ListPlus className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => toggleFavorite(currentTrack)}
                className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.07] ${
                  isFav ? 'text-rose-400' : 'text-zinc-300'
                }`}
                aria-label={t.favorites}
              >
                <Heart className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>

          {/* Main Full-Cover Stage */}
          <div className="relative z-10 flex flex-1 flex-col justify-between px-6 pt-2 pb-4">
            {/* FULL UNCROPPED SQUARE ARTWORK */}
            <div className="flex flex-1 items-center justify-center py-2">
              <div className="aspect-square w-full max-w-[330px] shrink-0 overflow-hidden rounded-3xl border border-white/15 bg-zinc-900 shadow-[0_26px_70px_rgba(0,0,0,0.72)]">
                {currentTrack.cover_url ? (
                  <img
                    src={currentTrack.cover_url}
                    alt={currentTrack.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-600/35 to-emerald-500/20">
                    <Disc3 className="h-20 w-20 text-zinc-300" />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-5">
              {/* Title & Artist */}
              <div className="text-center">
                <h2 className="truncate text-xl font-bold text-white">{currentTrack.title}</h2>
                <p className="mt-1 truncate text-sm text-zinc-400">{currentTrack.artist}</p>
              </div>

              {/* Seek Bar */}
              <div className="space-y-1.5">
                <div className="relative flex h-5 items-center">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-400 to-emerald-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={safeDur}
                    step={0.1}
                    value={Math.min(displayTime, safeDur)}
                    onChange={(e) => setDragTime(Number(e.target.value))}
                    onPointerUp={() => {
                      if (dragTime !== null) {
                        seek(dragTime)
                        setDragTime(null)
                      }
                    }}
                    onTouchEnd={() => {
                      if (dragTime !== null) {
                        seek(dragTime)
                        setDragTime(null)
                      }
                    }}
                    onMouseUp={() => {
                      if (dragTime !== null) {
                        seek(dragTime)
                        setDragTime(null)
                      }
                    }}
                    className="sx-slider absolute inset-0 w-full opacity-0"
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-zinc-400">
                  <span>{formatTime(displayTime / (effect.speed || 1))}</span>
                  <span>{formatTime(duration / (effect.speed || 1))}</span>
                </div>
              </div>

              {/* Transport Controls */}
              <div className="flex items-center justify-between px-2">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className={`rounded-xl p-2 ${shuffle ? 'text-emerald-400' : 'text-zinc-400'}`}
                >
                  <Shuffle className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void prevTrack()}
                  className="rounded-xl p-2 text-white"
                >
                  <SkipBack className="h-7 w-7 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-[0_8px_30px_rgba(124,92,255,0.45)] active:scale-95"
                >
                  {isLoadingStream ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-7 w-7 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-7 w-7 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void nextTrack(false)}
                  className="rounded-xl p-2 text-white"
                >
                  <SkipForward className="h-7 w-7 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  className={`rounded-xl p-2 ${repeat !== 'off' ? 'text-emerald-400' : 'text-zinc-400'}`}
                >
                  {repeat === 'one' ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
                </button>
              </div>

              {/* Quick Mode Buttons stay right on the main screen */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['normal', 'Normal'],
                    ['slowed', 'Slowed'],
                    ['nightcore', 'Nightcore']
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setEffectPreset(id)}
                    className={`rounded-2xl border py-2.5 text-xs font-semibold transition-all active:scale-95 ${
                      effect.preset === id
                        ? id === 'slowed'
                          ? 'border-violet-400/60 bg-violet-500/25 text-violet-100 shadow-[0_0_16px_rgba(139,92,246,0.3)]'
                          : id === 'nightcore'
                            ? 'border-pink-400/60 bg-pink-500/25 text-pink-100 shadow-[0_0_16px_rgba(236,72,153,0.3)]'
                            : 'border-white/30 bg-white/[0.15] text-white'
                        : 'border-white/10 bg-white/[0.04] text-zinc-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Drawer Triggers */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDrawer('fx')}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] py-2.5 text-xs font-semibold text-zinc-200 active:scale-95"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-violet-300" />
                  <span>{t.soundEq}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawer('lyrics')}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] py-2.5 text-xs font-semibold text-zinc-200 active:scale-95"
                >
                  <Mic2 className="h-3.5 w-3.5 text-emerald-300" />
                  <span>{t.lyrics}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawer('queue')}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] py-2.5 text-xs font-semibold text-zinc-200 active:scale-95"
                >
                  <ListMusic className="h-3.5 w-3.5 text-sky-300" />
                  <span>{t.queue}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Slide-Up Bottom Drawer for Sound & EQ / Lyrics / Queue */}
          <AnimatePresence>
            {drawer && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setDrawer(null)}
                  className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 36 }}
                  className="safe-bottom fixed right-0 bottom-0 left-0 z-[70] max-h-[72vh] rounded-t-3xl border-t border-white/15 bg-[#0e1019] px-5 pt-3 pb-6 shadow-2xl"
                >
                  <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />

                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-1 rounded-2xl bg-black/40 p-1 text-xs font-semibold">
                      {(
                        [
                          ['fx', t.soundEq],
                          ['lyrics', t.lyrics],
                          ['queue', t.queue]
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setDrawer(id)}
                          className={`rounded-xl px-3 py-1.5 ${
                            drawer === id ? 'bg-white/[0.15] text-white' : 'text-zinc-400'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawer(null)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-zinc-300"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {drawer === 'fx' && (
                    <div className="no-scrollbar max-h-[55vh] space-y-5 overflow-y-auto pb-2">
                      {/* Speed / Pitch */}
                      <div>
                        <div className="mb-2 flex justify-between text-xs text-zinc-300">
                          <span>{t.speedPitch}</span>
                          <span className="font-mono text-white">{effect.speed.toFixed(2)}x</span>
                        </div>
                        <div className="relative flex h-5 items-center">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-violet-500 via-sky-400 to-pink-500"
                              style={{ width: `${speedPct}%` }}
                            />
                          </div>
                          <input
                            type="range"
                            min={0.7}
                            max={1.4}
                            step={0.01}
                            value={effect.speed}
                            onChange={(e) => setEffectParams(Number(e.target.value), effect.reverb)}
                            className="sx-slider absolute inset-0 w-full opacity-0"
                          />
                        </div>
                        <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-500">
                          <span>0.70x</span>
                          <span>1.00x</span>
                          <span>1.40x</span>
                        </div>
                      </div>

                      {/* Reverb */}
                      <div>
                        <div className="mb-2 flex justify-between text-xs text-zinc-300">
                          <span>{t.reverb}</span>
                          <span className="font-mono text-white">{effect.reverb}%</span>
                        </div>
                        <div className="relative flex h-5 items-center">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400"
                              style={{ width: `${reverbPct}%` }}
                            />
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={80}
                            step={1}
                            value={effect.reverb}
                            onChange={(e) => setEffectParams(effect.speed, Number(e.target.value))}
                            className="sx-slider absolute inset-0 w-full opacity-0"
                          />
                        </div>
                      </div>

                      {/* 5-Band EQ (tall, un-squished vertical tracks) */}
                      <div className="border-t border-white/10 pt-4">
                        <div className="mb-3 flex items-center justify-between text-xs text-zinc-300">
                          <span className="font-semibold">{t.eq5Band}</span>
                          <button
                            type="button"
                            onClick={resetEq}
                            className="inline-flex items-center gap-1 rounded-lg bg-white/[0.08] px-2.5 py-1 text-[11px] text-zinc-200"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{t.reset}</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-5 gap-2">
                          {eqBands.map((db, idx) => {
                            const ratio = Math.max(0, Math.min(1, (db + 10) / 20))
                            const fillBottom = Math.min(50, ratio * 100)
                            const fillHeight = Math.abs(ratio * 100 - 50)
                            return (
                              <div key={EQ_LABELS[idx]} className="flex flex-col items-center gap-2">
                                <span className="font-mono text-[11px] text-zinc-300">
                                  {db > 0 ? `+${db}` : db}
                                </span>
                                <div className="relative flex h-28 w-8 items-center justify-center">
                                  <div className="relative h-full w-2 overflow-hidden rounded-full bg-white/15">
                                    <div className="absolute top-1/2 left-0 h-px w-full -translate-y-1/2 bg-white/35" />
                                    <div
                                      className="absolute left-0 w-full rounded-full bg-gradient-to-t from-violet-500 to-sky-400"
                                      style={{ bottom: `${fillBottom}%`, height: `${fillHeight}%` }}
                                    />
                                  </div>
                                  <input
                                    type="range"
                                    min={-10}
                                    max={10}
                                    step={0.5}
                                    value={db}
                                    onChange={(e) => setEqBand(idx, Number(e.target.value))}
                                    className="absolute inset-0 h-full w-full opacity-0 [writing-mode:vertical-lr] [direction:rtl]"
                                  />
                                </div>
                                <span className="text-[11px] text-zinc-400">{EQ_LABELS[idx]}</span>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {drawer === 'lyrics' && (
                    <div className="flex max-h-[55vh] flex-col">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-2.5 py-2">
                        {lyrics?.synced ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => adjustLyricOffset(-0.5)}
                              className="rounded-lg bg-white/10 px-2 py-1 font-mono text-[11px] font-semibold text-zinc-200 active:scale-95"
                            >
                              −0.5s
                            </button>
                            <button
                              type="button"
                              onClick={resetLyricOffset}
                              className="min-w-[46px] rounded-lg bg-white/[0.06] px-2 py-1 font-mono text-[11px] text-zinc-300"
                            >
                              {lyricOffset >= 0 ? `+${lyricOffset.toFixed(1)}` : lyricOffset.toFixed(1)}s
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustLyricOffset(0.5)}
                              className="rounded-lg bg-white/10 px-2 py-1 font-mono text-[11px] font-semibold text-zinc-200 active:scale-95"
                            >
                              +0.5s
                            </button>
                          </div>
                        ) : (
                          <span className="truncate text-[11px] text-zinc-400">
                            {lyrics?.matched_artist && lyrics?.matched_title
                              ? `${lyrics.matched_artist} — ${lyrics.matched_title}`
                              : t.lyrics}
                          </span>
                        )}
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={karaokeMode === 'loading'}
                            onClick={() => void toggleKaraokeMinus()}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                              karaokeMode === 'instrumental'
                                ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100'
                                : karaokeMode === 'dsp'
                                  ? 'border-fuchsia-400/50 bg-fuchsia-500/25 text-fuchsia-100'
                                  : 'border-white/10 bg-white/[0.06] text-zinc-200'
                            }`}
                          >
                            <span>
                              {karaokeMode === 'loading'
                                ? '⏳ Поиск...'
                                : karaokeMode === 'instrumental'
                                  ? '🎤 Минус (Инстр.)'
                                  : karaokeMode === 'dsp'
                                    ? '🎤 Минус (DSP)'
                                    : '🎤 Минус'}
                            </span>
                          </button>
                          {karaokeMode === 'instrumental' && (
                            <button
                              type="button"
                              onClick={() => void nextKaraokeVariant()}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-100"
                              title="Попробовать другой минус"
                            >
                              <span>🔄</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={lyricsLoading}
                            onClick={() => void tryNextLyricsVariant()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-100 disabled:opacity-50"
                          >
                            <RefreshCw className={`h-3 w-3 ${lyricsLoading ? 'animate-spin' : ''}`} />
                            <span>{t.otherLyrics}</span>
                          </button>
                        </div>
                      </div>

                      {lyrics?.synced && (lyrics.matched_artist || lyrics.matched_title) && (
                        <div className="mb-2 truncate text-center text-[10px] text-zinc-500">
                          {lyrics.matched_artist ? `${lyrics.matched_artist} — ` : ''}
                          {lyrics.matched_title || ''}
                        </div>
                      )}

                      <div className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto py-1 text-center">
                        {lyricsLoading ? (
                          <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-400">
                            <Loader2 className="h-4 w-4 animate-spin text-violet-300" />
                            <span>{t.searchingLyrics}</span>
                          </div>
                        ) : lyrics?.found && lyrics.synced && lyrics.lines.length > 0 ? (
                          lyrics.lines.map((line, i) => {
                            const isActive = i === activeLyricIdx
                            const isPast = i < activeLyricIdx
                            return (
                              <div
                                key={`${line.time}-${i}`}
                                ref={isActive ? activeLineRef : undefined}
                                onClick={() => seek(Math.max(0, line.time - lyricOffset))}
                                className={`cursor-pointer leading-snug transition-all duration-200 ${
                                  isActive
                                    ? 'scale-[1.06] text-base font-extrabold'
                                    : isPast
                                      ? 'text-sm text-zinc-400/55'
                                      : 'text-sm text-zinc-400/80'
                                }`}
                                style={
                                  isActive
                                    ? {
                                        backgroundImage: `linear-gradient(90deg, #ffffff ${activeSweepPct}%, rgba(196,181,253,0.45) ${Math.min(100, activeSweepPct + 8)}%)`,
                                        WebkitBackgroundClip: 'text',
                                        WebkitTextFillColor: 'transparent',
                                        backgroundClip: 'text',
                                        filter: 'drop-shadow(0 0 12px rgba(167,139,250,0.45))'
                                      }
                                    : undefined
                                }
                              >
                                {line.text || '•'}
                              </div>
                            )
                          })
                        ) : plainLines.length > 0 ? (
                          plainLines.map((line, i) => (
                            <div key={i} className="text-sm leading-snug text-zinc-300">
                              {line || '\u00A0'}
                            </div>
                          ))
                        ) : (
                          <div className="py-10 text-xs text-zinc-500">
                            {lyrics?.message || t.lyricsNotFound}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {drawer === 'playlist' && (
                    <div className="no-scrollbar max-h-[55vh] space-y-3 overflow-y-auto pb-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newPlName}
                          onChange={(e) => setNewPlName(e.target.value)}
                          placeholder={t.playlistNamePlaceholder}
                          className="min-w-0 flex-1 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none"
                        />
                        <button
                          type="button"
                          disabled={!newPlName.trim()}
                          onClick={() => {
                            const created = createPlaylist(newPlName)
                            if (created) {
                              addTrackToPlaylist(created.id, currentTrack)
                              setNewPlName('')
                              setDrawer(null)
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
                          const exists = pl.tracks.some((tr) => tr.key === currentTrack.key)
                          return (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={() => {
                                addTrackToPlaylist(pl.id, currentTrack)
                                setDrawer(null)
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
                    </div>
                  )}

                  {drawer === 'queue' && (
                    <div className="no-scrollbar max-h-[55vh] space-y-1.5 overflow-y-auto">
                      {queue.map((item) => {
                        const active = item.key === currentTrack.key
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => void playTrack(item, queue)}
                            className={`flex w-full items-center gap-2.5 rounded-xl p-2 text-left ${
                              active ? 'bg-violet-500/20 text-white' : 'bg-white/[0.03] text-zinc-300'
                            }`}
                          >
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                              {item.cover_url ? (
                                <img src={item.cover_url} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center">♪</div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-semibold">{item.title}</div>
                              <div className="truncate text-[10.5px] text-zinc-400">{item.artist}</div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
