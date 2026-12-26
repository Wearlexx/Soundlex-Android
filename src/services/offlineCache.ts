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
