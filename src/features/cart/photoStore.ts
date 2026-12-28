const DB_NAME = 'happytimes-media'
const STORE_NAME = 'photos'

const pendingPhotos = new Map<string, File>()
let hydrated = false

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function idbPut(key: string, file: File): Promise<void> {
  const db = await openDB()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(file, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDB()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}

async function idbClear(): Promise<void> {
  const db = await openDB()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}

export async function hydratePhotosFromIDB(): Promise<boolean> {
  if (hydrated) return false
  hydrated = true
  const db = await openDB()
  if (!db) return false
  const found = await new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.openCursor()
      let any = false
      req.onsuccess = () => {
        const cursor = req.result
        if (cursor) {
          if (cursor.value instanceof File || cursor.value instanceof Blob) {
            const val =
              cursor.value instanceof File
                ? cursor.value
                : new File([cursor.value], 'reference.jpg', { type: cursor.value.type || 'image/jpeg' })
            pendingPhotos.set(String(cursor.key), val)
            any = true
          }
          cursor.continue()
        } else {
          resolve(any)
        }
      }
      req.onerror = () => resolve(false)
    } catch {
      resolve(false)
    }
  })
  return found
}

export function setPendingPhoto(cartItemId: string, file: File) {
  pendingPhotos.set(cartItemId, file)
  void idbPut(cartItemId, file)
}

export function getPendingPhoto(cartItemId: string): File | undefined {
  return pendingPhotos.get(cartItemId)
}

export function removePendingPhoto(cartItemId: string) {
  pendingPhotos.delete(cartItemId)
  void idbDelete(cartItemId)
}

export async function clearPendingPhotos(): Promise<void> {
  pendingPhotos.clear()
  await idbClear()
}
