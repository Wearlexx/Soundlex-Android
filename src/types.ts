export type DiscoverSource = 'yandex' | 'deezer' | 'itunes' | 'soundcloud' | 'youtube'
export type EffectPreset = 'normal' | 'slowed' | 'nightcore' | 'custom'
export type MobileTab = 'home' | 'search' | 'library' | 'room'

export interface TrackItem {
  key: string
  title: string
  artist: string
  album: string
  duration: number
  cover_url: string | null
  download_url: string | null
  source: string
  ym_id?: string | null
}

export interface MixPlaylist {
  id: string
  title: string
  subtitle: string
  tag?: string
  kind?: string
  covers: string[]
  track_count: number
  total_duration: number
  tracks: TrackItem[]
}

export interface LyricLine {
  time: number
  text: string
}

export interface LyricsResult {
  found: boolean
  synced: boolean
  lines: LyricLine[]
  plain_lyrics?: string | null
  source?: string
  lrclib_id?: number | null
  matched_title?: string | null
  matched_artist?: string | null
  message?: string
}

export interface UserPlaylist {
  id: string
  name: string
  createdAt: string
  tracks: TrackItem[]
}

export interface CloudSyncPayload {
  updated_at: string
  library?: TrackItem[]
  favorites: TrackItem[]
  playlists: UserPlaylist[]
  seeds: Array<[string, string]>
}

export interface AudioEffect {
  preset: EffectPreset
  speed: number
  reverb: number
}
