'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Apple, Download, Globe, Hash, Headphones, Mic, Monitor, Radio, Smartphone, Volume2 } from 'lucide-react';
import { CLASSES } from '@/lib/classes';
import BimziMark from '@/components/brand/BimziMark';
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

const cls = (id: string) => CLASSES.find(c => c.id === id) ?? CLASSES[0];

/* ─── Product mock-ups: small, honest pictures of real Bimzi screens ─── */

function ChatMock() {
  const siren = cls('siren'), dwarf = cls('dwarf'), shade = cls('shade');
  return (
    <div className={styles.window} aria-hidden>
      <div className={styles.winBar}><Hash size={14} /> raid-plans</div>
      <div className={styles.chatBody}>
        <div className={styles.msg}>
          <span className={styles.ava} style={{ background: siren.color }} />
          <div>
            <b style={{ color: siren.color }}>Mira</b> <i className={styles.tag} style={{ color: siren.color }}>Siren Lv 14</i>
            <p>Raid tonight at 9. Who is in?</p>
            <span className={styles.thread}>12 replies</span>
          </div>
        </div>
        <div className={styles.msg}>
          <span className={styles.ava} style={{ background: dwarf.color }} />
          <div>
            <b style={{ color: dwarf.color }}>Borin</b> <i className={styles.tag} style={{ color: dwarf.color }}>Dwarf Lv 9</i>
            <span className={styles.quote}>@Mira Raid tonight at 9. Who is in?</span>
            <p>Count me in. Forging potions now ⚒️</p>
            <span className={styles.reacts}><em>🔥 4</em><em>⚔️ 2</em><em>😂 1</em></span>
          </div>
        </div>
        <div className={styles.msg}>
          <span className={styles.ava} style={{ background: shade.color }} />
          <div>
            <b style={{ color: shade.color }}>Nyx</b> <i className={styles.tag} style={{ color: shade.color }}>Shade Lv 21</i>
            <p>Already there. You just can&apos;t see me.</p>
          </div>
        </div>
      </div>
      <div className={styles.composer}>Message #raid-plans</div>
    </div>
  );
}

function MediaMock() {
  const elf = cls('elf'), drag = cls('dragonkin');
  return (
    <div className={styles.window} aria-hidden>
      <div className={styles.winBar}><Hash size={14} /> screenshots</div>
      <div className={styles.chatBody}>
        <div className={styles.msg}>
          <span className={styles.ava} style={{ background: elf.color }} />
          <div style={{ minWidth: 0 }}>
            <b style={{ color: elf.color }}>Lirael</b> <i className={styles.tag} style={{ color: elf.color }}>Elf Lv 6</i>
            <p>Look what I found past the ridge</p>
            <img className={styles.shot} src="/art/story/scene-2.webp" alt="" loading="lazy" />
            <span className={styles.reacts}><em>😍 6</em><em>🗺️ 3</em></span>
          </div>
        </div>
        <div className={styles.msg}>
          <span className={styles.ava} style={{ background: drag.color }} />
          <div>
            <b style={{ color: drag.color }}>Ignis</b> <i className={styles.tag} style={{ color: drag.color }}>Dragonkin Lv 17</i>
            <span className={styles.fileCard}><Download size={16} /> boss-route.pdf <small>2.4 MB</small></span>
          </div>
        </div>
      </div>
    </div>
  );
}

function StreamMock() {
  return (
    <div className={`${styles.window} ${styles.streamWin}`} aria-hidden>
      <img src="/art/story/scene-4.webp" alt="" loading="lazy" />
      <span className={styles.live}><Radio size={12} /> LIVE</span>
      <span className={styles.viewers}>
        {['elf', 'dragonkin', 'siren', 'spriggan'].map(id => <i key={id} style={{ background: cls(id).color }} />)}
        <b>4 watching</b>
      </span>
    </div>
  );
}

function VoiceMock() {
  const people = [
    { id: 'dragonkin', name: 'Ignis', talking: true },
    { id: 'elf', name: 'Lirael', talking: false },
    { id: 'spriggan', name: 'Moss', talking: true },
  ];
  return (
    <div className={`${styles.window} ${styles.voiceWin}`} aria-hidden>
      <div className={styles.chanRow}><Hash size={15} /> general</div>
      <div className={styles.chanRow}><Volume2 size={15} /> Tavern</div>
      {people.map(p => (
        <div key={p.name} className={styles.voiceUser}>
          <span className={`${styles.ava} ${p.talking ? styles.talking : ''}`} style={{ background: cls(p.id).color, ['--g' as string]: cls(p.id).color }} />
          {p.name}
          {!p.talking && <Mic size={13} className={styles.dim} />}
        </div>
      ))}
      <div className={styles.chanRow}><Volume2 size={15} /> Raid room</div>
      <div className={styles.joinBar}><Headphones size={14} /> One click to join, one to leave</div>
    </div>
  );
}

function PresenceMock() {
  const list = [
    { id: 'siren', name: 'Mira', lvl: 14, p: 0.7, on: true, act: 'In Tavern' },
    { id: 'shade', name: 'Nyx', lvl: 21, p: 0.35, on: true, act: 'Streaming' },
    { id: 'elf', name: 'Lirael', lvl: 6, p: 0.9, on: true, act: 'Online' },
    { id: 'dwarf', name: 'Borin', lvl: 9, p: 0.2, on: false, act: 'Offline' },
  ];
  return (
    <div className={`${styles.window} ${styles.presWin}`} aria-hidden>
      {list.map(u => (
        <div key={u.name} className={`${styles.presRow} ${u.on ? '' : styles.off}`}>
          <span className={styles.ava} style={{ background: cls(u.id).color }}><i className={u.on ? styles.dotOn : styles.dotOff} /></span>
          <div className={styles.presMain}>
            <b style={{ color: cls(u.id).color }}>{u.name}</b>
            <small>{u.act}</small>
            <span className={styles.xp}><i style={{ width: `${u.p * 100}%`, background: cls(u.id).color }} /></span>
          </div>
          <span className={styles.lvl}>Lv {u.lvl}</span>
        </div>
      ))}
    </div>
  );
}

function QuestMock() {
  return (
    <div className={`${styles.window} ${styles.questWin}`} aria-hidden>
      <div className={styles.questHead}><span>Daily reward</span><b>+60 Shards</b></div>
      <div className={styles.streak}>
        {[1, 2, 3, 4, 5, 6, 7].map(d => <i key={d} className={d <= 5 ? styles.streakOn : ''}>{d}</i>)}
      </div>
      <div className={styles.shopRow}>
        <span className={styles.frameA} /><span className={styles.frameB} /><span className={styles.frameC} />
      </div>
      <p className={styles.questNote}>Spend Shards on frames, card effects and titles.</p>
    </div>
  );
}

const PLATFORMS = [
  { label: 'Windows', Icon: Monitor },
  { label: 'Mac', Icon: Apple },
  { label: 'Linux', Icon: Monitor },
  { label: 'Android', Icon: Smartphone },
  { label: 'iPhone', Icon: Smartphone },
  { label: 'Web', Icon: Globe },
];

const ROWS = [
  {
    title: 'Make your group chats more fun',
    text: 'Reply, react, start a thread, drop a clip or a 25 MB file. Every name carries its species colour and level, so your crew looks like a party.',
    Art: MediaMock,
  },
  {
    title: 'Stream like you’re in the same room',
    text: 'Go Live with your game, a show or homework, with sound. Friends watch in sharp quality with almost no delay.',
    Art: StreamMock,
  },
  {
    title: 'Hop in when you’re free, no need to call',
    text: 'Voice rooms are always open. Click once to drop in, once to leave. Calls route around strict networks so they work wherever your friends are.',
    Art: VoiceMock,
  },
  {
    title: 'See who’s around, and how far they’ve come',
    text: 'See who is online, in voice or streaming. Everyone levels up by showing up, and their profile card shows it.',
    Art: PresenceMock,
  },
  {
    title: 'Always have something to do together',
    text: 'Claim your daily Shards, keep your streak, and unlock frames, effects and titles for your character card.',
    Art: QuestMock,
  },
];

export default function Home() {
  const [os, setOs] = useState<Os>(null);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    // Client-only facts, read once after the first paint.
    queueMicrotask(() => {
      setOs(detectOs());
      setSignedIn(Boolean(localStorage.getItem('token')));
    });
  }, []);

  const downloadLabel = os === 'iPhone' ? 'Get Bimzi for iPhone' : os ? `Download for ${os}` : 'Download';

  return (
    <main className={styles.page}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.brand} aria-label="Bimzi home">
          <BimziMark size={30} />
          <span>BIMZI</span>
        </Link>
        <div className={styles.navLinks}>
          <Link href="/download">Download</Link>
          <a href="#species">Species</a>
          <a href="#ascend">Ascend</a>
          <Link href="/welcome?replay=1">The story</Link>
        </div>
        <Link href="/app" className={styles.navCta}>{signedIn ? 'Open Bimzi' : 'Log in'}</Link>
      </nav>

      <header className={styles.hero}>
        <div className={styles.heroSky} aria-hidden />
        <div className={styles.heroGrid}>
          <div className={styles.heroText}>
            <h1 className={styles.title}>Group chat for your whole party</h1>
            <p className={styles.lead}>
              Bimzi is where friends talk, play and stream together, in a world called Veyra.
              Pick your species, open a realm, and level up every time you show up.
            </p>
            <div className={styles.actions}>
              <Link href="/download" className={styles.primary}><Download size={20} /> {downloadLabel}</Link>
              <Link href="/app" className={styles.secondary}>Open Bimzi in your browser</Link>
            </div>
          </div>
          <div className={styles.heroArt}>
            <img className={styles.heroHero} src="/art/classes/siren.webp" alt="" />
            <img className={styles.heroSide} src="/art/classes/dragonkin.webp" alt="" />
            <div className={styles.heroWindow}><ChatMock /></div>
          </div>
        </div>
      </header>

      <section className={styles.party} id="species">
        <h2 className={styles.partyTitle}>Find your party in Veyra</h2>
        <div className={styles.lineup} aria-label="The six species of Veyra">
          {CLASSES.map((c, i) => (
            <figure key={c.id} className={styles.card} style={{ ['--c' as string]: c.color, ['--g' as string]: c.glow, ['--i' as string]: i }}>
              <img src={`/art/classes/${c.id}.webp`} alt={c.name} loading="lazy" />
              <figcaption><strong>{c.name}</strong><span>{c.tagline}</span></figcaption>
            </figure>
          ))}
        </div>
        <Link href="/app" className={styles.primary}>Choose yours</Link>
      </section>

      {ROWS.slice(0, 3).map((r, i) => (
        <section key={r.title} className={`${styles.row} ${i % 2 ? styles.rowFlip : ''}`}>
          <div className={styles.rowArt}><r.Art /></div>
          <div className={styles.rowText}><h2>{r.title}</h2><p>{r.text}</p></div>
        </section>
      ))}

      <div className={styles.ticker} aria-hidden>
        <div className={styles.tickerTrack}>
          {Array.from({ length: 2 }).map((_, k) => (
            <span key={k}>talk ✦ play ✦ stream ✦ level up ✦ hang out ✦ talk ✦ play ✦ stream ✦ level up ✦ hang out ✦ </span>
          ))}
        </div>
      </div>

      {ROWS.slice(3).map((r, i) => (
        <section key={r.title} id={i === 1 ? 'ascend' : undefined} className={`${styles.row} ${i % 2 ? '' : styles.rowFlip}`}>
          <div className={styles.rowArt}><r.Art /></div>
          <div className={styles.rowText}><h2>{r.title}</h2><p>{r.text}</p></div>
        </section>
      ))}

      <section className={styles.platforms}>
        <h2>Wherever you are, your realm is here</h2>
        <p>One account on your PC, Mac, phone and browser. Your chats, calls and level follow you.</p>
        <div className={styles.platformRow}>
          {PLATFORMS.map(({ label, Icon }) => (
            <Link key={label} href={label === 'Web' ? '/app' : '/download'} className={styles.platform}>
              <Icon size={26} aria-hidden />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.cta}>
        <img src="/art/story/scene-6.webp" alt="" className={styles.ctaArt} loading="lazy" />
        <div className={styles.ctaInner}>
          <h2>You reached the edge of Veyra. Better go chat.</h2>
          <div className={styles.actions}>
            <Link href="/download" className={styles.primary}><Download size={20} /> {downloadLabel}</Link>
            <Link href="/app" className={styles.secondary}>Open in browser</Link>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={styles.footTop}>
          <div className={styles.footLead}>
            <h3>Your crew. Your realm.</h3>
            <p>Bimzi is free to use. Ascend adds extra rewards for those who want them.</p>
          </div>
          <div className={styles.footCols}>
            <div>
              <h4>Product</h4>
              <Link href="/download">Download</Link>
              <Link href="/app">Web app</Link>
              <a href="#ascend">Ascend</a>
            </div>
            <div>
              <h4>Veyra</h4>
              <a href="#species">Species</a>
              <Link href="/welcome?replay=1">Watch the story</Link>
            </div>
            <div>
              <h4>Account</h4>
              <Link href="/login">Log in</Link>
              <Link href="/register">Create an account</Link>
              <Link href="/forgot">Forgot password</Link>
            </div>
          </div>
        </div>
        <div className={styles.footWord} aria-hidden>BIMZI</div>
      </footer>
    </main>
  );
}
