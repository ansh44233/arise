'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import { CLASSES } from '@/lib/classes';
import styles from './OpeningScreen.module.css';

const TIPS = [
  'Tip: press Esc to close settings and dialogs.',
  'Tip: right-click someone in voice to change their volume.',
  'Tip: open your realm name at the top to invite friends.',
  'Tip: Settings, Sounds lets you pick which sounds play.',
  'Tip: you earn XP just by talking with your crew.',
  'Tip: Go Live shares your screen at up to 1080p and 60 fps.',
];

/** Six shards (one per species) fly in and lock into the Veyra crystal, then the scene opens. */
export default function OpeningScreen() {
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  return (
    <motion.div
      className={styles.screen}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.08, filter: 'blur(6px)' }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      role="status"
      aria-label="Arise is opening"
    >
      <div className={styles.sky} aria-hidden />
      <div className={styles.crystalWrap} aria-hidden>
        <svg viewBox="-60 -60 120 120" className={styles.crystal}>
          <defs>
            <radialGradient id="op-core" cx="0" cy="0" r="0.6">
              <stop offset="0" stopColor="#fff7e0" />
              <stop offset="0.5" stopColor="#d9b56a" stopOpacity="0.7" />
              <stop offset="1" stopColor="#d9b56a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle r="52" className={styles.ring} />
          <circle r="44" className={styles.ringInner} />
          {CLASSES.map((c, i) => {
            const a = (i * 60 - 90) * (Math.PI / 180);
            const b = ((i + 1) * 60 - 90) * (Math.PI / 180);
            const R = 30;
            const pts = `0,0 ${(Math.cos(a) * R).toFixed(2)},${(Math.sin(a) * R).toFixed(2)} ${(Math.cos(b) * R).toFixed(2)},${(Math.sin(b) * R).toFixed(2)}`;
            const mid = (a + b) / 2;
            return (
              <polygon
                key={c.id}
                points={pts}
                className={styles.shard}
                style={{
                  fill: c.color,
                  ['--dx' as string]: `${(Math.cos(mid) * 90).toFixed(1)}px`,
                  ['--dy' as string]: `${(Math.sin(mid) * 90).toFixed(1)}px`,
                  ['--d' as string]: `${i * 70}ms`,
                }}
              />
            );
          })}
          <circle r="16" fill="url(#op-core)" className={styles.core} />
        </svg>
      </div>
      <div className={styles.word} aria-hidden>
        {'ARISE'.split('').map((ch, i) => <span key={i} style={{ ['--d' as string]: `${700 + i * 60}ms` }}>{ch}</span>)}
      </div>
      <p className={styles.tip}>{tip}</p>
    </motion.div>
  );
}
