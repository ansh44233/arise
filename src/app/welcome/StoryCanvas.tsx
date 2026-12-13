'use client';

import { useEffect, useRef } from 'react';
import { CLASSES } from '@/lib/classes';

interface Props {
  /** Scene index 0..5, or 6 for the class-select backdrop. */
  scene: number;
}

interface Star { x: number; y: number; r: number; tw: number; }
interface Shard { angle: number; speed: number; spin: number; size: number; color: string; }

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const rand = seeded(7);
const STARS: Star[] = Array.from({ length: 220 }, () => ({ x: rand(), y: rand(), r: rand() * 1.4 + 0.2, tw: rand() * Math.PI * 2 }));
const SHARDS: Shard[] = Array.from({ length: 36 }, (_, i) => ({
  angle: (i / 36) * Math.PI * 2 + rand() * 0.3,
  speed: 0.25 + rand() * 0.55,
  spin: (rand() - 0.5) * 6,
  size: 4 + rand() * 9,
  color: CLASSES[i % CLASSES.length].color,
}));
/** Where the six shards land / where the six fires burn, as fractions of the screen. */
const CAMPS = [
  { x: 0.14, y: 0.72 }, { x: 0.3, y: 0.6 }, { x: 0.47, y: 0.76 },
  { x: 0.62, y: 0.58 }, { x: 0.78, y: 0.7 }, { x: 0.9, y: 0.6 },
];

export default function StoryCanvas({ scene }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef(scene);
  const sceneStartRef = useRef(0);

  useEffect(() => {
    sceneRef.current = scene;
    sceneStartRef.current = performance.now();
  }, [scene]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let w = 0;
    let h = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    const fire = (x: number, y: number, now: number, strength: number, color: string) => {
      const flick = 0.75 + 0.25 * Math.sin(now / 90 + x) * Math.sin(now / 53 + y);
      glow(x, y, 70 * strength * flick, color, 0.55);
      glow(x, y - 4, 16 * strength * flick, '#fff3d6', 0.9);
    };

    const horizon = (now: number) => {
      const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
      g.addColorStop(0, 'rgba(10,12,30,0)');
      g.addColorStop(1, 'rgba(4,5,12,0.95)');
      ctx.fillStyle = g;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
      // Distant hills.
      ctx.fillStyle = '#05060f';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 20) {
        const y = h * 0.8 + Math.sin(x / 140 + now / 40000) * 18 + Math.sin(x / 47) * 7;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.fill();
    };

    const figure = (x: number, y: number, s: number) => {
      ctx.fillStyle = '#020208';
      ctx.beginPath();
      ctx.moveTo(x, y - 90 * s);
      ctx.quadraticCurveTo(x + 26 * s, y - 88 * s, x + 24 * s, y - 55 * s);
      ctx.quadraticCurveTo(x + 40 * s, y - 10 * s, x + 34 * s, y);
      ctx.lineTo(x - 34 * s, y);
      ctx.quadraticCurveTo(x - 40 * s, y - 10 * s, x - 24 * s, y - 55 * s);
      ctx.quadraticCurveTo(x - 26 * s, y - 88 * s, x, y - 90 * s);
      ctx.fill();
    };

    const draw = (now: number) => {
      const sc = sceneRef.current;
      const t = (now - sceneStartRef.current) / 1000;
      const cx = w / 2;
      const cy = h * 0.38;

      // Sky.
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      const warm = sc >= 4 ? Math.min(1, (sc - 4) * 0.5 + t * 0.08) : 0;
      sky.addColorStop(0, '#03040c');
      sky.addColorStop(0.6, `rgb(${12 + warm * 20}, ${14 + warm * 10}, ${38 + warm * 30})`);
      sky.addColorStop(1, '#06060e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      for (const s of STARS) {
        const a = 0.35 + 0.35 * Math.sin(now / 900 + s.tw);
        ctx.globalAlpha = sc === 3 ? a * 0.5 : a;
        ctx.fillStyle = '#dfe6ff';
        ctx.fillRect(s.x * w, s.y * h * 0.75, s.r, s.r);
      }
      ctx.globalAlpha = 1;

      if (sc === 0) {
        const pulse = 1 + 0.08 * Math.sin(now / 600);
        const grow = Math.min(1, t / 2.5);
        glow(cx, cy, 260 * pulse * grow, 'rgba(160,190,255,0.9)', 0.55);
        glow(cx, cy, 60 * pulse * grow, '#ffffff', 1);
        for (let i = 0; i < 3; i++) {
          const r = ((t * 60 + i * 120) % 360);
          ctx.strokeStyle = `rgba(190,210,255,${0.35 * (1 - r / 360)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      if (sc === 1) {
        const flash = Math.max(0, 1 - t * 1.5);
        if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.85})`; ctx.fillRect(0, 0, w, h); }
        glow(cx, cy, 120 * Math.max(0, 1 - t / 3), '#ffffff', 0.8);
        const dist = Math.min(w, h) * 0.9;
        for (const s of SHARDS) {
          const d = (1 - Math.exp(-t * s.speed * 1.6)) * dist * s.speed * 1.4;
          const x = cx + Math.cos(s.angle) * d;
          const y = cy + Math.sin(s.angle) * d;
          // Trail.
          ctx.strokeStyle = s.color;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(s.angle) * d * 0.6, cy + Math.sin(s.angle) * d * 0.6);
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(t * s.spin);
          ctx.fillStyle = s.color;
          ctx.shadowColor = s.color;
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.moveTo(0, -s.size);
          ctx.lineTo(s.size * 0.45, 0);
          ctx.lineTo(0, s.size * 1.2);
          ctx.lineTo(-s.size * 0.45, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      if (sc >= 2) horizon(now);

      if (sc === 2) {
        CAMPS.forEach((c, i) => {
          const land = Math.min(1, Math.max(0, (t - i * 0.5) / 1.2));
          const x = c.x * w;
          const y = (c.y * h) * land + (-0.1 * h) * (1 - land);
          const color = CLASSES[i].glow;
          glow(x, y, 90 * land + 10, color, 0.8);
          glow(x, y, 10, '#ffffff', 0.9);
          if (land >= 1) {
            for (let k = -1; k <= 1; k++) figure(x + k * 26, y + 40, 0.28);
          }
        });
      }

      if (sc === 3) {
        CAMPS.forEach((c, i) => fire(c.x * w, c.y * h, now, 0.55, i % 2 ? 'rgba(255,140,60,0.9)' : 'rgba(255,170,80,0.9)'));
      }

      if (sc === 4 || sc === 5) {
        const reveal = sc === 4 ? Math.min(1, t / 5) : 1;
        const pts = CAMPS.map(c => ({ x: c.x * w, y: c.y * h }));
        const links = pts.length - 1 + 3;
        const order: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [1, 3], [0, 2], [3, 5]];
        order.slice(0, links).forEach(([a, b], k) => {
          const p = Math.min(1, Math.max(0, reveal * links - k));
          if (p <= 0) return;
          const A = pts[a];
          const B = pts[b];
          const grad = ctx.createLinearGradient(A.x, A.y, B.x, B.y);
          grad.addColorStop(0, CLASSES[a].color);
          grad.addColorStop(1, CLASSES[b].color);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2;
          ctx.shadowColor = '#cfe0ff';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.moveTo(A.x, A.y);
          ctx.lineTo(A.x + (B.x - A.x) * p, A.y + (B.y - A.y) * p);
          ctx.stroke();
          ctx.shadowBlur = 0;
        });
        pts.forEach((p, i) => fire(p.x, p.y, now, 0.8 + reveal * 0.5, CLASSES[i].glow));
        if (sc >= 5) {
          const rise = Math.min(1, t / 4);
          glow(cx, h * 0.3, 200 * rise, 'rgba(200,215,255,0.7)', 0.4 * rise);
        }
      }

      if (sc === 5) {
        const s = Math.max(0.8, Math.min(1.4, h / 700));
        figure(w * 0.08 + 40, h + 10, s);
      }

      if (sc === 6) {
        glow(cx, h * 0.25, Math.max(w, h) * 0.5, 'rgba(90,110,200,0.35)', 0.5);
      }

      // Vignette.
      const v = ctx.createRadialGradient(cx, h / 2, Math.min(w, h) * 0.35, cx, h / 2, Math.max(w, h) * 0.8);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.75)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0 }} />;
}
