'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Apple, Check, Download, Monitor, Smartphone } from 'lucide-react';
import { useInstallPrompt, type Platform } from '@/components/pwa/useInstallPrompt';
import styles from './download.module.css';

const STEPS: Record<Platform, { title: string; Icon: typeof Monitor; steps: string[] }> = {
  android: {
    title: 'Android',
    Icon: Smartphone,
    steps: ['Open this page in Chrome.', 'Tap Install app above, or open the ⋮ menu and tap Install app.', 'Bimzi appears on your home screen like any other app.'],
  },
  ios: {
    title: 'iPhone and iPad',
    Icon: Smartphone,
    steps: ['Open this page in Safari.', 'Tap the Share button, then Add to Home Screen.', 'Tap Add. Bimzi opens full screen from your home screen.'],
  },
  desktop: {
    title: 'Windows, Mac and Linux',
    Icon: Monitor,
    steps: ['Open this page in Chrome or Edge.', 'Click Install app above, or the install icon at the right end of the address bar.', 'Bimzi gets its own window, a desktop shortcut and a taskbar icon.'],
  },
};

const RELEASE = 'https://github.com/ansh44233/arise/releases/latest/download';
type Os = 'windows' | 'mac' | 'linux' | 'android' | 'ios';
const NATIVE: { os: Os; label: string; file: string | null; note: string }[] = [
  { os: 'windows', label: 'Windows', file: `${RELEASE}/Bimzi-Setup.exe`, note: 'Windows 10 and 11. If SmartScreen appears, click More info, then Run anyway.' },
  { os: 'mac', label: 'Mac', file: `${RELEASE}/Bimzi.dmg`, note: 'Apple and Intel Macs. The first time, right-click Bimzi in Applications and choose Open.' },
  { os: 'linux', label: 'Linux', file: `${RELEASE}/Bimzi.AppImage`, note: 'Make the file executable, then double-click it.' },
  { os: 'android', label: 'Android', file: `${RELEASE}/Bimzi.apk`, note: 'Allow installs from your browser when Android asks.' },
  { os: 'ios', label: 'iPhone and iPad', file: null, note: 'Open bimzi.live in Safari, tap Share, then Add to Home Screen.' },
];

function detectOs(): Os {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/mac os x|macintosh/i.test(ua)) return 'mac';
  if (/windows/i.test(ua)) return 'windows';
  return 'linux';
}

export default function DownloadPage() {
  const [os, setOs] = useState<Os | null>(null);
  useEffect(() => { queueMicrotask(() => setOs(detectOs())); }, []);
  const mine = NATIVE.find(n => n.os === os);
  const { canInstall, installed, platform, install } = useInstallPrompt();
  const order: Platform[] = [platform, ...(['android', 'ios', 'desktop'] as Platform[]).filter(p => p !== platform)];

  return (
    <main className={styles.page}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.brand}><img src="/icons/icon-192.png" alt="" width={32} height={32} /> Bimzi</Link>
        <Link href="/app" className={styles.navLink}>Open the web app</Link>
      </nav>

      <section className={styles.hero}>
        <img className={styles.icon} src="/icons/icon-512.png" alt="Bimzi app icon" width={112} height={112} />
        <h1>Get Bimzi on every device</h1>
        <p>Bimzi for Windows, Mac, Linux and Android. Same account everywhere, and the desktop app keeps itself up to date.</p>
        {mine?.file ? (
          <a className={styles.install} href={mine.file}><Download size={18} /> Download for {mine.label}</a>
        ) : installed ? (
          <div className={styles.done}><Check size={18} /> Bimzi is installed on this device</div>
        ) : canInstall ? (
          <button className={styles.install} onClick={() => { void install(); }}><Download size={18} /> Install app</button>
        ) : null}
        {mine && <p className={styles.manual}>{mine.note}</p>}
        <div className={styles.others}>
          {NATIVE.filter(n => n.os !== os && n.file).map(n => (
            <a key={n.os} href={n.file!}>{n.os === 'mac' ? <Apple size={15} /> : n.os === 'android' ? <Smartphone size={15} /> : <Monitor size={15} />} {n.label}</a>
          ))}
        </div>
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

      <p className={styles.soon}>Prefer not to install anything? Every device can also add Bimzi straight from the browser, as shown above.</p>
    </main>
  );
}
