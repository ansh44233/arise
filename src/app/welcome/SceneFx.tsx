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

    // Soft particles look the same at 1x, and 1x is several times cheaper on phones.
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w; canvas.height = h;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    };
    // Glows are drawn once per colour into small sprites instead of blurring every particle every frame.
    const sprites = new Map<string, HTMLCanvasElement>();
    const sprite = (color: string) => {
      let c = sprites.get(color);
      if (c) return c;
      c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.18, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
      sprites.set(color, c);
      return c;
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

    let last = performance.now();
    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const k = Math.min(3, (now - last) / 16.67); // same speed at 60 Hz and 120 Hz
      last = now;
      ctx.clearRect(0, 0, w, h);

      if (!reduced) {
        const rate = scene === 1 ? 1 : scene === 5 ? 1 : 2;
        for (let i = 0; i < rate; i++) if (parts.length < 120) spawn(t);
      }

      ctx.globalCompositeOperation = 'lighter';
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += k;
        p.x += p.vx * k; p.y += p.vy * k;
        if (scene === 1) { const d = Math.pow(0.985, k); p.vx *= d; p.vy *= d; }
        if (scene === 0 || scene === 3) p.x += Math.sin((p.life + i) / 30) * 0.3 * k;
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        const fade = Math.sin(Math.min(1, p.life / p.max) * Math.PI);
        ctx.globalAlpha = fade;
        if (p.kind === 'streak') {
          ctx.strokeStyle = p.color; ctx.lineWidth = p.size * 0.6;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 6, p.y - p.vy * 6); ctx.stroke();
        } else {
          const size = (p.kind === 'shard' ? p.size * 2.6 : p.size * 5) * (0.8 + 0.2 * Math.sin(p.life / 8));
          ctx.drawImage(sprite(p.color), p.x - size / 2, p.y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(draw);
    };
    const onVisible = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(draw); } };
    document.addEventListener('visibilitychange', onVisible);
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVisible); };
  }, [scene]);

  return <canvas ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 1, pointerEvents: 'none', willChange: 'contents' }} />;
}
