'use client';

import { useEffect, useState } from 'react';
import styles from './chat.module.css';

interface Ban { userId: string; reason: string | null; createdAt: string; user: { username: string; displayName?: string | null } | null }

/** Ban list with Unban buttons, shown in Realm settings to moderators. */
export default function RealmModeration({ serverId, token, onDone }: { serverId: string; token: string; onDone: (text: string) => void }) {
  const [bans, setBans] = useState<Ban[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch(`/api/servers/${serverId}/moderation`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => { if (alive) { if (Array.isArray(d?.bans)) setBans(d.bans); else setError(d?.error || 'Could not load the ban list.'); } })
      .catch(() => alive && setError('Could not load the ban list.'));
    return () => { alive = false; };
  }, [serverId, token]);

  const unban = async (b: Ban) => {
    const res = await fetch(`/api/servers/${serverId}/moderation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'unban', userId: b.userId }),
    });
    if (!res.ok) { setError('Could not unban. Try again.'); return; }
    setBans(prev => (prev || []).filter(x => x.userId !== b.userId));
    onDone(`${b.user?.displayName || b.user?.username || 'User'} can join again`);
  };

  return (
    <div className={styles.modTools}>
      <h4>Bans</h4>
      {bans === null && !error && <div className={styles.modNote}>Loading…</div>}
      {bans?.length === 0 && <div className={styles.modNote}>Nobody is banned. Ban a member from their profile.</div>}
      {bans?.map(b => (
        <div key={b.userId} className={styles.modRow} style={{ alignItems: 'center' }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <strong>{b.user?.displayName || b.user?.username || 'Deleted user'}</strong>
            {b.reason && <span className={styles.modNote}> · {b.reason}</span>}
          </span>
          <button className={styles.modBtn} onClick={() => void unban(b)}>Unban</button>
        </div>
      ))}
      {error && <div className={styles.composerError} role="alert">{error}</div>}
    </div>
  );
}
