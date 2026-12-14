'use client';

import { useState } from 'react';
import type { Socket } from 'socket.io-client';
import { TIMEOUT_STEPS } from '@/lib/chatRules';
import styles from './chat.module.css';

const TIMEOUT_LABEL: Record<number, string> = { 1: '1 minute', 5: '5 minutes', 10: '10 minutes', 60: '1 hour', 1440: '1 day', 10080: '1 week' };

interface Props {
  serverId: string;
  serverName: string;
  target: { id: string; username: string; displayName?: string | null };
  token: string;
  socket: Socket | null;
  onDone: (text: string) => void;
}

/** Kick, ban and time-out buttons shown to moderators in a member's profile. */
export default function ModerationTools({ serverId, serverName, target, token, socket, onDone }: Props) {
  const [minutes, setMinutes] = useState<number>(60);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const name = target.displayName || target.username;

  const act = async (action: 'kick' | 'ban' | 'timeout' | 'untimeout', done: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/servers/${serverId}/moderation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, userId: target.id, minutes, reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'That did not work.'); return; }
      socket?.emit('realm-moderated', { targetUserId: target.id, serverId, action });
      onDone(done);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.modTools}>
      <h4>Moderation in {serverName}</h4>
      <div className={styles.modRow}>
        <select value={minutes} onChange={e => setMinutes(Number(e.target.value))} aria-label="Time-out length">
          {TIMEOUT_STEPS.map(m => <option key={m} value={m}>{TIMEOUT_LABEL[m]}</option>)}
        </select>
        <button className={styles.modBtn} disabled={busy} onClick={() => act('timeout', `${name} is timed out for ${TIMEOUT_LABEL[minutes]}`)}>Time out</button>
      </div>
      <div className={styles.modRow}>
        <input value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="Reason (optional, for the ban list)" aria-label="Reason" />
      </div>
      <div className={styles.modRow}>
        <button className={styles.modBtn} disabled={busy} onClick={() => act('untimeout', `${name}'s time-out was removed`)}>Remove time-out</button>
        <button className={`${styles.modBtn} ${styles.modDanger}`} disabled={busy}
          onClick={() => { if (window.confirm(`Kick ${name} from ${serverName}? They can come back with an invite.`)) void act('kick', `${name} was kicked`); }}>
          Kick
        </button>
        <button className={`${styles.modBtn} ${styles.modDanger}`} disabled={busy}
          onClick={() => { if (window.confirm(`Ban ${name} from ${serverName}? They cannot rejoin until you unban them in Realm settings.`)) void act('ban', `${name} was banned`); }}>
          Ban
        </button>
      </div>
      {error && <div className={styles.composerError} role="alert">{error}</div>}
    </div>
  );
}
