'use client';

import { UPLOAD_MAX_BYTES, uploadExt, uploadExtFor } from '@/lib/chatRules';

export interface Uploaded { url: string; name: string; size: number }

/** Large photos are scaled to 2560 px on the long side before upload; GIFs and small images go as they are. */
async function prepare(picked: File): Promise<File> {
  let file = picked;
  // Camera, clipboard and share-sheet files can arrive as "image" or "blob" with no extension.
  if (!uploadExt(file.name)) {
    const ext = uploadExtFor(file.name, file.type);
    if (ext) file = new File([file], `${file.name.replace(/\.[^.]*$/, '') || 'file'}.${ext}`, { type: file.type });
  }
  const heic = /\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]$/.test(file.type);
  if (heic) return toJpeg(file); // Safari can decode it; elsewhere it stays a downloadable file
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return file;
  return toJpeg(file);
}

/** Re-encodes a photo as JPEG at up to 2560 px; returns the file unchanged if the browser cannot decode it. */
async function toJpeg(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const heic = /\.(heic|heif)$/i.test(file.name);
    if (scale === 1 && file.size < UPLOAD_MAX_BYTES && !heic) { bitmap.close(); return file; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.88));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

/** Checks a file before upload; returns an error sentence or null. */
export function checkFile(file: File): string | null {
  if (!uploadExtFor(file.name, file.type)) return 'That file type is not supported. Use images, video, audio, PDF, Office files, text or zip.';
  if (file.size > UPLOAD_MAX_BYTES && !file.type.startsWith('image/')) return 'Files can be up to 25 MB.';
  return null;
}

/** Uploads one file and reports progress from 0 to 1. */
export async function uploadFile(file: File, token: string, onProgress?: (p: number) => void): Promise<Uploaded> {
  const ready = await prepare(file);
  if (ready.size > UPLOAD_MAX_BYTES) throw new Error('Files can be up to 25 MB.');
  try {
    return await send(ready, token, onProgress);
  } catch (err) {
    // One quiet retry for a dropped connection (mobile data, Wi-Fi switch); server refusals are final.
    if (!(err instanceof NetworkError)) throw err;
    onProgress?.(0);
    await new Promise(r => setTimeout(r, 800));
    return send(ready, token, onProgress);
  }
}

class NetworkError extends Error {}

function send(ready: File, token: string, onProgress?: (p: number) => void): Promise<Uploaded> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.timeout = 10 * 60 * 1000;
    xhr.open('POST', '/api/uploads');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      let data: { url?: string; name?: string; size?: number; error?: string } = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.url) resolve({ url: data.url, name: data.name || ready.name, size: data.size || ready.size });
      else if (xhr.status === 0 || xhr.status === 502 || xhr.status === 503 || xhr.status === 504) reject(new NetworkError('Upload failed. Check your connection.'));
      else if (xhr.status === 413) reject(new Error('Files can be up to 25 MB.'));
      else reject(new Error(data.error || 'Upload failed. Try again.'));
    };
    xhr.onerror = () => reject(new NetworkError('Upload failed. Check your connection.'));
    xhr.ontimeout = () => reject(new Error('Upload took too long. Try a smaller file.'));
    const form = new FormData();
    form.append('file', ready);
    xhr.send(form);
  });
}
