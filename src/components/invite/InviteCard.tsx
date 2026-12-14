'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import styles from './invite.module.css';

export interface InvitePreview { code: string; serverId: string; name: string; imageUrl?: string | null; members: number; online: number }

/** Where a signed-out visitor's invite waits until they have logged in or signed up. */
export const PENDING_INVITE_KEY = 'bimzi.pendingInvite';
/** The realm the app should open on its next load. */
export const OPEN_REALM_KEY = 'bimzi.openRealm';

const noSubscribe = () => () => {};
const plural = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : one + 's'}`;

/** Joins with a code. Returns the realm id, or an error sentence. */
export async function acceptInvite(code: string, token: string): Promise<{ serverId: string } | { error: string }> {
  try {
    const res = await fetch('/api/servers/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ inviteCode: code }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.id) return { serverId: data.id };
    if (res.status === 401) return { error: 'Log in again to join.' };
    return { error: data.error || 'Could not join. Try again.' };
  } catch {
    return { error: 'No connection. Try again.' };
  }
}

function RealmIcon({ preview, size }: { preview: InvitePreview; size: 'lg' | 'sm' }) {
  return (
    <div className={size === 'lg' ? styles.iconLg : styles.iconSm} aria-hidden>
      {preview.imageUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={preview.imageUrl} alt="" />
        : preview.name.slice(0, 1).toUpperCase()}
    </div>
  );
}

function Counts({ preview }: { preview: InvitePreview }) {
  return (
    <div className={styles.counts}>
      <span><i className={styles.dotOnline} />{plural(preview.online, 'Online').replace('Onlines', 'Online')}</span>
      <span><i className={styles.dotMembers} />{plural(preview.members, 'Member')}</span>
    </div>
  );
}

/** The full-page card behind an invite link. */
export function InvitePage({ code, initial }: { code: string; initial: InvitePreview | null }) {
  const router = useRouter();
  const [preview] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initial ? '' : 'This invite has expired or the realm is gone.');
  // Null while rendering on the server; the browser knows whether a login is stored.
  const signedIn = useSyncExternalStore(noSubscribe, () => Boolean(localStorage.getItem('token')), () => null);

  const accept = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      localStorage.setItem(PENDING_INVITE_KEY, code);
      router.push('/login');
      return;
    }
    setBusy(true);
    setError('');
    const result = await acceptInvite(code, token);
    if ('error' in result) { setError(result.error); setBusy(false); return; }
    localStorage.setItem(OPEN_REALM_KEY, result.serverId);
    router.push('/app');
  };
  const register = () => { localStorage.setItem(PENDING_INVITE_KEY, code); router.push('/register'); };

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        {preview ? (
          <>
            <RealmIcon preview={preview} size="lg" />
            <p className={styles.kicker}>You have been invited to join</p>
            <h1 className={styles.title}>{preview.name}</h1>
            <Counts preview={preview} />
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button type="button" className={styles.accept} onClick={accept} disabled={busy || signedIn === null}>
              {busy ? 'Joining…' : signedIn === false ? 'Log in to accept' : 'Accept invite'}
            </button>
            {signedIn === false && (
              <button type="button" className={styles.secondary} onClick={register}>New to Bimzi? Create an account</button>
            )}
          </>
        ) : (
          <>
            <p className={styles.kicker}>Invite not found</p>
            <h1 className={styles.title}>This link does not work</h1>
            <p className={styles.error}>{error}</p>
            <button type="button" className={styles.accept} onClick={() => router.push('/app')}>Open Bimzi</button>
          </>
        )}
      </div>
    </main>
  );
}

/** The card shown in chat when someone posts an invite link, like a Discord invite embed. */
export function InviteEmbed({ code, onJoined }: { code: string; onJoined?: (serverId: string) => void }) {
  const [preview, setPreview] = useState<InvitePreview | null | 'gone'>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'joined'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    fetch(`/api/invites/${encodeURIComponent(code)}`)
      .then(r => (r.ok ? r.json() : 'gone'))
      .then(d => { if (live) setPreview(d === 'gone' ? 'gone' : d as InvitePreview); })
      .catch(() => { if (live) setPreview('gone'); });
    return () => { live = false; };
  }, [code]);

  if (!preview) return <div className={styles.embed} aria-busy="true"><p className={styles.embedKicker}>Loading invite…</p></div>;
  if (preview === 'gone') {
    return (
      <div className={styles.embed}>
        <p className={styles.embedKicker}>You received an invite, but…</p>
        <p className={styles.embedGone}>This invite has expired or the realm is gone.</p>
      </div>
    );
  }
  const join = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    setState('busy');
    setError('');
    const result = await acceptInvite(code, token);
    if ('error' in result) { setError(result.error); setState('idle'); return; }
    setState('joined');
    onJoined?.(result.serverId);
  };
  return (
    <div className={styles.embed}>
      <p className={styles.embedKicker}>You have been invited to join a realm</p>
      <div className={styles.embedRow}>
        <RealmIcon preview={preview} size="sm" />
        <div className={styles.embedText}>
          <strong>{preview.name}</strong>
          <Counts preview={preview} />
        </div>
        <button type="button" className={styles.embedJoin} onClick={join} disabled={state !== 'idle'}>
          {state === 'busy' ? 'Joining…' : state === 'joined' ? 'Joined' : 'Join'}
        </button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );
}
