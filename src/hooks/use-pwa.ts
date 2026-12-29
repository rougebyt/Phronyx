'use client'

import { useEffect, useState, useCallback, useSyncExternalStore } from 'react'

export interface OfflineAttendance {
  school_id: string
  grade_level: number
  event_date: string
  records: Array<{ student_id: string; status: string }>
}

interface QueueItem {
  id: number
  payload: OfflineAttendance
  queued_at: string
}

const DB_NAME = 'education-offline-queue'
const STORE_NAME = 'attendance-queue'
const DB_VERSION = 2

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = (event) => {
      const db = request.result
      // Version 1 stored access tokens; drop that store.
      if (event.oldVersion < DB_VERSION && db.objectStoreNames.contains(STORE_NAME)) {
        db.deleteObjectStore(STORE_NAME)
      }
      db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDB()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode)
      const request = fn(tx.objectStore(STORE_NAME))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}

export function usePWA() {
  const isOnline = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
  const [queueCount, setQueueCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)

  const refreshQueueCount = useCallback(async () => {
    try {
      setQueueCount(await withStore('readonly', (store) => store.count()))
    } catch {
      // IndexedDB not available
    }
  }, [])

  const syncNow = useCallback(async () => {
    if (!navigator.onLine) return
    setIsSyncing(true)
    setSyncError(null)
    try {
      const items = (await withStore('readonly', (store) => store.getAll())) as QueueItem[]
      for (const item of items) {
        const response = await fetch('/api/attendance/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.payload),
        })
        if (!response.ok) {
          const body = await response.json().catch(() => ({}))
          setSyncError(body.error ?? `Sync failed (${response.status})`)
          break
        }
        await withStore('readwrite', (store) => store.delete(item.id))
      }
    } catch {
      setSyncError('Could not reach the server. Queued attendance is kept on this device.')
    } finally {
      setIsSyncing(false)
      await refreshQueueCount()
    }
  }, [refreshQueueCount])

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {})
    }
    const flush = () => {
      withStore('readonly', (store) => store.count())
        .then((count) => {
          setQueueCount(count)
          if (count > 0 && navigator.onLine) void syncNow()
        })
        .catch(() => {})
    }
    flush()
    window.addEventListener('online', flush)
    return () => window.removeEventListener('online', flush)
  }, [syncNow])

  const queueAttendance = useCallback(async (payload: OfflineAttendance) => {
    await withStore('readwrite', (store) => store.add({ payload, queued_at: new Date().toISOString() }))
    await refreshQueueCount()
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      navigator.serviceWorker.ready
        .then((reg) => (reg as ServiceWorkerRegistration & { sync: { register: (tag: string) => Promise<void> } })
          .sync.register('attendance-sync'))
        .catch(() => {})
    }
  }, [refreshQueueCount])

  const discardQueue = useCallback(async () => {
    await withStore('readwrite', (store) => store.clear())
    setSyncError(null)
    await refreshQueueCount()
  }, [refreshQueueCount])

  return { isOnline, queueCount, isSyncing, syncError, queueAttendance, syncNow, discardQueue }
}
