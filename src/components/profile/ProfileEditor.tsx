'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Trash2, Upload } from 'lucide-react';
import { getClass } from '@/lib/classes';
import { levelFromXp } from '@/lib/progression';
import { BANNER_PRESETS, EFFECTS, FRAMES, PROFILE_LIMITS, TITLES, isShopItem, isUnlocked, type Access, type Unlockable } from '@/lib/profileStyle';
import { resizeImageFile } from '@/lib/imageResize';
import ProfileCard, { AvatarFrame, type ProfileData } from './ProfileCard';
import styles from './ProfileEditor.module.css';

type DraftKey = 'displayName' | 'pronouns' | 'about' | 'customStatus' | 'accentColor' | 'accentColor2' |
  'profileFrame' | 'profileEffect' | 'profileTitle' | 'bannerPreset' | 'avatarUrl' | 'bannerUrl';
type Draft = Record<DraftKey, string>;

const KEYS: (keyof Draft)[] = ['displayName', 'pronouns', 'about', 'customStatus', 'accentColor', 'accentColor2', 'profileFrame', 'profileEffect', 'profileTitle', 'bannerPreset', 'avatarUrl', 'bannerUrl'];

const THEMES: { name: string; c1: string; c2: string }[] = [
  { name: 'Moonlit', c1: '#8b9cff', c2: '#1b1f45' },
  { name: 'Ember', c1: '#ff7a45', c2: '#3a0f12' },
  { name: 'Sakura', c1: '#ff9ccf', c2: '#3b1d3f' },
  { name: 'Tide', c1: '#3ad1c9', c2: '#06242c' },
  { name: 'Royal', c1: '#d9b56a', c2: '#2a1c48' },
  { name: 'Void', c1: '#b48cff', c2: '#0b0716' },
];

function toDraft(p: ProfileData): Draft {
  return {
    displayName: p.displayName || '',
    pronouns: p.pronouns || '',
    about: p.about || '',
    customStatus: p.customStatus || '',
    accentColor: p.accentColor || getClass(p.className)?.color || '#8b9cff',
    accentColor2: p.accentColor2 || '#1b1f45',
    profileFrame: p.profileFrame || 'aura',
    profileEffect: p.profileEffect || 'none',
    profileTitle: p.profileTitle || 'newcomer',
    bannerPreset: p.bannerPreset || 'class',
    avatarUrl: p.avatarUrl || '',
    bannerUrl: p.bannerUrl || '',
  };
}

export default function ProfileEditor({ profile, token, onSaved }: {
  profile: ProfileData;
  token: string;
  onSaved: (updated: ProfileData) => void;
}) {
  const [base, setBase] = useState<Draft>(() => toDraft(profile));
  const [draft, setDraft] = useState<Draft>(base);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // The profile passed in may be a cached copy; load the saved one once and use it if nothing was edited yet.
  const touched = useRef(false);
  const [loaded, setLoaded] = useState<ProfileData | null>(null);
  useEffect(() => {
    let gone = false;
    fetch('/api/profile', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => (r.ok ? r.json() : null))
      .then((fresh: ProfileData | null) => {
        if (gone || !fresh?.id || touched.current) return;
        const next = toDraft(fresh);
        setLoaded(fresh);
        setBase(next);
        setDraft(next);
      })
      .catch(() => {});
    return () => { gone = true; };
  }, [token]);
  const source = loaded || profile;

  const level = levelFromXp(source.xp || 0);
  const access: Access = { owned: source.ownedItems || [], premium: (source.badges || '').split(',').includes('ASCENDED') };
  // Shop items appear here once bought; level rewards always show, locked or not.
  const choices = (list: readonly Unlockable[]) => list.filter(i => !isShopItem(i) || isUnlocked(i, level, access));
  const cls = getClass(source.className);
  const dirty = KEYS.some(k => draft[k] !== base[k]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { touched.current = true; setDraft(d => ({ ...d, [k]: v })); setNotice(''); };

  const preview: ProfileData = useMemo(() => ({ ...source, ...draft }), [source, draft]);

  const upload = async (file: File | undefined, kind: 'avatar' | 'banner') => {
    if (!file) return;
    setError('');
    try {
      const url = kind === 'avatar' ? await resizeImageFile(file, 256, 256) : await resizeImageFile(file, 960, 384);
      const max = url.startsWith('data:image/gif') ? PROFILE_LIMITS.gifDataUrl : kind === 'avatar' ? PROFILE_LIMITS.avatarDataUrl : PROFILE_LIMITS.bannerDataUrl;
      if (url.length > max) throw new Error('That picture is too large. Try a smaller one.');
      set(kind === 'avatar' ? 'avatarUrl' : 'bannerUrl', url);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const save = async () => {
    setSaving(true);
    setError('');
    const body: Record<string, string | null> = {};
    for (const k of KEYS) if (draft[k] !== base[k]) body[k] = draft[k] || null;
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Save failed (${res.status})`);
      const next = toDraft(data);
      setBase(next);
      setDraft(next);
      setLoaded(data);
      touched.current = false;
      setNotice('Profile saved');
      onSaved(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const lockNote = (minLevel: number) => <span className={styles.lock}><Lock size={11} /> Level {minLevel}</span>;

  return (
    <div className={styles.editor}>
      <div className={styles.form}>
        <section className={styles.group}>
          <h3>Identity</h3>
          <label className={styles.field}>
            <span>Display name</span>
            <input value={draft.displayName} maxLength={PROFILE_LIMITS.displayName} placeholder={profile.username} onChange={e => set('displayName', e.target.value)} />
            <small>Shown instead of your username. Your username stays {profile.username}.</small>
          </label>
          <label className={styles.field}>
            <span>Pronouns</span>
            <input value={draft.pronouns} maxLength={PROFILE_LIMITS.pronouns} placeholder="Add your pronouns" onChange={e => set('pronouns', e.target.value)} />
          </label>
          <div className={styles.field}>
            <span>Title</span>
            <div className={styles.chips}>
              {choices(TITLES).map(t => {
                const open = isUnlocked(t, level, access);
                return (
                  <button key={t.id} type="button" disabled={!open} title={t.description}
                    className={`${styles.chip} ${draft.profileTitle === t.id ? styles.chipOn : ''}`}
                    onClick={() => set('profileTitle', t.id)}>
                    {t.name}{!open && lockNote(t.minLevel)}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className={styles.group}>
          <h3>Avatar</h3>
          <div className={styles.avatarRow}>
            <AvatarFrame frame={draft.profileFrame} src={draft.avatarUrl} letter={(draft.displayName || profile.username).charAt(0).toUpperCase()} size={76} />
            <div className={styles.buttons}>
              <label className={styles.primaryBtn}><Upload size={15} /> Upload picture
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={e => { upload(e.target.files?.[0], 'avatar'); e.target.value = ''; }} />
              </label>
              {draft.avatarUrl && <button type="button" className={styles.ghostBtn} onClick={() => set('avatarUrl', '')}><Trash2 size={14} /> Remove</button>}
              <small>PNG, JPG, WEBP or a GIF under 1.4 MB. Animated GIFs keep moving.</small>
            </div>
          </div>
          <div className={styles.field}>
            <span>Frame</span>
            <div className={styles.tiles}>
              {choices(FRAMES).map(f => {
                const open = isUnlocked(f, level, access);
                return (
                  <button key={f.id} type="button" disabled={!open} title={f.description}
                    className={`${styles.tile} ${draft.profileFrame === f.id ? styles.tileOn : ''}`}
                    onClick={() => set('profileFrame', f.id)}>
                    <AvatarFrame frame={f.id} src={draft.avatarUrl} letter={(draft.displayName || profile.username).charAt(0).toUpperCase()} size={44} />
                    <span>{f.name}</span>
                    {!open && lockNote(f.minLevel)}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className={styles.group}>
          <h3>Banner</h3>
          <div className={styles.buttons}>
            <label className={styles.primaryBtn}><Upload size={15} /> Upload banner
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={e => { upload(e.target.files?.[0], 'banner'); e.target.value = ''; }} />
            </label>
            {draft.bannerUrl && <button type="button" className={styles.ghostBtn} onClick={() => set('bannerUrl', '')}><Trash2 size={14} /> Remove upload</button>}
          </div>
          <div className={styles.banners}>
            {BANNER_PRESETS.map(b => {
              const bg = b.id === 'class'
                ? (cls ? `url(/art/classes/${cls.id}.webp)` : 'linear-gradient(135deg, #2a2f66, #141936)')
                : b.image ? `url(${b.image})` : `linear-gradient(135deg, ${draft.accentColor}, ${draft.accentColor2})`;
              const on = !draft.bannerUrl && draft.bannerPreset === b.id;
              return (
                <button key={b.id} type="button" className={`${styles.bannerTile} ${on ? styles.tileOn : ''}`}
                  style={{ backgroundImage: bg, backgroundPosition: b.id === 'class' ? 'center 18%' : 'center' }}
                  onClick={() => { set('bannerPreset', b.id); set('bannerUrl', ''); }}>
                  <span>{b.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className={styles.group}>
          <h3>Theme colours</h3>
          <div className={styles.colorRow}>
            <label className={styles.color}><input type="color" value={draft.accentColor} onChange={e => set('accentColor', e.target.value)} /><span>Primary</span></label>
            <label className={styles.color}><input type="color" value={draft.accentColor2} onChange={e => set('accentColor2', e.target.value)} /><span>Secondary</span></label>
            {cls && <button type="button" className={styles.ghostBtn} onClick={() => { set('accentColor', cls.color); set('accentColor2', '#1b1f45'); }}>Use {cls.name} colours</button>}
          </div>
          <div className={styles.themes}>
            {THEMES.map(t => (
              <button key={t.name} type="button" className={`${styles.theme} ${draft.accentColor === t.c1 && draft.accentColor2 === t.c2 ? styles.tileOn : ''}`}
                style={{ background: `linear-gradient(135deg, ${t.c1}, ${t.c2})` }}
                onClick={() => { set('accentColor', t.c1); set('accentColor2', t.c2); }}>
                {t.name}
              </button>
            ))}
          </div>
        </section>

        <section className={styles.group}>
          <h3>Card effect</h3>
          <div className={styles.chips}>
            {choices(EFFECTS).map(f => {
              const open = isUnlocked(f, level, access);
              return (
                <button key={f.id} type="button" disabled={!open} title={f.description}
                  className={`${styles.chip} ${draft.profileEffect === f.id ? styles.chipOn : ''}`}
                  onClick={() => set('profileEffect', f.id)}>
                  {f.name}{!open && lockNote(f.minLevel)}
                </button>
              );
            })}
          </div>
          <small className={styles.hint}>You are level {level}. Chat to earn XP and unlock more frames, effects and titles, or buy them with Shards in the Shop.</small>
        </section>

        <section className={styles.group}>
          <h3>About</h3>
          <label className={styles.field}>
            <span>Status <em>{draft.customStatus.length}/{PROFILE_LIMITS.status}</em></span>
            <input value={draft.customStatus} maxLength={PROFILE_LIMITS.status} placeholder="What are you up to?" onChange={e => set('customStatus', e.target.value)} />
          </label>
          <label className={styles.field}>
            <span>About me <em>{draft.about.length}/{PROFILE_LIMITS.about}</em></span>
            <textarea rows={5} value={draft.about} maxLength={PROFILE_LIMITS.about} placeholder="Tell people who you are" onChange={e => set('about', e.target.value)} />
            <small>Supports **bold**, *italic*, ||spoilers|| and links.</small>
          </label>
        </section>
      </div>

      <aside className={styles.previewCol}>
        <div className={styles.previewSticky}>
          <div className={styles.previewLabel}>Preview</div>
          <ProfileCard profile={preview} online variant="preview" />
        </div>
      </aside>

      {(dirty || error || notice) && (
        <div className={`${styles.saveBar} ${error ? styles.saveBarError : ''}`} role="status">
          <span>{error || (dirty ? 'You have unsaved changes.' : notice)}</span>
          {dirty && (
            <div className={styles.saveActions}>
              <button type="button" className={styles.ghostBtn} onClick={() => { setDraft(base); setError(''); }} disabled={saving}>Reset</button>
              <button type="button" className={styles.saveBtn} onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
