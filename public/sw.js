// Education Platform Service Worker
// Handles offline attendance submission queue

const CACHE_NAME = 'education-platform-v2'
const OFFLINE_QUEUE_DB = 'education-offline-queue'
const OFFLINE_QUEUE_STORE = 'attendance-queue'

// Assets to pre-cache for offline fallback in production
const STATIC_ASSETS = [
  '/attendance',
  '/dashboard',
]

function isLocalDevHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

// ── Install ───────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  if (!isLocalDevHost(self.location.hostname)) {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.addAll(STATIC_ASSETS).catch(() => {
          // Non-fatal — assets may not exist yet
        })
      })
    )
  }
  self.skipWaiting()
})

// ── Activate ──────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  )
  self.clients.claim()
})

// ── Fetch — Network first, never serve stale chunks ──────────
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  const url = new URL(event.request.url)

  // Let Supabase API calls through — never cache them
  if (url.hostname.includes('supabase.co')) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return new Response(
          JSON.stringify({ error: 'offline', message: 'No network connection' }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        )
      })
    )
    return
  }

  // Only manage same-origin requests
  if (url.origin !== self.location.origin) return

  // In local dev, never intercept or cache Next.js chunks/CSS/HMR/RSC requests
  if (isLocalDevHost(url.hostname)) return

  // Never cache dynamic Next.js RSC payloads, API handlers, or auth callbacks
  if (
    url.searchParams.has('_rsc') ||
    event.request.headers.get('RSC') === '1' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/')
  ) {
    return
  }

  // For navigation requests — network first, cache fallback when offline
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const clone = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
          }
          return response
        })
        .catch(() => caches.match(event.request).then((cached) => cached ?? caches.match('/attendance')))
    )
    return
  }

  // Static assets — network first so deployments never hydrate against stale JS/CSS
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
        }
        return response
      })
      .catch(() => caches.match(event.request))
  )
})

// ── Background Sync — flush offline attendance queue ──────────
self.addEventListener('sync', (event) => {
  if (event.tag === 'attendance-sync') {
    event.waitUntil(flushAttendanceQueue())
  }
})

async function openQueueDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(OFFLINE_QUEUE_DB, 1)
    request.onupgradeneeded = (event) => {
      const db = event.target.result
      if (!db.objectStoreNames.contains(OFFLINE_QUEUE_STORE)) {
        db.createObjectStore(OFFLINE_QUEUE_STORE, { keyPath: 'id', autoIncrement: true })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function flushAttendanceQueue() {
  const db = await openQueueDB()

  return new Promise((resolve) => {
    const tx = db.transaction(OFFLINE_QUEUE_STORE, 'readwrite')
    const store = tx.objectStore(OFFLINE_QUEUE_STORE)
    const request = store.getAll()

    request.onsuccess = async () => {
      const records = request.result
      const supabaseUrl = self.__SUPABASE_URL__

      for (const record of records) {
        try {
          const response = await fetch(`${supabaseUrl}/rest/v1/attendance_events`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': self.__SUPABASE_ANON_KEY__,
              'Authorization': `Bearer ${record.token}`,
              'Prefer': 'return=minimal',
            },
            body: JSON.stringify(record.payload),
          })

          if (response.ok) {
            // Remove from queue after successful sync
            const deleteTx = db.transaction(OFFLINE_QUEUE_STORE, 'readwrite')
            deleteTx.objectStore(OFFLINE_QUEUE_STORE).delete(record.id)
          }
        } catch {
          // Network still unavailable — keep in queue
        }
      }
      resolve()
    }
  })
}

// ── Message handler — receive queue items from app ────────────
self.addEventListener('message', (event) => {
  if (event.data?.type === 'QUEUE_ATTENDANCE') {
    openQueueDB().then((db) => {
      const tx = db.transaction(OFFLINE_QUEUE_STORE, 'readwrite')
      tx.objectStore(OFFLINE_QUEUE_STORE).add(event.data.payload)
    })
  }

  if (event.data?.type === 'GET_QUEUE_COUNT') {
    openQueueDB().then((db) => {
      const tx = db.transaction(OFFLINE_QUEUE_STORE, 'readonly')
      const request = tx.objectStore(OFFLINE_QUEUE_STORE).count()
      request.onsuccess = () => {
        event.source?.postMessage({ type: 'QUEUE_COUNT', count: request.result })
      }
    })
  }
})
