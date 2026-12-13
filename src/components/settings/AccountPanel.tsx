'use client';

import { useState } from 'react';
import { Check, Copy, KeyRound, Pencil } from 'lucide-react';
import { getClass } from '@/lib/classes';
import { levelFromXp, levelProgress } from '@/lib/progression';
import { AvatarFrame } from '@/components/profile/ProfileCard';
import styles from './panels.module.css';

interface AccountUser {
  id: string;
  username: string;
  email?: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  className?: string | null;
  xp?: number | null;
  profileFrame?: string | null;
}

/** "My Account": who you are in Veyra, and the sign-in details only you can see. */
function ChangePassword({ token, onToken }: { token: string; onToken: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const ok = next.length >= 8 && /[A-Za-z]/.test(next) && /[0-9]/.test(next);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/auth/password/change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg({ text: data.error || 'Could not change the password.', error: true }); return; }
      onToken(data.token);
      setCurrent(''); setNext(''); setOpen(false);
      setMsg({ text: 'Password changed. Other devices are logged out.' });
    } catch {
      setMsg({ text: 'Network error. Try again.', error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.row} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div>
          <div className={styles.rowLabel}>Password</div>
          <div className={styles.rowHint}>{msg ? <span style={{ color: msg.error ? '#ff8a8a' : '#7ee0a1', fontWeight: 700 }}>{msg.text}</span> : 'Changing it logs you out on other devices.'}</div>
        </div>
        {!open && <button className={styles.ghostBtn} onClick={() => { setOpen(true); setMsg(null); }}><KeyRound size={14} /> Change</button>}
      </div>
      {open && (
        <form className={styles.pwForm} onSubmit={save}>
          <input type="password" placeholder="Current password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} required />
          <input type="password" placeholder="New password (8+ characters, a letter and a number)" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} required />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className={styles.ghostBtn} onClick={() => { setOpen(false); setMsg(null); }}>Cancel</button>
            <button type="submit" className={styles.primaryBtn} disabled={busy || !current || !ok}>{busy ? 'Saving' : 'Save password'}</button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function AccountPanel({ user, onEditProfile, token, onToken }: { user: AccountUser; onEditProfile: () => void; token: string; onToken: (t: string) => void }) {
  const cls = getClass(user.className);
  const xp = user.xp ?? 0;
  const level = levelFromXp(xp);
  const progress = Math.round(levelProgress(xp) * 100);
  const [showEmail, setShowEmail] = useState(false);
  const [copied, setCopied] = useState(false);

  const masked = user.email ? user.email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + '•'.repeat(Math.min(b.length, 8)) + c) : '';

  const copyId = async () => {
    try { await navigator.clipboard.writeText(user.id); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };

  return (
    <div className={styles.panel}>
      <h2 className={styles.title}>My Account</h2>

      <section className={styles.hero} style={{ ['--hero-color' as string]: cls?.color || 'var(--veyra-gilt)' }}>
        <div
          className={styles.heroArt}
          style={cls ? { backgroundImage: `url(/art/classes/${cls.id}.webp)` } : undefined}
          aria-hidden
        />
        <div className={styles.heroBody}>
          <AvatarFrame frame={user.profileFrame || 'aura'} src={user.avatarUrl || undefined} letter={user.username.charAt(0).toUpperCase()} size={84} />
          <div className={styles.heroText}>
            <div className={styles.heroName}>{user.displayName || user.username}</div>
            <div className={styles.heroHandle}>@{user.username}</div>
            <div className={styles.heroMeta}>
              {cls ? <span className={styles.classChip}>{cls.name}</span> : <span className={styles.classChip}>No class yet</span>}
              <span>Level {level}</span>
            </div>
            <div className={styles.xpTrack} aria-label={`${progress}% to level ${level + 1}`}><span style={{ width: `${progress}%` }} /></div>
          </div>
          <button className={styles.primaryBtn} onClick={onEditProfile}><Pencil size={15} /> Edit profile</button>
        </div>
      </section>

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>Sign-in details</h3>
        <div className={styles.row}>
          <div>
            <div className={styles.rowLabel}>Username</div>
            <div className={styles.rowValue}>@{user.username}</div>
            <div className={styles.rowHint}>Friends add you with this. It is exact, so share it as written.</div>
          </div>
        </div>
        <div className={styles.row}>
          <div>
            <div className={styles.rowLabel}>Email</div>
            <div className={styles.rowValue}>{showEmail ? user.email : masked}</div>
          </div>
          <button className={styles.ghostBtn} onClick={() => setShowEmail(v => !v)}>{showEmail ? 'Hide' : 'Show'}</button>
        </div>
        <div className={styles.row}>
          <div>
            <div className={styles.rowLabel}>Account ID</div>
            <div className={`${styles.rowValue} ${styles.mono}`}>{user.id}</div>
          </div>
          <button className={styles.ghostBtn} onClick={copyId}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}</button>
        </div>
        <ChangePassword token={token} onToken={onToken} />
      </section>
    </div>
  );
}
