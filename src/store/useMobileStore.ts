import { create } from 'zustand'
import type {
  AudioEffect,
  DiscoverSource,
  EffectPreset,
  LyricsResult,
  MixPlaylist,
  MobileTab,
  TrackItem
} from '../types'
import {
  fetchCharts,
  fetchCloudHealth,
  fetchLyrics,
  fetchMixes,
  fetchWave,
  importUrlFromCloud,
  prefetchStream,
  refreshMix,
  resolveStream,
  searchTracks
} from '../services/api'
import { mobileAudio } from '../audio/mobileAudioEngine'
import type { Lang } from '../i18n'

const FAV_KEY = 'soundlex.mobile.favorites'
const HIST_KEY = 'soundlex.mobile.history'
const IMP_KEY = 'soundlex.mobile.imports'
const LANG_KEY = 'soundlex.lang'

export interface ImportedPlaylist {
  id: string
  name: string
  source: string
  createdAt: string
  tracks: TrackItem[]
}

function readLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ru'
  } catch {
    return 'ru'
  }
}

function loadImports(): ImportedPlaylist[] {
  try {
    const raw = localStorage.getItem(IMP_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveImports(items: ImportedPlaylist[]): void {
  try {
    localStorage.setItem(IMP_KEY, JSON.stringify(items))
  } catch {
    // Ignore
  }
}

export const EFFECT_PRESETS: Record<'normal' | 'slowed' | 'nightcore', { speed: number; reverb: number }> = {
  normal: { speed: 1.0, reverb: 0 },
  slowed: { speed: 0.85, reverb: 35 },
  nightcore: { speed: 1.22, reverb: 5 }
}

function loadList(key: string): TrackItem[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveList(key: string, items: TrackItem[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items))
  } catch {
    // Ignore quota errors
  }
}

interface MobileState {
  lang: Lang
  tab: MobileTab
  cloudOnline: boolean
  cloudLatencyMs: number | null

  importedPlaylists: ImportedPlaylist[]
  importingUrl: boolean

  waveMood: string
  waveTracks: TrackItem[]
  waveBasedOn: string[]
  waveLoading: boolean

  mixes: MixPlaylist[]
  mixesLoading: boolean
  refreshingMixIds: Record<string, boolean>
  openMix: MixPlaylist | null

  chartRegion: 'ru' | 'global'
  charts: TrackItem[]
  chartsLoading: boolean

  searchQuery: string
  searchSource: DiscoverSource
  searchResults: TrackItem[]
  searching: boolean

  favorites: TrackItem[]
  history: TrackItem[]

  queue: TrackItem[]
  currentIndex: number
  currentTrack: TrackItem | null
  isPlaying: boolean
  isLoadingStream: boolean
  isPreview: boolean
  currentTime: number
  duration: number
  shuffle: boolean
  repeat: 'off' | 'all' | 'one'
  error: string | null

  effect: AudioEffect
  eqBands: number[]
  lyrics: LyricsResult | null
  lyricsLoading: boolean
  nowPlayingOpen: boolean

  setLang: (lang: Lang) => void
  setCloudStatus: (online: boolean, latencyMs: number | null) => void
  clearHistory: () => void
  importFromUrl: (url: string) => Promise<boolean>
  deleteImportedPlaylist: (id: string) => void
  setTab: (tab: MobileTab) => void
  setNowPlayingOpen: (open: boolean) => void
  setOpenMix: (pl: MixPlaylist | null) => void
  init: () => Promise<void>
  loadWave: (mood?: string, force?: boolean) => Promise<void>
  loadMixes: (force?: boolean) => Promise<void>
  refreshSingleMix: (pl: MixPlaylist) => Promise<void>
  loadCharts: (region?: 'ru' | 'global') => Promise<void>
  setSearchQuery: (q: string) => void
  setSearchSource: (s: DiscoverSource) => void
  runSearch: (q?: string, s?: DiscoverSource) => Promise<void>
  playTrack: (track: TrackItem, list?: TrackItem[]) => Promise<void>
  togglePlay: () => Promise<void>
  seek: (sec: number) => void
  nextTrack: (auto?: boolean) => Promise<void>
  prevTrack: () => Promise<void>
  toggleShuffle: () => void
  cycleRepeat: () => void
  setEffectPreset: (preset: 'normal' | 'slowed' | 'nightcore') => void
  setEffectParams: (speed: number, reverb: number) => void
  setEqBand: (idx: number, db: number) => void
  resetEq: () => void
  toggleFavorite: (track: TrackItem) => void
  loadLyricsForCurrent: () => Promise<void>
  clearError: () => void
}

let audioBound = false

export const useMobileStore = create<MobileState>((set, get) => ({
  lang: readLang(),
  tab: 'home',
  cloudOnline: false,
  cloudLatencyMs: null,

  importedPlaylists: loadImports(),
  importingUrl: false,

  waveMood: 'personal',
  waveTracks: [],
  waveBasedOn: [],
  waveLoading: false,

  mixes: [],
  mixesLoading: false,
  refreshingMixIds: {},
  openMix: null,

  chartRegion: 'ru',
  charts: [],
  chartsLoading: false,

  searchQuery: '',
  searchSource: 'yandex',
  searchResults: [],
  searching: false,

  favorites: loadList(FAV_KEY),
  history: loadList(HIST_KEY),

  queue: [],
  currentIndex: -1,
  currentTrack: null,
  isPlaying: false,
  isLoadingStream: false,
  isPreview: false,
  currentTime: 0,
  duration: 0,
  shuffle: false,
  repeat: 'off',
  error: null,

  effect: { preset: 'normal', speed: 1.0, reverb: 0 },
  eqBands: [0, 0, 0, 0, 0],
  lyrics: null,
  lyricsLoading: false,
  nowPlayingOpen: false,

  setLang: (lang) => {
    try {
      localStorage.setItem(LANG_KEY, lang)
    } catch {
      // Ignore
    }
    set({ lang })
  },
  setCloudStatus: (online, latencyMs) => set({ cloudOnline: online, cloudLatencyMs: latencyMs }),
  clearHistory: () => {
    saveList(HIST_KEY, [])
    set({ history: [] })
  },
  importFromUrl: async (url) => {
    const clean = url.trim()
    if (!clean) return false
    set({ importingUrl: true, error: null })
    try {
      const data = await importUrlFromCloud(clean, 30)
      if (!data.tracks || data.tracks.length === 0) {
        throw new Error('Треки по ссылке не найдены')
      }
      const next: ImportedPlaylist = {
        id: `imp-${Date.now()}`,
        name: data.playlist_name || 'Импорт',
        source: data.source || 'url',
        createdAt: new Date().toISOString(),
        tracks: data.tracks
      }
      const updated = [next, ...get().importedPlaylists]
      saveImports(updated)
      set({ importedPlaylists: updated, importingUrl: false })
      return true
    } catch (err) {
      set({
        importingUrl: false,
        error: err instanceof Error ? err.message : 'Не удалось импортировать ссылку'
      })
      return false
    }
  },
  deleteImportedPlaylist: (id) => {
    const updated = get().importedPlaylists.filter((p) => p.id !== id)
    saveImports(updated)
    set({ importedPlaylists: updated })
  },
  setTab: (tab) => set({ tab }),
  setNowPlayingOpen: (open) => set({ nowPlayingOpen: open }),
  setOpenMix: (pl) => set({ openMix: pl }),
  clearError: () => set({ error: null }),

  init: async () => {
    if (!audioBound) {
      audioBound = true
      mobileAudio.bind({
        onTimeUpdate: (t) => set({ currentTime: t }),
        onDurationChange: (d) => set({ duration: d }),
        onPlayStateChange: (p) => set({ isPlaying: p }),
        onEnded: () => void get().nextTrack(true),
        onError: (msg) => set({ isPlaying: false, isLoadingStream: false, error: msg }),
        onNext: () => void get().nextTrack(false),
        onPrev: () => void get().prevTrack()
      })
    }

    const health = await fetchCloudHealth()
    set({ cloudOnline: health.online, cloudLatencyMs: health.latencyMs })
    await Promise.allSettled([
      get().loadWave('personal', false),
      get().loadMixes(false),
      get().loadCharts('ru')
    ])
  },

  loadWave: async (mood, force = false) => {
    const target = mood ?? get().waveMood
    set({ waveMood: target, waveLoading: true })
    try {
      const data = await fetchWave(target, force)
      set({ waveTracks: data.tracks, waveBasedOn: data.basedOn })
    } catch {
      set({ error: 'Не удалось загрузить волну' })
    } finally {
      set({ waveLoading: false })
    }
  },

  loadMixes: async (force = false) => {
    set({ mixesLoading: true })
    try {
      const playlists = await fetchMixes(force)
      set({ mixes: playlists })
    } catch {
      // Keep previous
    } finally {
      set({ mixesLoading: false })
    }
  },

  refreshSingleMix: async (pl) => {
    if (get().refreshingMixIds[pl.id]) return
    set((s) => ({ refreshingMixIds: { ...s.refreshingMixIds, [pl.id]: true } }))
    try {
      const updated = await refreshMix(
        pl,
        (pl.tracks ?? []).map((t) => t.key)
      )
      if (updated) {
        set((s) => ({
          mixes: s.mixes.map((m) => (m.id === pl.id ? { ...updated, id: pl.id } : m)),
          openMix: s.openMix && s.openMix.id === pl.id ? { ...updated, id: pl.id } : s.openMix
        }))
      }
    } catch {
      set({ error: 'Не удалось обновить микс' })
    } finally {
      set((s) => {
        const next = { ...s.refreshingMixIds }
        delete next[pl.id]
        return { refreshingMixIds: next }
      })
    }
  },

  loadCharts: async (region) => {
    const target = region ?? get().chartRegion
    set({ chartRegion: target, chartsLoading: true })
    try {
      const tracks = await fetchCharts(target)
      set({ charts: tracks })
    } catch {
      // Keep previous
    } finally {
      set({ chartsLoading: false })
    }
  },

  setSearchQuery: (q) => set({ searchQuery: q }),
  setSearchSource: (s) => {
    set({ searchSource: s })
    if (get().searchQuery.trim().length >= 2) {
      void get().runSearch(get().searchQuery, s)
    }
  },

  runSearch: async (qOverride, sOverride) => {
    const q = (qOverride ?? get().searchQuery).trim()
    const source = sOverride ?? get().searchSource
    if (q.length < 2) {
      set({ searchResults: [], searching: false })
      return
    }
    set({ searching: true, error: null })
    try {
      const tracks = await searchTracks(q, source)
      set({ searchResults: tracks })
    } catch {
      set({ error: 'Ошибка поиска треков' })
    } finally {
      set({ searching: false })
    }
  },

  playTrack: async (track, list) => {
    const queue = list && list.length > 0 ? list : get().queue.length > 0 ? get().queue : [track]
    const idx = queue.findIndex((t) => t.key === track.key)
    const nextQueue = idx >= 0 ? queue : [...queue, track]
    const nextIdx = idx >= 0 ? idx : nextQueue.length - 1

    const nextHist = [track, ...get().history.filter((h) => h.key !== track.key)].slice(0, 40)
    saveList(HIST_KEY, nextHist)

    set({
      queue: nextQueue,
      currentIndex: nextIdx,
      currentTrack: track,
      history: nextHist,
      currentTime: 0,
      duration: track.duration || 0,
      isLoadingStream: true,
      isPreview: false,
      error: null,
      lyrics: null
    })

    try {
      let stream
      try {
        stream = await resolveStream(track, false)
      } catch {
        // Automatic 1x retry with force_refresh when a track stalls or fails
        stream = await resolveStream(track, true)
      }
      if (get().currentTrack?.key !== track.key) return
      set({
        duration: stream.duration > 0 ? stream.duration : track.duration || 0,
        isPreview: stream.isPreview,
        isLoadingStream: false
      })
      await mobileAudio.loadAndPlay(stream.url, track)
      void get().loadLyricsForCurrent()
      // Prefetch next track in background for instant switching
      const nextItem = nextQueue[nextIdx + 1]
      if (nextItem) {
        setTimeout(() => {
          if (get().currentTrack?.key === track.key) {
            void prefetchStream(nextItem)
          }
        }, 2000)
      }
    } catch (err) {
      if (get().currentTrack?.key === track.key) {
        set({
          isLoadingStream: false,
          isPlaying: false,
          error: err instanceof Error ? err.message : 'Трек временно недоступен'
        })
      }
    }
  },

  togglePlay: async () => {
    const { isPlaying, currentTrack } = get()
    if (!currentTrack) return
    if (isPlaying) mobileAudio.pause()
    else await mobileAudio.play()
  },

  seek: (sec) => {
    mobileAudio.seek(sec)
    set({ currentTime: sec })
  },

  nextTrack: async (auto = false) => {
    const { queue, currentIndex, shuffle, repeat } = get()
    if (queue.length === 0) return
    if (auto && repeat === 'one') {
      mobileAudio.seek(0)
      await mobileAudio.play()
      return
    }
    let nextIdx = currentIndex + 1
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length)
      } while (nextIdx === currentIndex)
    } else if (nextIdx >= queue.length) {
      if (repeat === 'all' || !auto) nextIdx = 0
      else {
        mobileAudio.pause()
        return
      }
    }
    await get().playTrack(queue[nextIdx], queue)
  },

  prevTrack: async () => {
    const { queue, currentIndex, currentTime } = get()
    if (currentTime > 3) {
      get().seek(0)
      return
    }
    if (queue.length === 0) return
    const prevIdx = currentIndex <= 0 ? queue.length - 1 : currentIndex - 1
    await get().playTrack(queue[prevIdx], queue)
  },

  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  cycleRepeat: () =>
    set((s) => ({ repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' })),

  setEffectPreset: (preset) => {
    const cfg = EFFECT_PRESETS[preset]
    mobileAudio.setEffect(cfg.speed, cfg.reverb)
    set({ effect: { preset, speed: cfg.speed, reverb: cfg.reverb } })
  },

  setEffectParams: (speed, reverb) => {
    const s = Math.round(Math.max(0.7, Math.min(1.4, speed)) * 100) / 100
    const r = Math.round(Math.max(0, Math.min(80, reverb)))
    let preset: EffectPreset = 'custom'
    if (Math.abs(s - 1) < 0.005 && r === 0) preset = 'normal'
    else if (Math.abs(s - 0.85) < 0.005 && r === 35) preset = 'slowed'
    else if (Math.abs(s - 1.22) < 0.005 && r === 5) preset = 'nightcore'
    mobileAudio.setEffect(s, r)
    set({ effect: { preset, speed: s, reverb: r } })
  },

  setEqBand: (idx, db) => {
    const clamped = Math.round(Math.max(-10, Math.min(10, db)) * 2) / 2
    mobileAudio.setEqBand(idx, clamped)
    set((s) => {
      const next = [...s.eqBands]
      next[idx] = clamped
      return { eqBands: next }
    })
  },

  resetEq: () => {
    ;[0, 1, 2, 3, 4].forEach((i) => mobileAudio.setEqBand(i, 0))
    set({ eqBands: [0, 0, 0, 0, 0] })
  },

  toggleFavorite: (track) => {
    const exists = get().favorites.some((f) => f.key === track.key)
    const next = exists
      ? get().favorites.filter((f) => f.key !== track.key)
      : [track, ...get().favorites]
    saveList(FAV_KEY, next)
    set({ favorites: next })
  },

  loadLyricsForCurrent: async () => {
    const cur = get().currentTrack
    if (!cur) return
    set({ lyricsLoading: true })
    try {
      const res = await fetchLyrics(cur)
      if (get().currentTrack?.key === cur.key) {
        set({ lyrics: res })
      }
    } finally {
      if (get().currentTrack?.key === cur.key) {
        set({ lyricsLoading: false })
      }
    }
  }
}))
