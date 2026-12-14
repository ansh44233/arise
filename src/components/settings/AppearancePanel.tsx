'use client';

import { useState } from 'react';
import styles from './panels.module.css';

const TEXT_SIZES = [
  { id: 'small', label: 'Small', px: 14 },
  { id: 'normal', label: 'Normal', px: 16 },
  { id: 'large', label: 'Large', px: 18 },
] as const;
type TextSize = typeof TEXT_SIZES[number]['id'];

const KEY = 'arise.appearance';

interface Appearance { textSize: TextSize; reduceMotion: boolean }

function read(): Appearance {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      textSize: TEXT_SIZES.some(t => t.id === v.textSize) ? v.textSize : 'normal',
      reduceMotion: Boolean(v.reduceMotion),
    };
  } catch {
    return { textSize: 'normal', reduceMotion: false };
  }
}

/** Applies saved appearance to the page. Called once on app load and on every change. */
export function applyAppearance(a: Appearance = read()) {
  const root = document.documentElement;
  root.style.fontSize = `${TEXT_SIZES.find(t => t.id === a.textSize)?.px ?? 16}px`;
  if (a.reduceMotion) root.dataset.reduceMotion = 'true';
  else delete root.dataset.reduceMotion;
}

export default function AppearancePanel() {
  // Only rendered after the app has loaded in the browser, so localStorage is available.
  const [state, setState] = useState<Appearance>(() => (typeof window === 'undefined' ? { textSize: 'normal', reduceMotion: false } : read()));

  const update = (patch: Partial<Appearance>) => {
    const next = { ...state, ...patch };
    setState(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    applyAppearance(next);
  };

  return (
    <div className={styles.panel}>
      <h2 className={styles.title}>Appearance</h2>
      <section className={styles.card}>
        <h3 className={styles.cardTitle}>Text size</h3>
        <p className={styles.cardHint}>Changes the size of all text in Bimzi on this device.</p>
        <div className={styles.segment} role="radiogroup" aria-label="Text size">
          {TEXT_SIZES.map(t => (
            <button
              key={t.id}
              role="radio"
              aria-checked={state.textSize === t.id}
              className={`${styles.segmentBtn} ${state.textSize === t.id ? styles.segmentOn : ''}`}
              onClick={() => update({ textSize: t.id })}
              style={{ fontSize: t.px - 2 }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>
      <section className={styles.card}>
        <div className={styles.row}>
          <div>
            <div className={styles.rowLabel}>Reduce animations</div>
            <div className={styles.rowHint}>Turns off sparkles, glows and moving backgrounds.</div>
          </div>
          <button
            role="switch"
            aria-checked={state.reduceMotion}
            className={`${styles.switch} ${state.reduceMotion ? styles.switchOn : ''}`}
            onClick={() => update({ reduceMotion: !state.reduceMotion })}
          >
            <span />
          </button>
        </div>
      </section>
    </div>
  );
}
