import type { DiscoverSource, LyricsResult, MixPlaylist, TrackItem } from '../types'

export const CLOUD_API_BASE = 'https://2-26-80-220.sslip.io'

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchCloudHealth(): Promise<{ online: boolean; latencyMs: number | null; version?: string }> {
  const started = performance.now()
  try {
    const res = await fetchWithTimeout(`${CLOUD_API_BASE}/api/cloud/health`, {}, 7000)
    if (!res.ok) return { online: false, latencyMs: null }
    const data = (await res.json()) as { version?: string }
    return {
      online: true,
      latencyMs: Math.round(performance.now() - started),
      version: data.version
    }
  } catch {
    return { online: false, latencyMs: null }
  }
}

export async function searchTracks(query: string, source: DiscoverSource): Promise<TrackItem[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const url = `${CLOUD_API_BASE}/api/discover/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(source)}&limit=24`
  const res = await fetchWithTimeout(url, {}, 14000)
  if (!res.ok) throw new Error('Не удалось выполнить поиск')
  const data = (await res.json()) as { tracks?: TrackItem[] }
  return data.tracks ?? []
}

export async function fetchCharts(region: 'ru' | 'global'): Promise<TrackItem[]> {
  const res = await fetchWithTimeout(`${CLOUD_API_BASE}/api/discover/charts?region=${region}&limit=30`, {}, 14000)
  if (!res.ok) throw new Error('Не удалось загрузить чарт')
  const data = (await res.json()) as { tracks?: TrackItem[] }
  return data.tracks ?? []
}

export async function fetchWave(
  mood = 'personal',
  forceRefresh = false,
  seeds: Array<[string, string]> = []
): Promise<{ tracks: TrackItem[]; basedOn: string[] }> {
  const res = await fetchWithTimeout(`${CLOUD_API_BASE}/api/discover/recommendations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mood,
      limit: 24,
      force_refresh: forceRefresh,
      seeds: seeds.slice(0, 6),
      disliked_keys: [],
      disliked_artists: []
    })
  })
  if (!res.ok) throw new Error('Не удалось загрузить волну')
  const data = (await res.json()) as { tracks?: TrackItem[]; based_on?: string[] }
  return { tracks: data.tracks ?? [], basedOn: data.based_on ?? [] }
}

export async function fetchMixes(
  force = false,
  topArtists: string[] = [],
  seeds: Array<[string, string]> = []
): Promise<MixPlaylist[]> {
  const res = await fetchWithTimeout(`${CLOUD_API_BASE}/api/discover/mixes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      force,
      top_artists: topArtists.slice(0, 5),
      seeds: seeds.slice(0, 6),
      disliked_keys: [],
      disliked_artists: []
    })
  })
  if (!res.ok) throw new Error('Не удалось загрузить миксы')
  const data = (await res.json()) as { playlists?: MixPlaylist[] }
  return data.playlists ?? []
}

export async function refreshMix(pl: MixPlaylist, excludeKeys: string[]): Promise<MixPlaylist | null> {
  const res = await fetchWithTimeout(`${CLOUD_API_BASE}/api/discover/refresh-mix`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mix_id: pl.id,
      title: pl.title,
      tag: pl.tag ?? 'Микс',
      kind: pl.kind ?? 'mood',
      exclude_keys: excludeKeys,
      disliked_keys: [],
      disliked_artists: []
    })
  })
  if (!res.ok) throw new Error('Не удалось обновить микс')
  const data = (await res.json()) as { playlist?: MixPlaylist }
  return data.playlist ?? null
}

export async function resolveStream(
  track: TrackItem,
  forceRefresh = false
): Promise<{ url: string; duration: number; isPreview: boolean }> {
  const res = await fetchWithTimeout(`${CLOUD_API_BASE}/api/discover/resolve-stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: track.title,
      artist: track.artist,
      source_url: track.download_url ?? null,
      ym_id: track.ym_id ?? null,
      expected_duration: Number(track.duration || 0),
      force_refresh: forceRefresh
    })
  }, 20000)
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { detail?: string }
    throw new Error(err.detail || 'Аудиопоток недоступен')
  }
  const data = (await res.json()) as {
    stream_url: string
    duration?: number
    is_preview?: boolean
  }
  if (data.is_preview) {
    if (!forceRefresh) {
      return resolveStream(track, true)
    }
    throw new Error('Найден только отрывок 30с — полный трек пока недоступен')
  }
  return {
    url: `${CLOUD_API_BASE}${data.stream_url}`,
    duration: Number(data.duration || 0),
    isPreview: false
  }
}

export async function prefetchStream(track: TrackItem): Promise<void> {
  try {
    await fetchWithTimeout(`${CLOUD_API_BASE}/api/discover/prefetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: track.title,
        artist: track.artist,
        source_url: track.download_url ?? null,
        ym_id: track.ym_id ?? null,
        expected_duration: Number(track.duration || 0)
      })
    }, 10000)
  } catch {
    // Non-fatal
  }
}

export async function fetchLyrics(
  track: TrackItem,
  opts?: { duration?: number; excludeIds?: number[]; forceRefresh?: boolean }
): Promise<LyricsResult> {
  const res = await fetchWithTimeout(`${CLOUD_API_BASE}/api/lyrics/find`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: track.title,
      artist: track.artist,
      album: track.album || '',
      duration: opts?.duration || track.duration || 0,
      exclude_ids: opts?.excludeIds ?? [],
      force_refresh: Boolean(opts?.forceRefresh)
    })
  }, 12000)
  if (!res.ok) return { found: false, synced: false, lines: [], message: 'Текст не найден' }
  return (await res.json()) as LyricsResult
}

export async function importUrlFromCloud(
  url: string,
  limit = 30
): Promise<{ playlist_name: string; source: string; tracks: TrackItem[] }> {
  const res = await fetchWithTimeout(`${CLOUD_API_BASE}/api/cloud/import-url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: url.trim(), limit })
  }, 25000)
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { detail?: string }
    throw new Error(err.detail || 'Не удалось импортировать ссылку')
  }
  return (await res.json()) as { playlist_name: string; source: string; tracks: TrackItem[] }
}

export function formatTime(sec: number): string {
  const n = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0))
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
}
