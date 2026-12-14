'use client';

import { UPLOAD_MAX_BYTES, uploadExt } from '@/lib/chatRules';

export interface Uploaded { url: string; name: string; size: number }

/** Large photos are scaled to 2560 px on the long side before upload; GIFs and small images go as they are. */
async function prepare(file: File): Promise<File> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < UPLOAD_MAX_BYTES) { bitmap.close(); return file; }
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
  if (!uploadExt(file.name)) return 'That file type is not supported. Use images, video, audio, PDF, Office files, text or zip.';
  if (file.size > UPLOAD_MAX_BYTES && !file.type.startsWith('image/')) return 'Files can be up to 25 MB.';
  return null;
}

/** Uploads one file and reports progress from 0 to 1. */
export async function uploadFile(file: File, token: string, onProgress?: (p: number) => void): Promise<Uploaded> {
  const ready = await prepare(file);
  if (ready.size > UPLOAD_MAX_BYTES) throw new Error('Files can be up to 25 MB.');
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      let data: { url?: string; name?: string; size?: number; error?: string } = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.url) resolve({ url: data.url, name: data.name || ready.name, size: data.size || ready.size });
      else reject(new Error(data.error || 'Upload failed. Try again.'));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'));
    const form = new FormData();
    form.append('file', ready);
    xhr.send(form);
  });
}
