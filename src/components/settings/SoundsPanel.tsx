'use client';

import { useState } from 'react';
import { Play } from 'lucide-react';
import { SOUND_GROUPS, playSound, readSoundPrefs, saveSoundPrefs, type SoundName } from '@/lib/sfx';
import styles from './panels.module.css';

export default function SoundsPanel() {
  // Only rendered in the browser after the app loads.
  const [prefs, setPrefs] = useState(() => (typeof window === 'undefined' ? { volume: 0.7, off: {} as Partial<Record<SoundName, boolean>> } : readSoundPrefs()));

  const update = (next: typeof prefs) => { setPrefs(next); saveSoundPrefs(next); };
  const preview = (id: SoundName) => {
    playSound(id, { force: true });
  };

  return (
    <div className={styles.panel}>
      <h2 className={styles.title}>Sounds</h2>
      <section className={styles.card}>
        <h3 className={styles.cardTitle}>Volume</h3>
        <div className={styles.row}>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(prefs.volume * 100)}
            onChange={e => update({ ...prefs, volume: Number(e.target.value) / 100 })}
            onPointerUp={() => playSound('notification', { force: true })}
            className={styles.range}
            aria-label="Sound volume"
          />
          <span className={styles.rowValue} style={{ minWidth: 48, textAlign: 'right' }}>{Math.round(prefs.volume * 100)}%</span>
        </div>
      </section>
      {SOUND_GROUPS.map(group => (
        <section key={group.label} className={styles.card}>
          <h3 className={styles.cardTitle}>{group.label}</h3>
          {group.sounds.map(s => {
            const on = !prefs.off[s.id];
            return (
              <div key={s.id} className={styles.row}>
                <div className={styles.rowLabelBig}>{s.label}</div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <button className={styles.ghostBtn} onClick={() => preview(s.id)} aria-label={`Play ${s.label}`}><Play size={13} /> Play</button>
                  <button
                    role="switch"
                    aria-checked={on}
                    aria-label={s.label}
                    className={`${styles.switch} ${on ? styles.switchOn : ''}`}
                    onClick={() => update({ ...prefs, off: { ...prefs.off, [s.id]: on } })}
                  >
                    <span />
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
