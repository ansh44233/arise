'use client';

import Link from 'next/link';
import { Check, Download, Monitor, Smartphone } from 'lucide-react';
import { useInstallPrompt, type Platform } from '@/components/pwa/useInstallPrompt';
import styles from './download.module.css';

const STEPS: Record<Platform, { title: string; Icon: typeof Monitor; steps: string[] }> = {
  android: {
    title: 'Android',
    Icon: Smartphone,
    steps: ['Open this page in Chrome.', 'Tap Install app above, or open the ⋮ menu and tap Install app.', 'Arise appears on your home screen like any other app.'],
  },
  ios: {
    title: 'iPhone and iPad',
    Icon: Smartphone,
    steps: ['Open this page in Safari.', 'Tap the Share button, then Add to Home Screen.', 'Tap Add. Arise opens full screen from your home screen.'],
  },
  desktop: {
    title: 'Windows, Mac and Linux',
    Icon: Monitor,
    steps: ['Open this page in Chrome or Edge.', 'Click Install app above, or the install icon at the right end of the address bar.', 'Arise gets its own window, a desktop shortcut and a taskbar icon.'],
  },
};

export default function DownloadPage() {
  const { canInstall, installed, platform, install } = useInstallPrompt();
  const order: Platform[] = [platform, ...(['android', 'ios', 'desktop'] as Platform[]).filter(p => p !== platform)];

  return (
    <main className={styles.page}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.brand}><img src="/icons/icon-192.png" alt="" width={32} height={32} /> Arise</Link>
        <Link href="/app" className={styles.navLink}>Open the web app</Link>
      </nav>

      <section className={styles.hero}>
        <img className={styles.icon} src="/icons/icon-512.png" alt="Arise app icon" width={112} height={112} />
        <h1>Get Arise on every device</h1>
        <p>One app for your phone and your computer. It installs straight from the browser, takes a few seconds, and updates itself.</p>
        {installed ? (
          <div className={styles.done}><Check size={18} /> Arise is installed on this device</div>
        ) : canInstall ? (
          <button className={styles.install} onClick={() => { void install(); }}><Download size={18} /> Install app</button>
        ) : (
          <p className={styles.manual}>{platform === 'ios' ? 'On iPhone, use Share and then Add to Home Screen.' : 'If no Install button shows, follow the steps for your device below.'}</p>
        )}
      </section>

      <section className={styles.grid}>
        {order.map((p, i) => {
          const { title, Icon, steps } = STEPS[p];
          return (
            <div key={p} className={`${styles.card} ${i === 0 ? styles.cardMine : ''}`}>
              <h2><Icon size={18} /> {title}{i === 0 && <span className={styles.mine}>This device</span>}</h2>
              <ol>{steps.map(s => <li key={s}>{s}</li>)}</ol>
            </div>
          );
        })}
      </section>

      <p className={styles.soon}>Play Store and Windows installer versions are on the way.</p>
    </main>
  );
}
