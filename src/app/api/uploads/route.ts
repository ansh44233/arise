import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { uploadDir } from '@/lib/uploadDir';
import { getUserFromRequest } from '@/lib/auth';
import { UPLOAD_MAX_BYTES, uploadExtFor } from '@/lib/chatRules';

export const runtime = 'nodejs';

/** POST multipart `file` (up to 25 MB): stores it and returns its link. */
export async function POST(req: Request) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const declared = Number(req.headers.get('content-length') || 0);
    if (declared > UPLOAD_MAX_BYTES + 64 * 1024) {
      return NextResponse.json({ error: 'Files can be up to 25 MB.' }, { status: 413 });
    }
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!file || typeof file === 'string') return NextResponse.json({ error: 'Choose a file to upload.' }, { status: 400 });
    if (file.size > UPLOAD_MAX_BYTES) return NextResponse.json({ error: 'Files can be up to 25 MB.' }, { status: 413 });
    if (file.size === 0) return NextResponse.json({ error: 'That file is empty.' }, { status: 400 });
    const ext = uploadExtFor(file.name, file.type);
    if (!ext) {
      return NextResponse.json({ error: 'That file type is not supported. Use images, video, audio, PDF, Office files, text or zip.' }, { status: 415 });
    }

    const stored = `${randomBytes(16).toString('hex')}.${ext}`;
    const dir = uploadDir();
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, stored), Buffer.from(await file.arrayBuffer()), { flag: 'wx' });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      // Logged with the folder so the server owner can fix permissions or disk space at once.
      console.error(`Upload write failed in ${dir}: ${code || err}`);
      const why = code === 'ENOSPC' ? 'The server is out of disk space.' : code === 'EACCES' || code === 'EPERM' || code === 'EROFS' ? 'The server cannot save files right now.' : 'Upload failed. Try again.';
      return NextResponse.json({ error: why }, { status: 507 });
    }

    const base = file.name.replace(/[\r\n"]/g, '').trim() || 'file';
    const original = (/\.[a-z0-9]{1,5}$/i.test(base) ? base : `${base}.${ext}`).slice(-120);
    return NextResponse.json({
      url: `/api/files/${stored}?name=${encodeURIComponent(original)}`,
      name: original,
      size: file.size,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'Upload failed. Try again.' }, { status: 500 });
  }
}
