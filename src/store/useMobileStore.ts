import { create } from 'zustand'
import type {
  AudioEffect,
  CloudSyncPayload,
  DiscoverSource,
  EffectPreset,
  LyricsResult,
  MixPlaylist,
  MobileTab,
  TrackItem,
  UserPlaylist
} from '../types'
import { supabase } from '../services/supabase'
import {
  CLOUD_API_BASE,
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
import {
  clearOfflineCache,
  getOfflineBlobUrl,
  listOfflineTracks,
  removeTrackOffline,
  saveLocalFileOffline,
  saveTrackOffline
} from '../services/offlineCache'
import type { Lang } from '../i18n'

const FAV_KEY = 'soundlex.mobile.favorites'
const HIST_KEY = 'soundlex.mobile.history'
const IMP_KEY = 'soundlex.mobile.imports'
const PL_KEY = 'soundlex.mobile.playlists'
const PC_LIB_KEY = 'soundlex.mobile.pcLibrary'
const SEEDS_KEY = 'soundlex.mobile.seeds'
const SYNC_AT_KEY = 'soundlex.mobile.lastSyncedAt'
const LANG_KEY = 'soundlex.lang'
const LITE_KEY = 'soundlex.mobile.liteMode'

function readLiteMode(): boolean {
  try {
    const saved = localStorage.getItem(LITE_KEY)
    if (saved === '1') return true
    if (saved === '0') return false
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4
    return cores <= 4
  } catch {
    return false
  }
}

const MAX_SYNC_LIBRARY = 120

const MAX_SYNC_FAV = 80
const MAX_SYNC_PLAYLISTS = 15
const MAX_SYNC_PLAYLIST_TRACKS = 40
const MAX_SYNC_SEEDS = 6

let pushSyncTimer: ReturnType<typeof setTimeout> | null = null
let errorClearTimer: ReturnType<typeof setTimeout> | null = null

function compactTrack(t: TrackItem): TrackItem {
  return {
    key: String(t.key || `${t.source || 'url'}:${t.artist}:${t.title}`),
    title: String(t.title || '').slice(0, 140),
    artist: String(t.artist || '').slice(0, 120),
    album: String(t.album || '').slice(0, 100),
    duration: Number(t.duration || 0),
    cover_url: t.cover_url ? String(t.cover_url).slice(0, 400) : null,
    download_url: t.download_url ? String(t.download_url).slice(0, 400) : null,
    source: String(t.source || 'url'),
    ym_id: t.ym_id ? String(t.ym_id) : null
  }
}

function loadPlaylists(): UserPlaylist[] {
  try {
    const raw = localStorage.getItem(PL_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function savePlaylists(items: UserPlaylist[]): void {
  try {
    localStorage.setItem(PL_KEY, JSON.stringify(items))
  } catch {
    // Ignore
  }
}

function loadSeeds(): Array<[string, string]> {
  try {
    const raw = localStorage.getItem(SEEDS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveSeeds(items: Array<[string, string]>): void {
  try {
    localStorage.setItem(SEEDS_KEY, JSON.stringify(items.slice(0, MAX_SYNC_SEEDS)))
  } catch {
    // Ignore
  }
}

function readLastSyncedAt(): string | null {
  try {
    return localStorage.getItem(SYNC_AT_KEY)
  } catch {
    return null
  }
}

function deriveTaste(
  syncedSeeds: Array<[string, string]>,
  favorites: TrackItem[],
  history: TrackItem[]
): { seeds: Array<[string, string]>; topArtists: string[] } {
  const seenSeed = new Set<string>()
  const seeds: Array<[string, string]> = []
  const pushSeed = (artist: string, title: string): void => {
    const a = (artist || '').trim()
    const ti = (title || '').trim()
    if (!a || !ti || seeds.length >= MAX_SYNC_SEEDS) return
    const k = `${a.toLowerCase()}::${ti.toLowerCase()}`
    if (seenSeed.has(k)) return
    seenSeed.add(k)
    seeds.push([a, ti])
  }
  for (const s of syncedSeeds) {
    if (Array.isArray(s) && s.length >= 2) pushSeed(s[0], s[1])
  }
  for (const f of favorites) pushSeed(f.artist, f.title)
  for (const h of history) pushSeed(h.artist, h.title)

  const counts = new Map<string, number>()
  for (const t of [...favorites, ...history]) {
    const a = (t.artist || '').trim()
    if (!a || a.toLowerCase() === 'unknown artist') continue
    counts.set(a, (counts.get(a) ?? 0) + 1)
  }
  const topArtists = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([a]) => a)

  return { seeds, topArtists }
}

function mergeTracksByKey(primary: TrackItem[], secondary: TrackItem[], max: number): TrackItem[] {
  const seen = new Set<string>()
  const out: TrackItem[] = []
  for (const t of [...primary, ...secondary]) {
    if (!t || !t.title) continue
    const ct = compactTrack(t)
    if (seen.has(ct.key)) continue
    seen.add(ct.key)
    out.push(ct)
    if (out.length >= max) break
  }
  return out
}

function mergePlaylists(local: UserPlaylist[], cloud: UserPlaylist[]): UserPlaylist[] {
  const byKey = new Map<string, UserPlaylist>()
  const normName = (name: string): string => (name || '').trim().toLowerCase()

  for (const pl of cloud) {
    if (!pl || !pl.name) continue
    const k = normName(pl.name) || pl.id
    byKey.set(k, {
      id: pl.id || `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: pl.name.trim(),
      createdAt: pl.createdAt || new Date().toISOString(),
      tracks: mergeTracksByKey(pl.tracks ?? [], [], MAX_SYNC_PLAYLIST_TRACKS)
    })
  }
  for (const pl of local) {
    if (!pl || !pl.name) continue
    const k = normName(pl.name) || pl.id
    const existing = byKey.get(k)
    if (existing) {
      existing.tracks = mergeTracksByKey(pl.tracks ?? [], existing.tracks, MAX_SYNC_PLAYLIST_TRACKS)
    } else {
      byKey.set(k, {
        id: pl.id,
        name: pl.name.trim(),
        createdAt: pl.createdAt || new Date().toISOString(),
        tracks: mergeTracksByKey(pl.tracks ?? [], [], MAX_SYNC_PLAYLIST_TRACKS)
      })
    }
  }
  return Array.from(byKey.values()).slice(0, MAX_SYNC_PLAYLISTS)
}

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
  liteMode: boolean
  tab: MobileTab
  cloudOnline: boolean
  cloudLatencyMs: number | null

  importedPlaylists: ImportedPlaylist[]
  importingUrl: boolean
  importingLocal: boolean

  playlists: UserPlaylist[]
  pcLibrary: TrackItem[]
  syncedSeeds: Array<[string, string]>
  syncingCloud: boolean
  lastSyncedAt: string | null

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
  offlineTracks: TrackItem[]
  offlineKeys: Record<string, boolean>
  downloadingKeys: Record<string, boolean>
  offlineBytes: number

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
  lyricOffset: number
  lyricExcludeIds: number[]
  nowPlayingOpen: boolean

  setLang: (lang: Lang) => void
  setLiteMode: (enabled: boolean) => void
  setCloudStatus: (online: boolean, latencyMs: number | null) => void
  clearHistory: () => void
  importFromUrl: (url: string) => Promise<boolean>
  importLocalFiles: (files: FileList | File[]) => Promise<number>
  deleteImportedPlaylist: (id: string) => void
  createPlaylist: (name: string) => UserPlaylist | null
  deletePlaylist: (id: string) => void
  addTrackToPlaylist: (playlistId: string, track: TrackItem) => void
  removeTrackFromPlaylist: (playlistId: string, trackKey: string) => void
  reorderPlaylistTrack: (playlistId: string, fromIdx: number, toIdx: number) => void
  syncWithCloud: (mode?: 'merge' | 'push') => Promise<boolean>
  adjustLyricOffset: (delta: number) => void
  resetLyricOffset: () => void
  tryNextLyricsVariant: () => Promise<void>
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
  vocalRemoval: number
  setVocalRemoval: (amount: number) => void
  karaokeMode: 'off' | 'loading' | 'instrumental' | 'dsp'
  karaokeVariant: number
  karaokeTriedUrls: string[]
  toggleKaraokeMinus: () => Promise<void>
  nextKaraokeVariant: () => Promise<void>
  setEqBand: (idx: number, db: number) => void
  resetEq: () => void
  toggleFavorite: (track: TrackItem) => void
  downloadTrackOffline: (track: TrackItem) => Promise<void>
  removeOfflineTrack: (key: string) => Promise<void>
  clearAllOffline: () => Promise<void>
  loadLyricsForCurrent: () => Promise<void>
  clearError: () => void
}

let audioBound = false

export const useMobileStore = create<MobileState>((set, get) => ({
  lang: readLang(),
  liteMode: readLiteMode(),
  tab: 'home',
  cloudOnline: false,
  cloudLatencyMs: null,

  importedPlaylists: loadImports(),
  importingUrl: false,
  importingLocal: false,

  playlists: loadPlaylists(),
  pcLibrary: loadList(PC_LIB_KEY),
  syncedSeeds: loadSeeds(),
  syncingCloud: false,
  lastSyncedAt: readLastSyncedAt(),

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
  offlineTracks: [],
  offlineKeys: {},
  downloadingKeys: {},
  offlineBytes: 0,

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
  vocalRemoval: 0,
  karaokeMode: 'off',
  karaokeVariant: 0,
  karaokeTriedUrls: [],
  eqBands: [0, 0, 0, 0, 0],
  lyrics: null,
  lyricsLoading: false,
  lyricOffset: 0,
  lyricExcludeIds: [],
  nowPlayingOpen: false,

  setLang: (lang) => {
    try {
      localStorage.setItem(LANG_KEY, lang)
    } catch {
      // Ignore
    }
    set({ lang })
  },
  setLiteMode: (enabled) => {
    try {
      localStorage.setItem(LITE_KEY, enabled ? '1' : '0')
    } catch {
      // Ignore
    }
    set({ liteMode: enabled })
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
  importLocalFiles: async (files) => {
    const arr = Array.from(files).filter(
      (f) => f.size > 0 && (f.type.startsWith('audio/') || /\.(mp3|m4a|wav|flac|ogg|opus|aac|wma)$/i.test(f.name))
    )
    if (arr.length === 0) return 0
    set({ importingLocal: true, error: null })
    let count = 0
    try {
      for (const file of arr) {
        try {
          await saveLocalFileOffline(file)
          count += 1
        } catch {
          // Skip unreadable file
        }
      }
      const { tracks, totalBytes } = await listOfflineTracks()
      const keyMap: Record<string, boolean> = {}
      for (const tr of tracks) keyMap[tr.key] = true
      set({ offlineTracks: tracks, offlineKeys: keyMap, offlineBytes: totalBytes })
    } finally {
      set({ importingLocal: false })
    }
    return count
  },
  deleteImportedPlaylist: (id) => {
    const updated = get().importedPlaylists.filter((p) => p.id !== id)
    saveImports(updated)
    set({ importedPlaylists: updated })
  },

  createPlaylist: (name) => {
    const clean = name.trim().slice(0, 60)
    if (!clean) return null
    const pl: UserPlaylist = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      createdAt: new Date().toISOString(),
      tracks: []
    }
    const updated = [pl, ...get().playlists]
    savePlaylists(updated)
    set({ playlists: updated })
    if (pushSyncTimer) clearTimeout(pushSyncTimer)
    pushSyncTimer = setTimeout(() => void get().syncWithCloud('push'), 1500)
    return pl
  },

  deletePlaylist: (id) => {
    const updated = get().playlists.filter((p) => p.id !== id)
    savePlaylists(updated)
    set((s) => ({
      playlists: updated,
      openMix: s.openMix && s.openMix.id === id ? null : s.openMix
    }))
    if (pushSyncTimer) clearTimeout(pushSyncTimer)
    pushSyncTimer = setTimeout(() => void get().syncWithCloud('push'), 1500)
  },

  addTrackToPlaylist: (playlistId, track) => {
    const ct = compactTrack(track)
    const updated = get().playlists.map((pl) => {
      if (pl.id !== playlistId) return pl
      if (pl.tracks.some((t) => t.key === ct.key)) return pl
      return { ...pl, tracks: [ct, ...pl.tracks].slice(0, MAX_SYNC_PLAYLIST_TRACKS) }
    })
    savePlaylists(updated)
    set((s) => {
      const target = updated.find((p) => p.id === playlistId)
      return {
        playlists: updated,
        openMix:
          s.openMix && s.openMix.id === playlistId && target
            ? {
                ...s.openMix,
                tracks: target.tracks,
                track_count: target.tracks.length,
                covers: target.tracks.map((x) => x.cover_url || '').filter(Boolean).slice(0, 4)
              }
            : s.openMix
      }
    })
    if (pushSyncTimer) clearTimeout(pushSyncTimer)
    pushSyncTimer = setTimeout(() => void get().syncWithCloud('push'), 1500)
  },

  removeTrackFromPlaylist: (playlistId, trackKey) => {
    const updated = get().playlists.map((pl) => {
      if (pl.id !== playlistId) return pl
      return { ...pl, tracks: pl.tracks.filter((t) => t.key !== trackKey) }
    })
    savePlaylists(updated)
    set((s) => {
      const target = updated.find((p) => p.id === playlistId)
      return {
        playlists: updated,
        openMix:
          s.openMix && s.openMix.id === playlistId && target
            ? {
                ...s.openMix,
                tracks: target.tracks,
                track_count: target.tracks.length,
                covers: target.tracks.map((x) => x.cover_url || '').filter(Boolean).slice(0, 4)
              }
            : s.openMix
      }
    })
    if (pushSyncTimer) clearTimeout(pushSyncTimer)
    pushSyncTimer = setTimeout(() => void get().syncWithCloud('push'), 1500)
  },

  reorderPlaylistTrack: (playlistId, fromIdx, toIdx) => {
    const updated = get().playlists.map((pl) => {
      if (pl.id !== playlistId) return pl
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= pl.tracks.length || toIdx >= pl.tracks.length) {
        return pl
      }
      if (fromIdx === toIdx) return pl
      const next = [...pl.tracks]
      const [moved] = next.splice(fromIdx, 1)
      if (!moved) return pl
      next.splice(toIdx, 0, moved)
      return { ...pl, tracks: next }
    })
    savePlaylists(updated)
    set((s) => {
      const target = updated.find((p) => p.id === playlistId)
      return {
        playlists: updated,
        openMix:
          s.openMix && s.openMix.id === playlistId && target
            ? {
                ...s.openMix,
                tracks: target.tracks,
                track_count: target.tracks.length,
                covers: target.tracks.map((x) => x.cover_url || '').filter(Boolean).slice(0, 4)
              }
            : s.openMix
      }
    })
    if (pushSyncTimer) clearTimeout(pushSyncTimer)
    pushSyncTimer = setTimeout(() => void get().syncWithCloud('push'), 1500)
  },

  syncWithCloud: async (mode = 'merge') => {
    try {
      const { data: sessData } = await supabase.auth.getSession()
      if (!sessData.session?.user) return false

      set({ syncingCloud: true })
      const { data: userRes, error: userErr } = await supabase.auth.getUser()
      if (userErr || !userRes.user) {
        set({ syncingCloud: false })
        return false
      }

      const remote = (userRes.user.user_metadata?.soundlex_sync ?? null) as Partial<CloudSyncPayload> | null
      const state = get()

      let nextFavs = state.favorites.slice(0, MAX_SYNC_FAV).map(compactTrack)
      let nextPcLib = state.pcLibrary.slice(0, MAX_SYNC_LIBRARY).map(compactTrack)
      let nextPlaylists = state.playlists.slice(0, MAX_SYNC_PLAYLISTS).map((p) => ({
        ...p,
        tracks: (p.tracks ?? []).slice(0, MAX_SYNC_PLAYLIST_TRACKS).map(compactTrack)
      }))
      let nextSeeds = state.syncedSeeds

      if (mode === 'merge' && remote) {
        if (Array.isArray(remote.library) && remote.library.length > 0) {
          nextPcLib = remote.library.slice(0, MAX_SYNC_LIBRARY).map(compactTrack)
          saveList(PC_LIB_KEY, nextPcLib)
        }
        nextFavs = mergeTracksByKey(
          state.favorites,
          Array.isArray(remote.favorites) ? remote.favorites : [],
          MAX_SYNC_FAV
        )
        nextPlaylists = mergePlaylists(
          state.playlists,
          Array.isArray(remote.playlists) ? remote.playlists : []
        )
        const remoteSeeds = Array.isArray(remote.seeds) ? remote.seeds : []
        const seenSeed = new Set<string>()
        const mergedSeeds: Array<[string, string]> = []
        for (const s of [...remoteSeeds, ...state.syncedSeeds]) {
          if (!Array.isArray(s) || s.length < 2) continue
          const a = String(s[0] || '').trim()
          const ti = String(s[1] || '').trim()
          if (!a || !ti) continue
          const k = `${a.toLowerCase()}::${ti.toLowerCase()}`
          if (seenSeed.has(k)) continue
          seenSeed.add(k)
          mergedSeeds.push([a, ti])
          if (mergedSeeds.length >= MAX_SYNC_SEEDS) break
        }
        nextSeeds = mergedSeeds

        saveList(FAV_KEY, nextFavs)
        savePlaylists(nextPlaylists)
        saveSeeds(nextSeeds)
        set({
          pcLibrary: nextPcLib,
          favorites: nextFavs,
          playlists: nextPlaylists,
          syncedSeeds: nextSeeds
        })
      }

      const derived = deriveTaste(nextSeeds, nextFavs, [...state.history, ...nextPcLib])
      const payload: CloudSyncPayload = {
        updated_at: new Date().toISOString(),
        library: nextPcLib,
        favorites: nextFavs,
        playlists: nextPlaylists,
        seeds: derived.seeds
      }

      const { error: updErr } = await supabase.auth.updateUser({
        data: { soundlex_sync: payload }
      })
      if (updErr) {
        set({ syncingCloud: false })
        return false
      }

      try {
        localStorage.setItem(SYNC_AT_KEY, payload.updated_at)
      } catch {
        // Ignore
      }
      set({ syncingCloud: false, lastSyncedAt: payload.updated_at })
      return true
    } catch {
      set({ syncingCloud: false })
      return false
    }
  },

  adjustLyricOffset: (delta) =>
    set((s) => ({
      lyricOffset: Math.round(Math.max(-15, Math.min(15, s.lyricOffset + delta)) * 10) / 10
    })),

  resetLyricOffset: () => set({ lyricOffset: 0 }),

  tryNextLyricsVariant: async () => {
    const cur = get().currentTrack
    const prevId = get().lyrics?.lrclib_id
    if (!cur) return
    const nextExclude =
      typeof prevId === 'number' && !get().lyricExcludeIds.includes(prevId)
        ? [...get().lyricExcludeIds, prevId]
        : get().lyricExcludeIds
    set({ lyricExcludeIds: nextExclude, lyricsLoading: true })
    try {
      const res = await fetchLyrics(cur, {
        duration: get().duration || cur.duration || 0,
        excludeIds: nextExclude,
        forceRefresh: true
      })
      if (get().currentTrack?.key === cur.key) {
        set({ lyrics: res })
      }
    } finally {
      if (get().currentTrack?.key === cur.key) {
        set({ lyricsLoading: false })
      }
    }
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
        onBufferingChange: (b) => set({ isLoadingStream: b }),
        onEnded: () => void get().nextTrack(true),
        onError: (msg) => {
          set({ isPlaying: false, isLoadingStream: false, error: msg })
          if (errorClearTimer) clearTimeout(errorClearTimer)
          errorClearTimer = setTimeout(() => set({ error: null }), 6000)
        },
        onNext: () => void get().nextTrack(false),
        onPrev: () => void get().prevTrack()
      })
    }

    void listOfflineTracks().then(({ tracks, totalBytes }) => {
      const keyMap: Record<string, boolean> = {}
      for (const tr of tracks) keyMap[tr.key] = true
      set({ offlineTracks: tracks, offlineKeys: keyMap, offlineBytes: totalBytes })
    })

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
      const { seeds } = deriveTaste(get().syncedSeeds, get().favorites, [...get().history, ...get().pcLibrary])
      const data = await fetchWave(target, force, seeds)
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
      const { seeds, topArtists } = deriveTaste(get().syncedSeeds, get().favorites, [...get().history, ...get().pcLibrary])
      const playlists = await fetchMixes(force, topArtists, seeds)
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
      lyrics: null,
      lyricOffset: 0,
      lyricExcludeIds: []
    })

    if (get().karaokeMode !== 'off' || get().vocalRemoval !== 0) {
      mobileAudio.setVocalRemoval(0)
      set({ karaokeMode: 'off', vocalRemoval: 0, karaokeVariant: 0, karaokeTriedUrls: [] })
    }
    try {
      const offlineUrl = await getOfflineBlobUrl(track.key)
      if (offlineUrl) {
        if (get().currentTrack?.key !== track.key) return
        set({
          duration: track.duration || 0,
          isPreview: false,
          isLoadingStream: false
        })
        await mobileAudio.loadAndPlay(offlineUrl, track)
        void get().loadLyricsForCurrent()
        return
      }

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

  setVocalRemoval: (amount) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(amount) ? amount : 0))
    mobileAudio.setVocalRemoval(clamped)
    set({ vocalRemoval: clamped })
  },

  toggleKaraokeMinus: async () => {
    const st = get()
    const track = st.currentTrack
    if (!track || st.karaokeMode === 'loading') return

    const origMap = (
      (window as unknown as { __sxMobileOrigAudio?: Record<string, string> }).__sxMobileOrigAudio ??= {}
    )
    if (st.karaokeMode !== 'off') {
      const savedSrc = origMap[track.key]
      const resumeAt = st.currentTime
      const wasPlaying = st.isPlaying
      set({ karaokeMode: 'off', vocalRemoval: 0, karaokeVariant: 0, karaokeTriedUrls: [] })
      mobileAudio.setVocalRemoval(0)
      if (savedSrc && st.karaokeMode === 'instrumental') {
        delete origMap[track.key]
        await mobileAudio.swapSourceUrl(savedSrc, resumeAt, wasPlaying)
      }
      return
    }

    const startTime = st.currentTime
    const wasPlaying = st.isPlaying
    const curSrc = mobileAudio.getCurrentSrc()
    if (curSrc) origMap[track.key] = curSrc
    set({ karaokeMode: 'loading' })

    try {
      const res = await fetch(`${CLOUD_API_BASE}/api/discover/resolve-instrumental`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: track.title,
          artist: track.artist || '',
          expected_duration: Number(st.duration || track.duration || 0)
        })
      })
      if (get().currentTrack?.key !== track.key) return
      if (res.ok) {
        const data = (await res.json()) as { found?: boolean; stream_url?: string; source_url?: string }
        if (data.found && data.stream_url) {
          const fullUrl = data.stream_url.startsWith('http')
            ? data.stream_url
            : `${CLOUD_API_BASE}${data.stream_url}`
          set({
            vocalRemoval: 0,
            karaokeMode: 'instrumental',
            karaokeVariant: 0,
            karaokeTriedUrls: data.source_url ? [data.source_url] : []
          })
          mobileAudio.setVocalRemoval(0)
          await mobileAudio.swapSourceUrl(fullUrl, startTime, wasPlaying)
          return
        }
      }
    } catch {
      // Fall through to Mid-Side DSP
    }

    if (get().currentTrack?.key !== track.key) return
    set({ vocalRemoval: 1, karaokeMode: 'dsp' })
    mobileAudio.setVocalRemoval(1)
  },

  nextKaraokeVariant: async () => {
    const st = get()
    const track = st.currentTrack
    if (!track || st.karaokeMode === 'loading') return
    const nextVariant = st.karaokeVariant + 1
    const startTime = st.currentTime
    const wasPlaying = st.isPlaying
    set({ karaokeMode: 'loading' })
    try {
      const res = await fetch(`${CLOUD_API_BASE}/api/discover/resolve-instrumental`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: track.title,
          artist: track.artist || '',
          expected_duration: Number(st.duration || track.duration || 0),
          variant: nextVariant,
          exclude_urls: st.karaokeTriedUrls
        })
      })
      if (get().currentTrack?.key !== track.key) return
      if (res.ok) {
        const data = (await res.json()) as { found?: boolean; stream_url?: string; source_url?: string }
        if (data.found && data.stream_url) {
          const fullUrl = data.stream_url.startsWith('http')
            ? data.stream_url
            : `${CLOUD_API_BASE}${data.stream_url}`
          const nextTried = data.source_url ? [...st.karaokeTriedUrls, data.source_url] : st.karaokeTriedUrls
          set({
            vocalRemoval: 0,
            karaokeMode: 'instrumental',
            karaokeVariant: nextVariant,
            karaokeTriedUrls: nextTried
          })
          mobileAudio.setVocalRemoval(0)
          await mobileAudio.swapSourceUrl(fullUrl, startTime, wasPlaying)
          return
        }
      }
    } catch {
      // Keep current mode
    }
    if (get().currentTrack?.key === track.key) {
      set({ karaokeMode: 'instrumental', karaokeVariant: 0, karaokeTriedUrls: [] })
    }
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
      : [compactTrack(track), ...get().favorites]
    saveList(FAV_KEY, next)
    set({ favorites: next })
    if (pushSyncTimer) clearTimeout(pushSyncTimer)
    pushSyncTimer = setTimeout(() => void get().syncWithCloud('push'), 1500)
  },

  downloadTrackOffline: async (track) => {
    if (get().downloadingKeys[track.key] || get().offlineKeys[track.key]) return
    set((s) => ({ downloadingKeys: { ...s.downloadingKeys, [track.key]: true }, error: null }))
    try {
      const stream = await resolveStream(track, false)
      await saveTrackOffline(compactTrack(track), stream.url)
      const { tracks, totalBytes } = await listOfflineTracks()
      const keyMap: Record<string, boolean> = {}
      for (const tr of tracks) keyMap[tr.key] = true
      set({ offlineTracks: tracks, offlineKeys: keyMap, offlineBytes: totalBytes })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Не удалось сохранить офлайн' })
    } finally {
      set((s) => {
        const next = { ...s.downloadingKeys }
        delete next[track.key]
        return { downloadingKeys: next }
      })
    }
  },

  removeOfflineTrack: async (key) => {
    await removeTrackOffline(key).catch(() => {})
    const { tracks, totalBytes } = await listOfflineTracks()
    const keyMap: Record<string, boolean> = {}
    for (const tr of tracks) keyMap[tr.key] = true
    set({ offlineTracks: tracks, offlineKeys: keyMap, offlineBytes: totalBytes })
  },

  clearAllOffline: async () => {
    await clearOfflineCache().catch(() => {})
    set({ offlineTracks: [], offlineKeys: {}, offlineBytes: 0 })
  },

  loadLyricsForCurrent: async () => {
    const cur = get().currentTrack
    if (!cur) return
    set({ lyricsLoading: true })
    try {
      const res = await fetchLyrics(cur, {
        duration: get().duration || cur.duration || 0,
        excludeIds: get().lyricExcludeIds
      })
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
