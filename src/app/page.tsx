'use client';

import Link from 'next/link';
import { CLASSES } from '@/lib/classes';
import styles from './page.module.css';

const FEATURES = [
  {
    title: 'Voice that carries',
    text: 'HD voice with noise and echo cancel, per-person volume, and Go Live screen sharing up to 1080p at 60fps with sound.',
  },
  {
    title: 'Chat built for crews',
    text: 'Servers, channels, DMs, replies, reactions, pins, search, mentions and formatting. Everything syncs live.',
  },
  {
    title: 'A class that is yours',
    text: 'Pick one of six species at the start. Your colour, your aura and your level follow you into every server you join.',
  },
];

export default function Home() {
  return (
    <main className={styles.page}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.brand}>
          <img src="/logo.png" alt="" width={34} height={34} />
          <span>Arise</span>
        </Link>
        <div className={styles.navLinks}>
          <Link href="/download">Get the app</Link>
          <Link href="/login">Sign in</Link>
          <Link href="/welcome" className={styles.navCta}>Begin your story</Link>
        </div>
      </nav>

      <section className={styles.hero}>
        <div className={styles.heroText}>
          <h1 className={styles.title}>Talk, raid and rise together in Veyra.</h1>
          <p className={styles.lead}>
            Arise is a chat and voice app for friends and communities, set in a shattered world.
            Choose your species, join a realm, and level up just by being there.
          </p>
          <div className={styles.actions}>
            <Link href="/welcome" className={styles.primary}>Begin your story</Link>
            <Link href="/app" className={styles.secondary}>Open the web app</Link>
          </div>
        </div>

        <div className={styles.lineup} aria-label="The six species of Veyra">
          {CLASSES.map((c, i) => (
            <figure
              key={c.id}
              className={styles.hero6}
              style={{ ['--c' as string]: c.color, ['--g' as string]: c.glow, ['--i' as string]: i }}
            >
              <img src={`/art/classes/${c.id}.webp`} alt="" loading={i < 3 ? 'eager' : 'lazy'} />
              <figcaption>
                <strong>{c.name}</strong>
                <span>{c.tagline}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className={styles.features}>
        {FEATURES.map(f => (
          <div key={f.title} className={styles.feature}>
            <h2>{f.title}</h2>
            <p>{f.text}</p>
          </div>
        ))}
      </section>

      <footer className={styles.footer}>
        <span>Arise, a world called Veyra.</span>
        <div>
          <Link href="/login">Sign in</Link>
          <Link href="/welcome">Create an account</Link>
          <Link href="/download">Get the app</Link>
          <a href="https://github.com/ansh44233/arise" target="_blank" rel="noreferrer">Source code</a>
        </div>
      </footer>
    </main>
  );
}
