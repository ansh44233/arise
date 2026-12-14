'use client';

import { FileText } from 'lucide-react';
import { fileKind, fileLabel } from '@/lib/chatRules';
import styles from './chat.module.css';

/** An uploaded file inside a message: images and video play inline, audio gets a player, the rest a download card. */
export default function Attachment({ url }: { url: string }) {
  const kind = fileKind(url);
  if (kind === 'image') {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className={styles.mediaLink}>
        {/* eslint-disable-next-line @next/next/no-img-element -- user uploads of unknown size */}
        <img src={url} alt={fileLabel(url)} loading="lazy" decoding="async" className={styles.image} />
      </a>
    );
  }
  if (kind === 'video') return <video src={url} controls preload="metadata" playsInline className={styles.video} />;
  if (kind === 'audio') return <audio src={url} controls preload="metadata" className={styles.audio} />;
  return (
    <a href={url} download className={styles.file}>
      <FileText size={22} aria-hidden />
      <span>{fileLabel(url)}</span>
    </a>
  );
}
