import { supabase, isSupabaseConfigured } from './supabaseClient.js';

const SUPABASE_TABLE = 'egg_images';
const SUPABASE_BUCKET = 'egg-gallery';

const DB_NAME = 'egg-gallery-db';
const DB_VERSION = 1;
const STORE_NAME = 'images';

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getLocalImages() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      items.sort((a, b) => a.createdAt - b.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

async function saveLocalImage(item) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve(item);
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteLocalImage(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearLocalImages() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function fetchSupabaseImages() {
  const { data, error } = await supabase
    .from(SUPABASE_TABLE)
    .select('id, name, src, storage_path, created_at')
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data || []).map((row) => ({
    id: row.id,
    name: row.name,
    src: row.src,
    storagePath: row.storage_path,
    createdAt: new Date(row.created_at).getTime(),
  }));
}

export async function detectStorage() {
  if (isSupabaseConfigured && supabase) {
    try {
      const images = await fetchSupabaseImages();
      return { mode: 'supabase', images };
    } catch (err) {
      console.warn('Supabase error, falling back:', err);
    }
  }

  try {
    const res = await fetch('/api/images', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      return {
        mode: 'server',
        images: Array.isArray(data.images) ? data.images : [],
      };
    }
  } catch {
    // Không có server Express
  }

  return { mode: 'local', images: await getLocalImages() };
}

export async function fetchAllImages(mode) {
  if (mode === 'supabase') {
    return fetchSupabaseImages();
  }
  if (mode === 'server') {
    const res = await fetch('/api/images', { cache: 'no-store' });
    if (!res.ok) throw new Error('Không tải được danh sách ảnh từ server');
    const data = await res.json();
    return Array.isArray(data.images) ? data.images : [];
  }
  return getLocalImages();
}

export async function uploadImageFiles(files, mode) {
  if (mode === 'supabase') {
    const created = [];
    for (const file of files) {
      const ext = (file.name?.split('.').pop() || 'png').toLowerCase();
      const safeExt = /^[a-z0-9]{1,8}$/.test(ext) ? ext : 'png';
      const storagePath = `photos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

      const { error: uploadErr } = await supabase.storage
        .from(SUPABASE_BUCKET)
        .upload(storagePath, file, {
          contentType: file.type || 'image/png',
          upsert: false,
        });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage
        .from(SUPABASE_BUCKET)
        .getPublicUrl(storagePath);

      const { data: row, error: dbErr } = await supabase
        .from(SUPABASE_TABLE)
        .insert({
          name: file.name || storagePath,
          src: urlData.publicUrl,
          storage_path: storagePath,
        })
        .select('id, name, src, storage_path, created_at')
        .single();
      if (dbErr) throw dbErr;

      created.push({
        id: row.id,
        name: row.name,
        src: row.src,
        storagePath: row.storage_path,
        createdAt: new Date(row.created_at).getTime(),
      });
    }
    return created;
  }

  if (mode === 'server') {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    const res = await fetch('/api/images', {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Upload ảnh thất bại');
    }
    const data = await res.json();
    return data.images || [];
  }

  const created = [];
  for (const file of files) {
    const src = await readFileAsDataUrl(file);
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      src,
      createdAt: Date.now(),
    };
    await saveLocalImage(item);
    created.push(item);
  }
  return created;
}

export async function saveImageUrl(url, name, mode) {
  if (mode === 'supabase') {
    const { data: row, error } = await supabase
      .from(SUPABASE_TABLE)
      .insert({
        name: name || url,
        src: url,
        storage_path: null,
      })
      .select('id, name, src, storage_path, created_at')
      .single();
    if (error) throw error;

    return {
      id: row.id,
      name: row.name,
      src: row.src,
      storagePath: row.storage_path,
      createdAt: new Date(row.created_at).getTime(),
    };
  }

  if (mode === 'server') {
    const res = await fetch('/api/images/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, name }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Lưu link ảnh thất bại');
    }
    const data = await res.json();
    return data.image;
  }

  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: name || url,
    src: url,
    createdAt: Date.now(),
  };
  await saveLocalImage(item);
  return item;
}

export async function removeStoredImage(itemOrId, mode) {
  const id = typeof itemOrId === 'string' ? itemOrId : itemOrId.id;
  const storagePath =
    typeof itemOrId === 'string' ? null : itemOrId.storagePath;

  if (mode === 'supabase') {
    if (storagePath) {
      await supabase.storage.from(SUPABASE_BUCKET).remove([storagePath]);
    }
    const { error } = await supabase.from(SUPABASE_TABLE).delete().eq('id', id);
    if (error) throw error;
    return;
  }

  if (mode === 'server') {
    const res = await fetch(`/api/images/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Xoá ảnh trên server thất bại');
    return;
  }

  await deleteLocalImage(id);
}

export async function clearAllStoredImages(currentImages, mode) {
  if (mode === 'supabase') {
    const paths = currentImages
      .map((item) => item.storagePath)
      .filter(Boolean);
    if (paths.length > 0) {
      await supabase.storage.from(SUPABASE_BUCKET).remove(paths);
    }
    const ids = currentImages.map((item) => item.id).filter(Boolean);
    if (ids.length > 0) {
      const { error } = await supabase
        .from(SUPABASE_TABLE)
        .delete()
        .in('id', ids);
      if (error) throw error;
    }
    return;
  }

  if (mode === 'server') {
    const res = await fetch('/api/images', { method: 'DELETE' });
    if (!res.ok) throw new Error('Xoá tất cả ảnh trên server thất bại');
    return;
  }

  await clearLocalImages();
}
