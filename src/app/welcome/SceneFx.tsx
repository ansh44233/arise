'use client';

import { useEffect, useRef } from 'react';

/**
 * Moving effects drawn over a still story illustration so it feels alive:
 * sparkles, embers, drifting fog, flying shards and light pulses, different per scene.
 * Transparent canvas; sits between the picture and the story text.
 */
interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: 'dot' | 'shard' | 'streak'; }

const SHARD_COLORS = ['#7ee0a1', '#c9a36b', '#ff8a3d', '#a78bfa', '#f5c542', '#4fc3f7'];

export default function SceneFx({ scene }: { scene: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, raf = 0;
    const start = performance.now();
    const parts: P[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const spawn = (t: number) => {
      const r = Math.random;
      switch (scene) {
        case 0: // twinkling sparkles in the sky, drifting toward the orb
          parts.push({ x: r() * w, y: r() * h * 0.6, vx: (w / 2 - r() * w) * 0.0004, vy: -0.05, life: 0, max: 120 + r() * 120, size: 1 + r() * 2.2, color: '#dfe8ff', kind: 'dot' });
          break;
        case 1: // shards and sparks bursting out from the centre
          for (let i = 0; i < (t < 1.2 ? 6 : 2); i++) {
            const a = r() * Math.PI * 2, s = 2 + r() * 6;
            parts.push({ x: w / 2, y: h * 0.38, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 90 + r() * 60, size: 3 + r() * 6, color: SHARD_COLORS[(r() * 6) | 0], kind: r() < 0.4 ? 'shard' : 'streak' });
          }
          break;
        case 2: // coloured motes rising from the land
        case 4:
          parts.push({ x: r() * w, y: h * (0.55 + r() * 0.4), vx: (r() - 0.5) * 0.3, vy: -(0.3 + r() * 0.7), life: 0, max: 160 + r() * 120, size: 1.5 + r() * 2.5, color: SHARD_COLORS[(r() * 6) | 0], kind: 'dot' });
          break;
        case 3: // lonely embers and fireflies
          parts.push({ x: r() * w, y: h * (0.5 + r() * 0.45), vx: (r() - 0.5) * 0.4, vy: -(0.15 + r() * 0.35), life: 0, max: 200 + r() * 150, size: 1.2 + r() * 2, color: r() < 0.7 ? '#ffb36b' : '#fff1c2', kind: 'dot' });
          break;
        case 5: // wind streaks and shooting stars
          if (r() < 0.04) parts.push({ x: r() * w, y: r() * h * 0.3, vx: -7 - r() * 4, vy: 2.5 + r() * 2, life: 0, max: 60, size: 2, color: '#ffffff', kind: 'streak' });
          parts.push({ x: w + 10, y: r() * h, vx: -(3 + r() * 4), vy: (r() - 0.5) * 0.4, life: 0, max: 220, size: 1 + r() * 1.5, color: 'rgba(220,230,255,0.8)', kind: 'streak' });
          break;
      }
    };

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, w, h);

      // Scene-wide light pulses.
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.4);
      const glow = (x: number, y: number, rad: number, color: string, a: number) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(0.01, rad));
        g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2); ctx.globalAlpha = 1;
      };
      ctx.globalCompositeOperation = 'screen';
      if (scene === 0) glow(w / 2, h * 0.2, Math.min(w, h) * 0.35, 'rgba(170,200,255,0.9)', 0.25 + pulse * 0.25);
      if (scene === 1) glow(w / 2, h * 0.38, Math.min(w, h) * 0.5, 'rgba(255,255,255,0.95)', Math.max(0, 0.9 - t * 0.5) + pulse * 0.08);
      if (scene === 4) glow(w / 2, h * 0.15, w * 0.6, 'rgba(255,170,90,0.7)', 0.12 + pulse * 0.12);

      if (!reduced) {
        const rate = scene === 1 ? 1 : scene === 5 ? 2 : 3;
        for (let i = 0; i < rate; i++) if (parts.length < 260) spawn(t);
      }

      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life++;
        p.x += p.vx; p.y += p.vy;
        if (scene === 1) { p.vx *= 0.985; p.vy *= 0.985; }
        if (scene === 0 || scene === 3) p.x += Math.sin((p.life + i) / 30) * 0.3;
        const fade = Math.sin(Math.min(1, p.life / p.max) * Math.PI);
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
        if (p.kind === 'dot') {
          ctx.shadowColor = p.color; ctx.shadowBlur = 10;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.7 + 0.3 * Math.sin(p.life / 8)), 0, Math.PI * 2); ctx.fill();
        } else if (p.kind === 'streak') {
          ctx.shadowBlur = 0; ctx.lineWidth = p.size * 0.6;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 6, p.y - p.vy * 6); ctx.stroke();
        } else {
          ctx.shadowColor = p.color; ctx.shadowBlur = 14;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life / 10);
          ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.lineTo(p.size * 0.45, 0); ctx.lineTo(0, p.size * 1.2); ctx.lineTo(-p.size * 0.45, 0); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

      // Drifting fog in the lower half for the night scenes.
      if (scene === 3 || scene === 5) {
        for (let k = 0; k < 3; k++) {
          const x = ((t * (12 + k * 6) + k * 400) % (w + 600)) - 300;
          glow(x, h * (0.7 + k * 0.08), 300, 'rgba(160,175,220,0.5)', 0.18);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [scene]);

  return <canvas ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 1, pointerEvents: 'none' }} />;
}
