'use client';

import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { MessageSquareText, Paperclip, SendHorizontal, X } from 'lucide-react';
import MessageContent from '@/components/chat/MessageContent';
import Attachment from '@/components/chat/Attachment';
import { checkFile, uploadFile } from '@/lib/upload';
import styles from './chat.module.css';

export interface ThreadMessage {
  id: string;
  content: string;
  fileUrl?: string | null;
  createdAt: string;
  channelId?: string;
  threadParentId?: string | null;
  user: { id: string; username: string; displayName?: string | null; avatarUrl?: string | null };
}

interface Props {
  channelId: string;
  parentId: string;
  token: string;
  socket: Socket | null;
  me: { id: string; username: string };
  onClose: () => void;
  /** Called with the new reply count so the channel view can update the "N replies" link. */
  onCount: (parentId: string, count: number) => void;
}

const time = (d: string) => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

function Row({ m, me }: { m: ThreadMessage; me: string }) {
  const name = m.user.displayName || m.user.username;
  return (
    <div className={styles.row}>
      <div className={styles.avatar} style={m.user.avatarUrl ? { backgroundImage: `url(${m.user.avatarUrl})` } : undefined}>
        {!m.user.avatarUrl && name.charAt(0).toUpperCase()}
      </div>
      <div className={styles.rowMain}>
        <div className={styles.rowMeta}><strong>{name}</strong><span>{time(m.createdAt)}</span></div>
        {m.content && m.content !== '📎' && <p className={styles.rowText}><MessageContent text={m.content} me={me} /></p>}
        {m.fileUrl && <Attachment url={m.fileUrl} />}
      </div>
    </div>
  );
}

/** Side panel with one message's thread: read the replies and post new ones without crowding the channel. */
export default function ThreadPanel({ channelId, parentId, token, socket, me, onClose, onCount }: Props) {
  const [parent, setParent] = useState<ThreadMessage | null>(null);
  const [replies, setReplies] = useState<ThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const onCountRef = useRef(onCount);
  useEffect(() => { onCountRef.current = onCount; });

  useEffect(() => {
    let alive = true;
    fetch(`/api/channels/${channelId}/messages?thread=${encodeURIComponent(parentId)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => {
        if (!alive) return;
        if (data?.parent) { setParent(data.parent); setReplies(data.replies || []); }
        else setError(data?.error || 'Could not open this thread.');
      })
      .catch(() => alive && setError('Could not open this thread.'))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [channelId, parentId, token]);

  useEffect(() => {
    if (!socket) return;
    const onMessage = (m: ThreadMessage) => {
      if (m.threadParentId !== parentId) return;
      setReplies(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]);
    };
    socket.on('new-message', onMessage);
    return () => { socket.off('new-message', onMessage); };
  }, [socket, parentId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
    if (!loading) onCountRef.current(parentId, replies.length);
  }, [replies, loading, parentId]);

  const post = async (content: string, fileUrl?: string) => {
    if (!content.trim() && !fileUrl) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/channels/${channelId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ content: content.trim() || '📎', fileUrl, threadParentId: parentId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Could not send.'); return; }
      setReplies(prev => prev.some(x => x.id === data.id) ? prev : [...prev, data]);
      socket?.emit('send-message', { channelId, message: data });
      setDraft('');
    } finally {
      setBusy(false);
    }
  };

  const attach = async (file: File | undefined) => {
    if (!file) return;
    const bad = checkFile(file);
    if (bad) { setError(bad); return; }
    setBusy(true);
    try {
      const up = await uploadFile(file, token);
      await post(draft, up.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const title = parent ? (parent.content && parent.content !== '📎' ? parent.content.split('\n')[0].slice(0, 60) : 'Attachment') : 'Thread';

  return (
    <aside className={styles.thread} aria-label="Thread">
      <div className={styles.threadHead}>
        <MessageSquareText size={18} aria-hidden />
        <h3>{title}</h3>
        <button onClick={onClose} aria-label="Close thread"><X size={18} /></button>
      </div>
      <div className={styles.threadBody}>
        {loading && <div className={styles.threadEmpty}>Opening thread…</div>}
        {parent && (
          <div className={styles.threadParent}>
            <Row m={parent} me={me.username} />
          </div>
        )}
        {parent && <div className={styles.threadCount}>{replies.length === 1 ? '1 reply' : `${replies.length} replies`}</div>}
        {parent && replies.length === 0 && <div className={styles.threadEmpty}>No replies yet. Start the thread below.</div>}
        {replies.map(m => <Row key={m.id} m={m} me={me.username} />)}
        <div ref={endRef} />
      </div>
      {parent && (
        <div className={styles.composer}>
          <form className={styles.composerBox} onSubmit={e => { e.preventDefault(); void post(draft); }}>
            <button type="button" onClick={() => fileRef.current?.click()} aria-label="Attach a file" disabled={busy}><Paperclip size={18} /></button>
            <input ref={fileRef} type="file" hidden onChange={e => { void attach(e.target.files?.[0]); e.target.value = ''; }} />
            <textarea
              rows={1}
              value={draft}
              maxLength={4000}
              placeholder="Reply in thread"
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void post(draft); } }}
            />
            <button type="submit" aria-label="Send reply" disabled={busy || !draft.trim()}><SendHorizontal size={18} /></button>
          </form>
          {error && <div className={styles.composerError} role="alert">{error}</div>}
        </div>
      )}
      {!parent && error && <div className={styles.composer}><div className={styles.composerError} role="alert">{error}</div></div>}
    </aside>
  );
}
