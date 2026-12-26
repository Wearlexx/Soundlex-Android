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
  source?: string
  message?: string
}

export interface AudioEffect {
  preset: EffectPreset
  speed: number
  reverb: number
}
