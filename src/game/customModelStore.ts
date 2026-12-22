const DB_NAME = 'pubg_aim_custom_models_v1';
const STORE_NAME = 'models';
const ACTIVE_KEY = 'active_character';

export interface StoredCustomModel {
  fileName: string;
  buffer: ArrayBuffer;
  size: number;
  updatedAt: number;
}

function openModelDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local model database.'));
  });
}

export async function saveCustomModelFile(file: File): Promise<{ fileName: string; size: number }> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.glb') && !lower.endsWith('.gltf') && !lower.endsWith('.fbx')) {
    throw new Error('Please choose a .glb, .gltf, or .fbx 3D character file.');
  }
  const buffer = await file.arrayBuffer();
  const db = await openModelDb();
  const payload: StoredCustomModel = {
    fileName: file.name,
    buffer,
    size: file.size,
    updatedAt: Date.now(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(payload, ACTIVE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save 3D model locally.'));
  });
  db.close();
  return { fileName: file.name, size: file.size };
}

export async function loadCustomModelData(): Promise<StoredCustomModel | null> {
  try {
    const db = await openModelDb();
    const record = await new Promise<StoredCustomModel | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
      req.onsuccess = () => resolve(req.result as StoredCustomModel | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!record || !record.buffer) return null;
    return record;
  } catch {
    return null;
  }
}

export async function clearCustomModelData(): Promise<void> {
  try {
    const db = await openModelDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}
