import path from 'node:path';

/** Where uploads live on disk. Kept outside the build so a redeploy never removes them. */
export function uploadDir(): string {
  return process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
}
