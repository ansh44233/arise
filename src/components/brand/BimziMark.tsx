/**
 * The Bimzi mark: a "B" made of two speech bubbles, the lower one with a tail.
 * `animate` plays the opening build: construction lines draw, the outline traces, the shape fills.
 */
import styles from './BimziMark.module.css';

// One geometry for outline, fill and guides, in a 120 x 120 box.
const UPPER = 'M30 14 H60 A23 23 0 0 1 60 60 H30 Z';
const LOWER = 'M30 56 H66 A25 25 0 0 1 66 106 H44 L24 118 L30 104 Z';
const HOLES = 'M45 28 H58 A9 9 0 0 1 58 46 H45 Z M45 70 H64 A11 11 0 0 1 64 92 H45 Z';

export default function BimziMark({ size = 120, animate = false, className = '' }: { size?: number; animate?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={`${styles.mark} ${animate ? styles.animate : ''} ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="bz-up" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#e6e9f5" />
          <stop offset="1" stopColor="#8d93a8" />
        </linearGradient>
        <linearGradient id="bz-low" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#d7dbea" />
          <stop offset="1" stopColor="#6f7590" />
        </linearGradient>
      </defs>
      {animate && (
        <g className={styles.guides}>
          <circle cx="60" cy="60" r="56" pathLength={1} />
          <circle cx="60" cy="37" r="23" pathLength={1} />
          <circle cx="66" cy="81" r="25" pathLength={1} />
          <line x1="4" y1="14" x2="116" y2="14" pathLength={1} />
          <line x1="4" y1="58" x2="116" y2="58" pathLength={1} />
          <line x1="4" y1="106" x2="116" y2="106" pathLength={1} />
          <line x1="30" y1="4" x2="30" y2="116" pathLength={1} />
          <line x1="91" y1="4" x2="91" y2="116" pathLength={1} />
          <text x="86" y="30">R23</text>
          <text x="94" y="96">R25</text>
        </g>
      )}
      <g className={styles.fill}>
        <path d={`${UPPER} ${HOLES.split(' M')[0]}`} fill="url(#bz-up)" fillRule="evenodd" />
        <path d={`${LOWER} M${HOLES.split(' M')[1]}`} fill="url(#bz-low)" fillRule="evenodd" />
      </g>
      {animate && (
        <g className={styles.outline}>
          <path d={UPPER} pathLength={1} />
          <path d={LOWER} pathLength={1} />
          <path d={HOLES} pathLength={1} />
        </g>
      )}
    </svg>
  );
}
