/** Pure rules for channels, moderation and uploads, kept free of I/O so tests can check them. */

/** Slow mode steps offered in channel settings, in seconds (0 = off). */
export const SLOWMODE_STEPS = [0, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21600] as const;

/** Time-out lengths a moderator can pick, in minutes. */
export const TIMEOUT_STEPS = [1, 5, 10, 60, 1440, 10080] as const;

export const TOPIC_MAX = 1024;

/** Seconds a member still has to wait before posting again, 0 when they may post now. */
export function slowmodeWait(lastPostAt: Date | null, slowmodeSec: number, now: Date): number {
  if (!lastPostAt || slowmodeSec <= 0) return 0;
  const left = slowmodeSec * 1000 - (now.getTime() - lastPostAt.getTime());
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/** A valid slow mode value, or null when `raw` is not one of the offered steps. */
export function cleanSlowmode(raw: unknown): number | null {
  const n = typeof raw === 'string' ? Number(raw) : raw;
  return typeof n === 'number' && (SLOWMODE_STEPS as readonly number[]).includes(n) ? n : null;
}

/** Trimmed topic; empty string clears it. Null when too long or not text. */
export function cleanTopic(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim().replace(/\s+\n/g, '\n');
  return t.length <= TOPIC_MAX ? t : null;
}

/** A valid time-out length in minutes, or null. */
export function cleanTimeout(raw: unknown): number | null {
  const n = typeof raw === 'string' ? Number(raw) : raw;
  return typeof n === 'number' && (TIMEOUT_STEPS as readonly number[]).includes(n) ? n : null;
}

/** Short human text for a wait such as "45s", "3m" or "2h". */
export function shortWait(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.ceil(sec / 60)}m`;
  return `${Math.ceil(sec / 3600)}h`;
}

export const UPLOAD_MAX_BYTES = 25 * 1024 * 1024;

/** File types people can upload, by extension, with the type the file is served as. */
export const UPLOAD_TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  // iPhone photos. Browsers other than Safari cannot show them, so they are offered as a download.
  heic: 'application/octet-stream', heif: 'application/octet-stream',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', '3gp': 'video/3gpp',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', opus: 'audio/ogg',
  csv: 'text/csv; charset=utf-8', md: 'text/plain; charset=utf-8', json: 'application/json', rar: 'application/octet-stream', '7z': 'application/octet-stream',
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', zip: 'application/zip',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/** Lowercase extension of an allowed upload, or null. */
export function uploadExt(fileName: string): string | null {
  const m = /\.([a-z0-9]{1,5})$/i.exec(fileName.trim());
  const ext = m?.[1].toLowerCase();
  return ext && ext in UPLOAD_TYPES ? ext : null;
}

/** File extension for a browser MIME type, for files picked without a usable name (camera, clipboard, share sheet). */
const EXT_FOR_TYPE: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
  'image/heic': 'heic', 'image/heif': 'heif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/3gpp': '3gp',
  'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/webm': 'webm',
  'application/pdf': 'pdf', 'text/plain': 'txt', 'text/csv': 'csv', 'application/json': 'json', 'application/zip': 'zip',
};

/** Allowed extension from the name, or else from the MIME type; null when neither is allowed. */
export function uploadExtFor(fileName: string, mimeType: string): string | null {
  return uploadExt(fileName) || EXT_FOR_TYPE[(mimeType || '').split(';')[0].trim().toLowerCase()] || null;
}

/** Stored file names are random hex plus an allowed extension; anything else is rejected before touching disk. */
export function isStoredName(name: string): boolean {
  const m = /^[a-f0-9]{32}\.([a-z0-9]{1,5})$/.exec(name);
  return Boolean(m && m[1] in UPLOAD_TYPES);
}

/** How a file link should be shown in chat. */
export function fileKind(url: string): 'image' | 'video' | 'audio' | 'file' {
  if (url.startsWith('data:image')) return 'image';
  const ext = /\.([a-z0-9]{1,5})(?:$|\?)/i.exec(url)?.[1]?.toLowerCase() || '';
  const type = UPLOAD_TYPES[ext] || '';
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('video/')) return 'video';
  if (type.startsWith('audio/')) return 'audio';
  return 'file';
}

/** Original file name carried in the link's `name` query, for the download label. */
export function fileLabel(url: string): string {
  try {
    const name = new URL(url, 'http://x').searchParams.get('name');
    if (name) return name.slice(0, 120);
  } catch { /* not a URL */ }
  return 'Download file';
}
