'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import BimziMark from '@/components/brand/BimziMark';
import styles from './OpeningScreen.module.css';

const TIPS = [
  'Tip: press Esc to close settings and dialogs.',
  'Tip: right-click someone in voice to change their volume.',
  'Tip: open your realm name at the top to invite friends.',
  'Tip: claim your daily Shards in the Shop.',
  'Tip: you earn XP just by talking with your crew.',
  'Tip: Go Live shares your screen at up to 1080p and 60 fps.',
];

/**
 * Opening: construction lines draw the Bimzi mark, the outline traces and fills,
 * then the name builds letter by letter on its baseline.
 */
export default function OpeningScreen() {
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  return (
    <motion.div
      className={styles.screen}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      role="status"
      aria-label="Bimzi is opening"
    >
      <div className={styles.stage}>
        <BimziMark size={148} animate />
        <div className={styles.wordWrap} aria-hidden>
          <span className={styles.baseline} />
          <span className={styles.capline} />
          <div className={styles.word}>
            {'BIMZI'.split('').map((ch, i) => (
              <span key={i} style={{ ['--d' as string]: `${1500 + i * 90}ms` }}>{ch}</span>
            ))}
          </div>
        </div>
      </div>
      <p className={styles.tip}>{tip}</p>
    </motion.div>
  );
}
