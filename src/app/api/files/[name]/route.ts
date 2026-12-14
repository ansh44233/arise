import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { UPLOAD_TYPES, isStoredName } from '@/lib/chatRules';
import { uploadDir } from '@/lib/uploadDir';

export const runtime = 'nodejs';

/** Serves an uploaded file. Names are random, so a link works like a share link; video and audio support seeking. */
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!isStoredName(name)) return new Response('Not found', { status: 404 });
  const file = path.join(uploadDir(), name);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return new Response('Not found', { status: 404 });

  const ext = name.split('.').pop() as string;
  const type = UPLOAD_TYPES[ext];
  const media = /^(image|video|audio)\//.test(type);
  const label = (new URL(req.url).searchParams.get('name') || name).replace(/[^\w.\- ()]/g, '_').slice(-120);
  const headers: Record<string, string> = {
    'Content-Type': type,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Accept-Ranges': 'bytes',
    'Content-Disposition': `${media ? 'inline' : 'attachment'}; filename="${label}"`,
  };

  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : info.size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : info.size - 1;
    start = Math.max(0, start);
    end = Math.min(end, info.size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } });
    const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
    return new Response(body, {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${info.size}`, 'Content-Length': String(end - start + 1) },
    });
  }
  const body = Readable.toWeb(createReadStream(file)) as ReadableStream;
  return new Response(body, { headers: { ...headers, 'Content-Length': String(info.size) } });
}
