'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { parseMessage, type Node } from '@/lib/markdown';
import styles from './MessageContent.module.css';

function Spoiler({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <span
      className={shown ? styles.spoilerShown : styles.spoiler}
      onClick={() => setShown(true)}
      role="button"
      tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setShown(true); }}
      aria-label={shown ? undefined : 'Spoiler, click to reveal'}
    >
      {children}
    </span>
  );
}

function render(nodes: Node[], me?: string): ReactNode[] {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text': return n.v;
      case 'code': return <code key={i} className={styles.code}>{n.v}</code>;
      case 'codeblock': return <pre key={i} className={styles.pre}><code>{n.v}</code></pre>;
      case 'link': return <a key={i} href={n.href} target="_blank" rel="noopener noreferrer nofollow" className={styles.link}>{n.href}</a>;
      case 'mention': {
        const self = me && n.name.toLowerCase() === me.toLowerCase();
        return <span key={i} className={self ? styles.mentionSelf : styles.mention}>@{n.name}</span>;
      }
      case 'bold': return <strong key={i}>{render(n.c, me)}</strong>;
      case 'italic': return <em key={i}>{render(n.c, me)}</em>;
      case 'underline': return <u key={i}>{render(n.c, me)}</u>;
      case 'strike': return <s key={i}>{render(n.c, me)}</s>;
      case 'spoiler': return <Spoiler key={i}>{render(n.c, me)}</Spoiler>;
    }
  });
}

/** Formatted message text. `me` is the viewer's username, so their own mentions stand out. */
export default function MessageContent({ text, me }: { text: string; me?: string }) {
  const nodes = useMemo(() => parseMessage(text), [text]);
  return <>{render(nodes, me)}</>;
}
