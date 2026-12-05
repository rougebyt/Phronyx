'use client'

import { useEffect, useState, useCallback } from 'react'

export interface OfflineQueueItem {
  payload: Record<string, unknown>[]
  token: string
  queued_at: string
}

export interface PWAState {
  isInstalled: boolean
  isOnline: boolean
  queueCount: number
  isSyncing: boolean
  registerSW: () => void
  queueAttendance: (payload: Record<string, unknown>[], token: string) => Promise<void>
  syncNow: () => Promise<void>
}

const DB_NAME = 'education-offline-queue'
const STORE_NAME = 'attendance-queue'

async function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export function usePWA(): PWAState {
  const [isInstalled] = useState(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true)
  )
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )
  const [queueCount, setQueueCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)

  const refreshQueueCount = useCallback(async () => {
    try {
      const db = await openDB()
      const tx = db.transaction(STORE_NAME, 'readonly')
      const request = tx.objectStore(STORE_NAME).count()
      request.onsuccess = () => setQueueCount(request.result)
    } catch {
      // IndexedDB not available
    }
  }, [])

  useEffect(() => {

    const handleOnline = () => {
      setIsOnline(true)
      // Trigger background sync when coming back online
      if ('serviceWorker' in navigator && 'SyncManager' in window) {
        navigator.serviceWorker.ready.then((registration) => {
          const syncRegistration = registration as ServiceWorkerRegistration & {
            sync: { register: (tag: string) => Promise<void> }
          }
          syncRegistration.sync.register('attendance-sync').catch(() => {})
        })
      }
    }
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    // Get initial queue count
    refreshQueueCount()

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [refreshQueueCount])

  const registerSW = useCallback(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          console.log('[App] Service worker registered', reg.scope)
        })
        .catch((err) => {
          console.error('[App] Service worker registration failed', err)
        })
    }
  }, [])

  const queueAttendance = useCallback(
    async (payload: Record<string, unknown>[], token: string) => {
      try {
        const db = await openDB()
        const tx = db.transaction(STORE_NAME, 'readwrite')
        tx.objectStore(STORE_NAME).add({
          payload,
          token,
          queued_at: new Date().toISOString(),
        })
        await new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        })
        await refreshQueueCount()
      } catch (err) {
        console.error('[App] Failed to queue attendance', err)
        throw err
      }
    },
    [refreshQueueCount]
  )

  const syncNow = useCallback(async () => {
    if (!isOnline) return
    setIsSyncing(true)

    try {
      if ('serviceWorker' in navigator && 'SyncManager' in window) {
        const reg = await navigator.serviceWorker.ready
        const syncRegistration = reg as ServiceWorkerRegistration & {
          sync: { register: (tag: string) => Promise<void> }
        }
        await syncRegistration.sync.register('attendance-sync')
      }
      // Wait a moment then refresh count
      setTimeout(refreshQueueCount, 2000)
    } catch (err) {
      console.error('[App] Sync failed', err)
    } finally {
      setIsSyncing(false)
    }
  }, [isOnline, refreshQueueCount])

  return {
    isInstalled,
    isOnline,
    queueCount,
    isSyncing,
    registerSW,
    queueAttendance,
    syncNow,
  }
}
