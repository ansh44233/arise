'use client';

import { useEffect, useId, useState } from 'react';
import type { ClassId } from '@/lib/classes';
import styles from './ClassCharacter.module.css';

/**
 * Animated 2D character for a class. Drawn in SVG so it ships with no image files.
 * Drop a professional illustration at public/art/classes/<id>.webp and it is used instead.
 */
/** `fill`: when pro art exists, stretch it over the nearest positioned parent (used by the class cards). */
export default function ClassCharacter({ id, size = 180, active = false, fill = false }: { id: ClassId; size?: number; active?: boolean; fill?: boolean }) {
  const [art, setArt] = useState<string | null>(null);
  const p = useId().replace(/:/g, '') + '-';

  useEffect(() => {
    let alive = true;
    // First file found wins: webp, then png, then jpg.
    const tryNext = (exts: string[]) => {
      if (!exts.length) return;
      const src = `/art/classes/${id}.${exts[0]}`;
      const img = new Image();
      img.onload = () => { if (alive) setArt(src); };
      img.onerror = () => { if (alive) tryNext(exts.slice(1)); };
      img.src = src;
    };
    tryNext(['webp', 'png', 'jpg']);
    return () => { alive = false; };
  }, [id]);

  const cls = `${styles.char} ${active ? styles.active : ''}`;
  if (art) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={art} alt="" width={size} height={size * 1.3} className={`${cls} ${fill ? styles.artFill : styles.artImage}`} />;
  }
  const Art = ART[id];
  return (
    <svg viewBox="0 0 200 260" width={size} height={size * 1.3} className={cls} aria-hidden="true">
      <Art p={p} />
    </svg>
  );
}

function Eyes({ p, color, y = 96, gap = 13, glow = false }: { p: string; color: string; y?: number; gap?: number; glow?: boolean }) {
  return (
    <g className={styles.blink} style={{ transformOrigin: `100px ${y}px` }}>
      <ellipse cx={100 - gap} cy={y} rx="4.2" ry="5.2" fill={color} filter={glow ? `url(#${p}glow)` : undefined} />
      <ellipse cx={100 + gap} cy={y} rx="4.2" ry="5.2" fill={color} filter={glow ? `url(#${p}glow)` : undefined} />
      {!glow && <><circle cx={101.5 - gap} cy={y - 2} r="1.4" fill="#fff" /><circle cx={101.5 + gap} cy={y - 2} r="1.4" fill="#fff" /></>}
    </g>
  );
}

function Defs({ p, a, b, aura }: { p: string; a: string; b: string; aura: string }) {
  return (
    <defs>
      <linearGradient id={`${p}cloak`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={a} />
        <stop offset="1" stopColor={b} />
      </linearGradient>
      <radialGradient id={`${p}aura`} cx="0.5" cy="0.55" r="0.5">
        <stop offset="0" stopColor={aura} stopOpacity="0.55" />
        <stop offset="1" stopColor={aura} stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${p}skin`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffe2c8" />
        <stop offset="1" stopColor="#f0bf9a" />
      </linearGradient>
      <filter id={`${p}glow`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.5" result="b" />
        <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
  );
}

function Aura({ p }: { p: string }) {
  return <ellipse className={styles.aura} cx="100" cy="150" rx="95" ry="110" fill={`url(#${p}aura)`} />;
}

function Shadow() {
  return <ellipse cx="100" cy="248" rx="52" ry="7" fill="rgba(0,0,0,0.45)" className={styles.shadow} />;
}

function Elf({ p }: { p: string }) {
  return (
    <>
      <Defs p={p} a="#2f8a5b" b="#123b27" aura="#7ee0a1" />
      <Aura p={p} /><Shadow />
      <g className={styles.float}>
        <g className={styles.breathe}>
          <path d="M100 128 C70 130 58 160 52 244 L148 244 C142 160 130 130 100 128 Z" fill={`url(#${p}cloak)`} />
          <path d="M100 132 L86 244 M100 132 L114 244" stroke="#7ee0a1" strokeOpacity="0.35" strokeWidth="2" />
          <path d="M82 150 Q100 162 118 150" stroke="#d6f5e0" strokeWidth="3" fill="none" />
        </g>
        <g className={styles.sway}>
          <path d="M64 92 C60 40 140 40 136 92 C140 140 150 170 140 190 C128 160 124 128 124 112 L76 112 C76 128 72 160 60 190 C50 170 60 140 64 92 Z" fill="#e8f4c8" />
        </g>
        <g className={styles.head}>
          <path d="M68 90 L40 70 L70 104 Z" fill={`url(#${p}skin)`} />
          <path d="M132 90 L160 70 L130 104 Z" fill={`url(#${p}skin)`} />
          <circle cx="100" cy="95" r="33" fill={`url(#${p}skin)`} />
          <path d="M66 88 C70 56 130 56 134 88 C124 74 112 70 100 76 C88 70 76 74 66 88 Z" fill="#f2f8d8" />
          <path d="M72 70 Q100 56 128 70" stroke="#7ee0a1" strokeWidth="3" fill="none" />
          <path d="M100 58 C94 50 96 44 100 40 C104 44 106 50 100 58 Z" fill="#7ee0a1" filter={`url(#${p}glow)`} />
          <Eyes p={p} color="#1d6b45" />
          <path d="M94 112 Q100 116 106 112" stroke="#b06b5a" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      </g>
      <g className={styles.particles} fill="#b6f5cd">
        <path d="M30 120 q6 -8 12 0 q-6 8 -12 0" /><path d="M165 80 q6 -8 12 0 q-6 8 -12 0" /><path d="M150 200 q6 -8 12 0 q-6 8 -12 0" />
      </g>
    </>
  );
}

function Spriggan({ p }: { p: string }) {
  return (
    <>
      <Defs p={p} a="#7a5a32" b="#3a2612" aura="#c9a36b" />
      <Aura p={p} /><Shadow />
      <g className={styles.float}>
        <g className={styles.breathe}>
          <path d="M100 126 C66 128 56 170 58 244 L142 244 C144 170 134 128 100 126 Z" fill={`url(#${p}cloak)`} />
          <path d="M72 170 Q86 160 96 176 M104 196 Q118 186 130 200 M70 214 Q84 206 92 222" stroke="#2b1a0b" strokeWidth="3" fill="none" />
          <path d="M60 140 C70 128 84 132 88 140 C80 146 68 148 60 140 Z M140 140 C130 128 116 132 112 140 C120 146 132 148 140 140 Z" fill="#6fae4a" />
        </g>
        <g className={styles.head}>
          <g className={styles.sway}>
            <path d="M78 70 L60 30 M66 46 L48 40 M70 56 L54 60 M122 70 L140 30 M134 46 L152 40 M130 56 L146 60" stroke="#5b3d1c" strokeWidth="6" strokeLinecap="round" />
            <circle cx="60" cy="30" r="5" fill="#8fd36a" /><circle cx="140" cy="30" r="5" fill="#8fd36a" /><circle cx="48" cy="40" r="4" fill="#ffd36a" />
          </g>
          <path d="M66 96 C66 60 134 60 134 96 C134 124 118 132 100 132 C82 132 66 124 66 96 Z" fill="#8a6339" />
          <path d="M72 84 Q100 70 128 84" stroke="#5b3d1c" strokeWidth="3" fill="none" />
          <path d="M70 72 C80 58 120 58 130 72 C118 66 82 66 70 72 Z" fill="#6fae4a" />
          <Eyes p={p} color="#ffe27a" glow />
          <path d="M92 116 L108 116" stroke="#3a2612" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
      <g className={styles.particles} fill="#ffd36a"><circle cx="36" cy="150" r="3" /><circle cx="168" cy="110" r="2.5" /><circle cx="160" cy="210" r="3" /></g>
    </>
  );
}

function Dragonkin({ p }: { p: string }) {
  return (
    <>
      <Defs p={p} a="#b8401a" b="#4a1407" aura="#ff8a3d" />
      <Aura p={p} /><Shadow />
      <g className={styles.float}>
        <g className={styles.wings}>
          <path d="M84 140 C40 100 10 110 6 150 C24 140 34 150 30 170 C46 156 58 166 56 186 C66 170 76 160 84 160 Z" fill="#7a2410" />
          <path d="M116 140 C160 100 190 110 194 150 C176 140 166 150 170 170 C154 156 142 166 144 186 C134 170 124 160 116 160 Z" fill="#7a2410" />
        </g>
        <path className={styles.tail} d="M130 230 C170 236 186 210 176 190 C190 214 170 240 130 242 Z" fill="#9a3014" />
        <g className={styles.breathe}>
          <path d="M100 128 C70 130 62 170 60 244 L140 244 C138 170 130 130 100 128 Z" fill={`url(#${p}cloak)`} />
          <path d="M84 150 L100 160 L116 150 L100 200 Z" fill="#ffb36b" opacity="0.6" />
          <path d="M72 176 l6 -4 l6 4 l-6 4 Z M116 176 l6 -4 l6 4 l-6 4 Z M90 210 l6 -4 l6 4 l-6 4 Z" fill="#ff8a3d" opacity="0.7" />
        </g>
        <g className={styles.head}>
          <path d="M76 74 C66 50 58 40 46 36 C62 48 64 62 70 82 Z" fill="#2a1410" />
          <path d="M124 74 C134 50 142 40 154 36 C138 48 136 62 130 82 Z" fill="#2a1410" />
          <circle cx="100" cy="95" r="33" fill={`url(#${p}skin)`} />
          <path d="M67 92 C64 58 136 58 133 92 C126 74 110 68 100 72 C88 66 74 74 67 92 Z" fill="#3a120a" />
          <path d="M74 108 l5 -3 l5 3 M116 108 l5 -3 l5 3" stroke="#ff8a3d" strokeWidth="2" fill="none" />
          <Eyes p={p} color="#ff7a1a" glow />
          <path d="M93 114 Q100 119 107 114" stroke="#8a3a2a" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      </g>
      <g className={styles.embers} fill="#ffb36b"><circle cx="50" cy="210" r="3" /><circle cx="150" cy="200" r="2.5" /><circle cx="100" cy="230" r="2" /><circle cx="70" cy="120" r="2" /></g>
    </>
  );
}

function Shade({ p }: { p: string }) {
  return (
    <>
      <Defs p={p} a="#3b2a78" b="#0c0820" aura="#a78bfa" />
      <Aura p={p} /><Shadow />
      <g className={styles.float}>
        <g className={styles.breathe}>
          <path d="M100 44 C52 44 48 120 54 160 C46 200 40 230 36 246 C56 236 64 248 80 240 C92 250 108 250 120 240 C136 248 144 236 164 246 C160 230 154 200 146 160 C152 120 148 44 100 44 Z" fill={`url(#${p}cloak)`} />
          <path d="M100 52 C70 52 66 92 70 124 C80 132 120 132 130 124 C134 92 130 52 100 52 Z" fill="#05030c" />
          <path d="M70 150 Q100 170 130 150" stroke="#a78bfa" strokeOpacity="0.5" strokeWidth="2" fill="none" />
        </g>
        <g className={styles.head}>
          <Eyes p={p} color="#d8ccff" y={100} gap={14} glow />
        </g>
      </g>
      <g className={styles.smoke} fill="#a78bfa" opacity="0.35">
        <circle cx="44" cy="236" r="10" /><circle cx="160" cy="232" r="12" /><circle cx="100" cy="246" r="9" />
      </g>
    </>
  );
}

function Dwarf({ p }: { p: string }) {
  return (
    <>
      <Defs p={p} a="#8a6a1c" b="#3a2a08" aura="#f5c542" />
      <Aura p={p} /><Shadow />
      <g className={styles.float}>
        <g className={styles.hammer}>
          <rect x="146" y="120" width="8" height="110" rx="3" fill="#6b4a22" />
          <rect x="128" y="104" width="44" height="28" rx="5" fill="#8d96a3" />
          <rect x="128" y="104" width="44" height="8" rx="4" fill="#c7cfd9" />
        </g>
        <g className={styles.breathe}>
          <path d="M100 136 C62 136 52 176 54 244 L146 244 C148 176 138 136 100 136 Z" fill={`url(#${p}cloak)`} />
          <rect x="56" y="196" width="88" height="12" fill="#3a2a08" />
          <rect x="92" y="194" width="16" height="16" rx="3" fill="#f5c542" />
        </g>
        <g className={styles.head}>
          <circle cx="100" cy="104" r="32" fill={`url(#${p}skin)`} />
          <path d="M66 104 C64 74 136 74 134 104 L134 92 C130 62 70 62 66 92 Z" fill="#9aa3ad" />
          <path d="M64 96 L136 96 L134 104 L66 104 Z" fill="#c7cfd9" />
          <path d="M96 64 L100 50 L104 64 Z" fill="#f5c542" />
          <path className={styles.beard} d="M70 112 C70 150 84 176 100 182 C116 176 130 150 130 112 C120 124 110 120 100 124 C90 120 80 124 70 112 Z" fill="#c0612b" />
          <path d="M88 118 Q100 112 112 118" stroke="#8a3f18" strokeWidth="4" fill="none" strokeLinecap="round" />
          <Eyes p={p} color="#3a2412" y={104} gap={12} />
        </g>
      </g>
      <g className={styles.particles} fill="#ffd977"><path d="M40 150 l3 -7 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 Z" /><path d="M170 80 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 Z" /></g>
    </>
  );
}

function Siren({ p }: { p: string }) {
  return (
    <>
      <Defs p={p} a="#1d7aa6" b="#08283a" aura="#4fc3f7" />
      <Aura p={p} /><Shadow />
      <g className={styles.float}>
        <g className={styles.sway}>
          <path d="M66 90 C56 40 144 40 134 90 C150 130 160 180 150 220 C140 190 132 170 128 140 L72 140 C68 170 60 190 50 220 C40 180 50 130 66 90 Z" fill="#2fa9d8" />
          <path d="M56 150 C48 180 52 200 50 220 M144 150 C152 180 148 200 150 220" stroke="#9fe3ff" strokeWidth="2" fill="none" opacity="0.6" />
        </g>
        <g className={styles.breathe}>
          <path d="M100 128 C72 130 62 170 64 244 L136 244 C138 170 128 130 100 128 Z" fill={`url(#${p}cloak)`} />
          <path d="M76 150 Q100 166 124 150" stroke="#ffe7c2" strokeWidth="3" fill="none" />
          <path d="M100 160 l-7 8 l7 8 l7 -8 Z" fill="#ffd2e6" />
          <path d="M66 200 Q82 192 98 200 T130 200 M66 222 Q82 214 98 222 T130 222" stroke="#4fc3f7" strokeWidth="2" fill="none" opacity="0.6" />
        </g>
        <g className={styles.head}>
          <path d="M68 96 C56 86 52 74 54 66 C62 76 68 84 74 90 Z M132 96 C144 86 148 74 146 66 C138 76 132 84 126 90 Z" fill="#4fc3f7" />
          <circle cx="100" cy="95" r="33" fill={`url(#${p}skin)`} />
          <path d="M66 92 C64 56 136 56 134 92 C126 70 112 66 100 72 C88 66 74 70 66 92 Z" fill="#2fa9d8" />
          <circle cx="84" cy="70" r="4" fill="#ffd2e6" /><circle cx="92" cy="66" r="3" fill="#fff" />
          <Eyes p={p} color="#0f5f86" />
          <ellipse cx="100" cy="115" rx="5" ry="3.5" fill="#c4607a" className={styles.sing} />
        </g>
      </g>
      <g className={styles.notes} fill="#bfefff">
        <path d="M150 80 v-18 l10 -3 v18 M150 80 a4 3 0 1 1 -1 -1" stroke="#bfefff" strokeWidth="2" fill="none" />
        <path d="M40 120 v-14 l8 -2 v14 M40 120 a3 2.4 0 1 1 -1 -1" stroke="#bfefff" strokeWidth="2" fill="none" />
      </g>
    </>
  );
}

const ART: Record<ClassId, (props: { p: string }) => React.ReactElement> = {
  elf: Elf,
  spriggan: Spriggan,
  dragonkin: Dragonkin,
  shade: Shade,
  dwarf: Dwarf,
  siren: Siren,
};
