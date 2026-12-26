import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  Loader2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal
} from 'lucide-react'
import { formatTime } from '../services/api'
import { useMobileStore } from '../store/useMobileStore'

const EQ_LABELS = ['60', '230', '910', '3.6k', '14k']

export function NowPlayingSheet(): React.JSX.Element | null {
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
  const lyrics = useMobileStore((s) => s.lyrics)
  const lyricsLoading = useMobileStore((s) => s.lyricsLoading)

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
  const toggleFavorite = useMobileStore((s) => s.toggleFavorite)
  const playTrack = useMobileStore((s) => s.playTrack)

  const [panel, setPanel] = useState<'fx' | 'lyrics' | 'queue'>('fx')
  const activeLineRef = useRef<HTMLDivElement | null>(null)

  const activeLyricIdx =
    lyrics?.synced && lyrics.lines.length > 0
      ? lyrics.lines.reduce((acc, line, i) => (line.time <= currentTime ? i : acc), 0)
      : -1

  useEffect(() => {
    if (panel === 'lyrics' && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [activeLyricIdx, panel])

  const isFav = currentTrack ? favorites.some((f) => f.key === currentTrack.key) : false
  const safeDur = duration > 0 ? duration : 1
  const pct = Math.min(100, (currentTime / safeDur) * 100)

  return (
    <AnimatePresence>
      {open && currentTrack && (
        <motion.div
          initial={{ y: '100%', opacity: 0.85 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.85 }}
          transition={{ type: 'spring', stiffness: 320, damping: 34, mass: 0.9 }}
          className="fixed inset-0 z-50 flex flex-col bg-[#08090f] safe-top safe-bottom"
        >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 48% at 50% 8%, rgba(124,92,255,0.32), transparent 65%), radial-gradient(ellipse 70% 40% at 85% 90%, rgba(34,197,94,0.16), transparent 65%)'
        }}
      />

      {/* Top Header */}
      <div className="relative z-10 flex items-center justify-between px-4 py-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-zinc-200"
          aria-label="Свернуть"
        >
          <ChevronDown className="h-5 w-5" />
        </button>
        <div className="text-center">
          <div className="text-[10px] font-semibold tracking-widest text-zinc-400 uppercase">
            Сейчас играет
          </div>
          {isPreview && (
            <div className="text-[10px] font-semibold text-amber-300">Превью 30 сек</div>
          )}
        </div>
        <button
          type="button"
          onClick={() => toggleFavorite(currentTrack)}
          className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] ${
            isFav ? 'text-rose-400' : 'text-zinc-300'
          }`}
          aria-label="В избранное"
        >
          <Heart className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="no-scrollbar relative z-10 flex flex-1 flex-col gap-5 overflow-y-auto px-5 pt-2 pb-6">
        {/* Artwork */}
        <div className="mx-auto aspect-square w-full max-w-[270px] overflow-hidden rounded-3xl border border-white/15 bg-zinc-900 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
          {currentTrack.cover_url ? (
            <img src={currentTrack.cover_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-600/35 to-emerald-500/20">
              <Disc3 className="h-16 w-16 text-zinc-300" />
            </div>
          )}
        </div>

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
              value={Math.min(currentTime, safeDur)}
              onChange={(e) => seek(Number(e.target.value))}
              className="sx-slider absolute inset-0 w-full opacity-0"
            />
          </div>
          <div className="flex justify-between font-mono text-[11px] text-zinc-400">
            <span>{formatTime(currentTime / (effect.speed || 1))}</span>
            <span>{formatTime(duration / (effect.speed || 1))}</span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex items-center justify-between px-3">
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

        {/* Segmented Sub-Panels: FX & EQ | Lyrics | Queue */}
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-xl">
          <div className="mb-3 grid grid-cols-3 gap-1 rounded-2xl bg-black/35 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPanel('fx')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 ${
                panel === 'fx' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>FX & EQ</span>
            </button>
            <button
              type="button"
              onClick={() => setPanel('lyrics')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 ${
                panel === 'lyrics' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'
              }`}
            >
              <Mic2 className="h-3.5 w-3.5" />
              <span>Текст</span>
            </button>
            <button
              type="button"
              onClick={() => setPanel('queue')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 ${
                panel === 'queue' ? 'bg-white/[0.14] text-white' : 'text-zinc-400'
              }`}
            >
              <ListMusic className="h-3.5 w-3.5" />
              <span>Очередь</span>
            </button>
          </div>

          {panel === 'fx' && (
            <div className="space-y-4">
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
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      effect.preset === id
                        ? id === 'slowed'
                          ? 'border-violet-400/60 bg-violet-500/25 text-violet-100'
                          : id === 'nightcore'
                            ? 'border-pink-400/60 bg-pink-500/25 text-pink-100'
                            : 'border-white/30 bg-white/[0.14] text-white'
                        : 'border-white/10 bg-white/[0.03] text-zinc-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-zinc-300">
                    <span>Скорость / Тон</span>
                    <span className="font-mono text-white">{effect.speed.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.01}
                    value={effect.speed}
                    onChange={(e) => setEffectParams(Number(e.target.value), effect.reverb)}
                    className="sx-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-zinc-300">
                    <span>Реверберация</span>
                    <span className="font-mono text-white">{effect.reverb}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={1}
                    value={effect.reverb}
                    onChange={(e) => setEffectParams(effect.speed, Number(e.target.value))}
                    className="sx-slider w-full"
                  />
                </div>
              </div>

              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between text-xs text-zinc-300">
                  <span className="font-semibold">5-полосный эквалайзер</span>
                  <button
                    type="button"
                    onClick={resetEq}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/[0.07] px-2 py-1 text-[10px] text-zinc-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Сброс</span>
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {eqBands.map((db, idx) => (
                    <div key={EQ_LABELS[idx]} className="flex flex-col items-center gap-1">
                      <span className="font-mono text-[10px] text-zinc-400">
                        {db > 0 ? `+${db}` : db}
                      </span>
                      <input
                        type="range"
                        min={-10}
                        max={10}
                        step={0.5}
                        value={db}
                        onChange={(e) => setEqBand(idx, Number(e.target.value))}
                        className="sx-slider h-20 w-6 [writing-mode:vertical-lr] [direction:rtl]"
                      />
                      <span className="text-[10px] text-zinc-500">{EQ_LABELS[idx]}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {panel === 'lyrics' && (
            <div className="no-scrollbar max-h-60 space-y-2 overflow-y-auto py-1 text-center">
              {lyricsLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin text-violet-300" />
                  <span>Ищем текст песни…</span>
                </div>
              ) : lyrics?.found && lyrics.lines.length > 0 ? (
                lyrics.lines.map((line, i) => (
                  <div
                    key={`${line.time}-${i}`}
                    ref={i === activeLyricIdx ? activeLineRef : undefined}
                    onClick={() => lyrics.synced && seek(line.time)}
                    className={`cursor-pointer text-sm leading-snug transition-all ${
                      i === activeLyricIdx
                        ? 'scale-[1.03] font-bold text-white'
                        : 'text-zinc-400/80'
                    }`}
                  >
                    {line.text || '•'}
                  </div>
                ))
              ) : (
                <div className="py-8 text-xs text-zinc-500">
                  {lyrics?.message || 'Текст песни не найден'}
                </div>
              )}
            </div>
          )}

          {panel === 'queue' && (
            <div className="no-scrollbar max-h-60 space-y-1.5 overflow-y-auto">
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
                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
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
        </div>
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
