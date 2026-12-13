'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Download, Globe } from 'lucide-react';
import { CLASSES } from '@/lib/classes';
import styles from './page.module.css';

type Os = 'Windows' | 'Mac' | 'Android' | 'iPhone' | 'Linux' | null;

function detectOs(): Os {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iPhone';
  if (/windows/i.test(ua)) return 'Windows';
  if (/mac os/i.test(ua)) return 'Mac';
  if (/linux/i.test(ua)) return 'Linux';
  return null;
}

const ROWS = [
  {
    img: '/art/story/scene-3.webp',
    title: 'A realm for every crew',
    text: 'Make your own realm in seconds. Text channels for plans and memes, voice rooms for game night, and an invite link your friends can open anywhere.',
  },
  {
    img: '/art/story/scene-4.webp',
    title: 'Voice that feels like the same room',
    text: 'Clear HD voice with noise cancel and per-person volume. Go Live to share your screen at up to 1080p and 60 frames, with sound.',
  },
  {
    img: '/art/story/scene-2.webp',
    title: 'Your species. Your aura. Your level.',
    text: 'Choose one of six species when you arrive. Their colour lights up your profile, and you level up just by hanging out with your people.',
  },
];

export default function Home() {
  const [os, setOs] = useState<Os>(null);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    // Client-only facts, read once after the first paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOs(detectOs());
    setSignedIn(Boolean(localStorage.getItem('token')));
  }, []);

  const downloadLabel = os ? `Download for ${os}` : 'Download the app';

  return (
    <main className={styles.page}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.brand}>
          <img src="/logo.png" alt="" width={34} height={34} />
          <span>Arise</span>
        </Link>
        <div className={styles.navLinks}>
          <a href="#species">Species</a>
          <a href="#features">Features</a>
          <Link href="/download">Download</Link>
        </div>
        <Link href="/app" className={styles.navCta}>{signedIn ? 'Open Arise' : 'Log in'}</Link>
      </nav>

      <header className={styles.hero}>
        <div className={styles.heroSky} aria-hidden />
        <div className={styles.heroText}>
          <h1 className={styles.title}>Your crew. Your realm. A world called Veyra.</h1>
          <p className={styles.lead}>
            Arise is where friends talk, play and stream together, with a fantasy twist.
            Pick your species, open a realm, and grow stronger every time you show up.
          </p>
          <div className={styles.actions}>
            <Link href="/download" className={styles.primary}><Download size={20} /> {downloadLabel}</Link>
            <Link href="/app" className={styles.secondary}><Globe size={20} /> Open Arise in your browser</Link>
          </div>
        </div>

        <div className={styles.lineup} id="species" aria-label="The six species of Veyra">
          {CLASSES.map((c, i) => (
            <figure
              key={c.id}
              className={styles.hero6}
              style={{ ['--c' as string]: c.color, ['--g' as string]: c.glow, ['--i' as string]: i }}
            >
              <img src={`/art/classes/${c.id}.webp`} alt={c.name} loading={i < 3 ? 'eager' : 'lazy'} />
              <figcaption>
                <strong>{c.name}</strong>
                <span>{c.tagline}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </header>

      <section id="features" className={styles.rows}>
        {ROWS.map((r, i) => (
          <article key={r.title} className={`${styles.row} ${i % 2 ? styles.rowFlip : ''}`}>
            <div className={styles.rowArt}><img src={r.img} alt="" loading="lazy" /></div>
            <div className={styles.rowText}>
              <h2>{r.title}</h2>
              <p>{r.text}</p>
            </div>
          </article>
        ))}
      </section>

      <section className={styles.story}>
        <img src="/art/story/scene-1.webp" alt="" className={styles.storyArt} loading="lazy" />
        <div className={styles.storyText}>
          <h2>Every legend starts with a story</h2>
          <p>The first time you open Arise, you watch how Veyra shattered and why its six species still carry the shards. Then you choose who you are.</p>
        </div>
      </section>

      <section className={styles.cta}>
        <h2>Ready to rise?</h2>
        <div className={styles.actions}>
          <Link href="/download" className={styles.primary}><Download size={20} /> {downloadLabel}</Link>
          <Link href="/app" className={styles.secondaryDark}><Globe size={20} /> Open in browser</Link>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={styles.footBrand}>
          <img src="/logo.png" alt="" width={30} height={30} />
          <span>Arise</span>
        </div>
        <div className={styles.footCols}>
          <div>
            <h3>Product</h3>
            <Link href="/download">Download</Link>
            <Link href="/app">Web app</Link>
            <a href="#species">Species</a>
          </div>
          <div>
            <h3>Account</h3>
            <Link href="/login">Log in</Link>
            <Link href="/app">Create an account</Link>
            <Link href="/forgot">Forgot password</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
