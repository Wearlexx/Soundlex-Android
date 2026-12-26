import type { TrackItem } from '../types'

const DB_NAME = 'soundlex_offline_audio'
const DB_VERSION = 1
const STORE_NAME = 'tracks'

interface OfflineRecord {
  key: string
  track: TrackItem
  blob: Blob
  size: number
  savedAt: string
}

let activeBlobUrl: string | null = null

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'))
  })
}

export async function saveTrackOffline(
  track: TrackItem,
  audioUrl: string
): Promise<{ size: number }> {
  const resp = await fetch(audioUrl)
  if (!resp.ok) throw new Error('Не удалось скачать аудио для офлайна')
  const blob = await resp.blob()
  if (blob.size < 10_000) throw new Error('Файл слишком маленький')

  const db = await openDb()
  const rec: OfflineRecord = {
    key: track.key,
    track,
    blob,
    size: blob.size,
    savedAt: new Date().toISOString()
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(rec)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error || new Error('Ошибка сохранения в кэш'))
  })
  db.close()
  return { size: blob.size }
}

export async function getOfflineBlobUrl(key: string): Promise<string | null> {
  try {
    const db = await openDb()
    const rec = await new Promise<OfflineRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(key)
      req.onsuccess = () => resolve(req.result as OfflineRecord | undefined)
      req.onerror = () => reject(req.error)
    })
    db.close()
    if (!rec || !rec.blob) return null
    if (activeBlobUrl) {
      URL.revokeObjectURL(activeBlobUrl)
      activeBlobUrl = null
    }
    activeBlobUrl = URL.createObjectURL(rec.blob)
    return activeBlobUrl
  } catch {
    return null
  }
}

export async function removeTrackOffline(key: string): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

export async function listOfflineTracks(): Promise<{ tracks: TrackItem[]; totalBytes: number }> {
  try {
    const db = await openDb()
    const all = await new Promise<OfflineRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () => resolve((req.result as OfflineRecord[]) || [])
      req.onerror = () => reject(req.error)
    })
    db.close()
    all.sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
    const totalBytes = all.reduce((sum, r) => sum + (r.size || 0), 0)
    return { tracks: all.map((r) => r.track), totalBytes }
  } catch {
    return { tracks: [], totalBytes: 0 }
  }
}

export async function clearOfflineCache(): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

function readLocalAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file)
    const audio = new Audio()
    let done = false
    const finish = (dur: number): void => {
      if (done) return
      done = true
      URL.revokeObjectURL(objUrl)
      resolve(Number.isFinite(dur) && dur > 0 ? dur : 0)
    }
    const timer = setTimeout(() => finish(0), 3000)
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      clearTimeout(timer)
      finish(audio.duration)
    }
    audio.onerror = () => {
      clearTimeout(timer)
      finish(0)
    }
    audio.src = objUrl
  })
}

export async function saveLocalFileOffline(file: File): Promise<{ track: TrackItem; size: number }> {
  const baseName = file.name.replace(/\.(mp3|m4a|wav|flac|ogg|opus|aac|wma)$/i, '').trim()
  let artist = 'С телефона'
  let title = baseName || 'Локальный трек'
  for (const sep of [' - ', ' — ', ' – ']) {
    if (baseName.includes(sep)) {
      const idx = baseName.indexOf(sep)
      const p0 = baseName.slice(0, idx).trim()
      const p1 = baseName.slice(idx + sep.length).trim()
      if (p0 && p1) {
        artist = p0
        title = p1
        break
      }
    }
  }
  const duration = await readLocalAudioDuration(file)
  const track: TrackItem = {
    key: `local:${file.name.toLowerCase()}:${file.size}`,
    title: title.slice(0, 140),
    artist: artist.slice(0, 120),
    album: 'Локальные файлы',
    duration,
    cover_url: null,
    download_url: null,
    source: 'local',
    ym_id: null
  }
  const db = await openDb()
  const rec: OfflineRecord = {
    key: track.key,
    track,
    blob: file,
    size: file.size,
    savedAt: new Date().toISOString()
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(rec)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error || new Error('Ошибка сохранения файла'))
  })
  db.close()
  return { track, size: file.size }
}
