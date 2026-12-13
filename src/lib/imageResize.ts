'use client';

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new Error('Could not read the file'));
    r.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file is not a picture this browser can open'));
    img.src = src;
  });
}

/**
 * Crops a picture to fill width x height (like background-size: cover) and returns a WEBP data URL.
 * Animated GIFs under `gifMaxBytes` are returned unchanged so they keep moving.
 */
export async function resizeImageFile(file: File, width: number, height: number, gifMaxBytes = 1_400_000): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a picture file');
  if (file.type === 'image/gif' && file.size <= gifMaxBytes) return readAsDataUrl(file);
  const img = await loadImage(await readAsDataUrl(file));
  const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
  const sw = width / scale;
  const sh = height / scale;
  const sx = (img.naturalWidth - sw) / 2;
  const sy = (img.naturalHeight - sh) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process the picture');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
  const webp = canvas.toDataURL('image/webp', 0.86);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.86);
}
