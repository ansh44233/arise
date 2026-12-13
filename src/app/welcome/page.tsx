'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { CLASSES, type WorldClass } from '@/lib/classes';
import ClassCharacter from '@/components/world/ClassCharacter';
import StoryCanvas from './StoryCanvas';
import SceneFx from './SceneFx';
import { STORY } from './story';
import { Narrator } from './narrator';
import { Ambience } from './ambience';
import styles from './welcome.module.css';
import Link from 'next/link';
import { hasSeenStory, markStorySeen, setPendingClass } from '@/lib/pendingClass';

type Phase = 'loading' | 'gate' | 'story' | 'choose';

export default function WelcomePage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('loading');
  const [scene, setScene] = useState(0);
  const [muted, setMuted] = useState(false);
  const [picked, setPicked] = useState<WorldClass | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const narrator = useRef<Narrator | null>(null);
  const ambience = useRef<Ambience | null>(null);
  const runId = useRef(0);
  const [videos, setVideos] = useState(false);
  /** Extension of still scene images in public/art/story/, if any were added. */
  const [stillExt, setStillExt] = useState<string | null>(null);
  /** Only people replaying the story (?replay=1) may skip it. */
  const [canSkip, setCanSkip] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);

  // Depth: the picture and the particles drift against each other as the pointer moves or the phone tilts.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
    let raf = 0;
    const onPointer = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 2;
      target.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      target.x = Math.max(-1, Math.min(1, e.gamma / 25));
      target.y = Math.max(-1, Math.min(1, (e.beta - 45) / 25));
    };
    const tick = () => {
      cur.x += (target.x - cur.x) * 0.06;
      cur.y += (target.y - cur.y) * 0.06;
      root.style.setProperty('--px', cur.x.toFixed(4));
      root.style.setProperty('--py', cur.y.toFixed(4));
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', onPointer);
    window.addEventListener('deviceorientation', onTilt);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', onPointer); window.removeEventListener('deviceorientation', onTilt); };
  }, []);

  useEffect(() => {
    const probe = async (path: string, type: string) => {
      try {
        const r = await fetch(path, { method: 'HEAD' });
        return r.ok && (r.headers.get('content-type') || '').startsWith(type);
      } catch { return false; }
    };
    (async () => {
      if (await probe('/art/story/scene-1.mp4', 'video')) { setVideos(true); return; }
      for (const ext of ['webp', 'png', 'jpg']) {
        if (await probe(`/art/story/scene-1.${ext}`, 'image')) { setStillExt(ext); return; }
      }
    })();
  }, []);

  // Auth + "already chose a class" check. ?replay=1 lets people watch the story again.
  useEffect(() => {
    const token = localStorage.getItem('token');
    const replay = new URLSearchParams(window.location.search).has('replay');
    queueMicrotask(() => setCanSkip(replay));
    // Seen it already on this device: straight to the class choice (signed in) or log in (signed out).
    const afterStory = () => {
      if (!token) { router.replace('/login'); return; }
      setScene(STORY.length); setPhase('choose');
    };
    if (!token) { queueMicrotask(() => (hasSeenStory() && !replay ? afterStory() : setPhase('gate'))); return; } // new visitors watch the story first, then sign up
    fetch('/api/onboarding', { headers: { Authorization: `Bearer ${token}` } })
      .then(async r => {
        if (r.status === 401) { localStorage.removeItem('token'); setPhase('gate'); return; }
        const data = await r.json();
        if (data.onboarded && !replay) { router.replace('/app'); return; }
        if (hasSeenStory() && !replay) { afterStory(); return; }
        setPhase('gate');
      })
      .catch(() => setPhase('gate'));
  }, [router]);

  useEffect(() => () => {
    runId.current++;
    narrator.current?.stop();
    ambience.current?.stop();
  }, []);

  const goChoose = useCallback(() => {
    runId.current++;
    narrator.current?.stop();
    setScene(STORY.length);
    setPhase('choose');
    markStorySeen();
  }, []);

  /** Plays scenes from `from` to the end: text + narration, moving on when both the voice and the minimum time are done. */
  const runStory = useCallback(async (from: number) => {
    const id = ++runId.current;
    for (let i = from; i < STORY.length; i++) {
      setScene(i);
      if (i === 1) ambience.current?.shatter();
      const s = STORY[i];
      const minWait = new Promise(r => setTimeout(r, s.minMs));
      await new Promise(r => setTimeout(r, 700)); // let the picture land before the voice starts
      if (id !== runId.current) return;
      await Promise.all([narrator.current?.speak(s.narration, i), minWait]);
      await new Promise(r => setTimeout(r, 900));
      if (id !== runId.current) return;
    }
    goChoose();
  }, [goChoose]);

  const begin = async () => {
    const n = new Narrator();
    narrator.current = n;
    const a = new Ambience();
    ambience.current = a;
    a.start(); // must start inside the click for browsers to allow sound
    setPhase('story');
    await n.init();
    runStory(0);
  };

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    narrator.current?.setMuted(m);
    ambience.current?.setMuted(m);
  };

  const pick = (c: WorldClass) => {
    setPicked(c);
    setError('');
    ambience.current?.chime(660 + CLASSES.indexOf(c) * 55);
    narrator.current?.speak(c.voiceLine);
  };

  const confirm = async () => {
    if (!picked) return;
    const token = localStorage.getItem('token');
    if (!token) {
      // No account yet: remember the class and sign up; it is saved right after.
      setPendingClass(picked.id);
      narrator.current?.stop();
      ambience.current?.setMuted(true);
      router.push('/register');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ className: picked.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save your class');
      const stored = localStorage.getItem('user');
      if (stored) {
        const u = JSON.parse(stored);
        localStorage.setItem('user', JSON.stringify({ ...u, className: data.className, xp: data.xp }));
      }
      narrator.current?.stop();
      ambience.current?.setMuted(true);
      setTimeout(() => router.push('/app'), 600);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your class');
      setSaving(false);
    }
  };

  const story = scene < STORY.length ? STORY[scene] : null;

  return (
    <main className={styles.root} ref={rootRef}>
      <StoryCanvas scene={phase === 'choose' ? 6 : phase === 'story' ? scene : 0} />

      {/* Optional pro animation: public/art/story/scene-<n>.mp4 replaces the drawn scene when present. */}
      {phase === 'story' && videos && (
        <video
          key={scene}
          className={styles.sceneVideo}
          src={`/art/story/scene-${scene + 1}.mp4`}
          autoPlay
          muted
          playsInline
          loop
        />
      )}

      {/* Optional pro art: public/art/story/scene-<n>.webp|png|jpg, shown with a slow camera move. */}
      {phase === 'story' && !videos && stillExt && (
        <div className={styles.depthBack} aria-hidden="true">
          {/* The previous scene stays underneath and fades out, so scenes dissolve instead of cutting. */}
          {scene > 0 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`out-${scene - 1}`} className={`${styles.sceneStill} ${styles.sceneLeaving} ${styles[`move${(scene - 1) % 3}`]}`} src={`/art/story/scene-${scene}.${stillExt}`} alt="" />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={scene} className={`${styles.sceneStill} ${styles[`move${scene % 3}`]}`} src={`/art/story/scene-${scene + 1}.${stillExt}`} alt="" />
        </div>
      )}
      {phase === 'story' && (videos || stillExt) && <div className={styles.depthFront}><SceneFx scene={scene} /></div>}
      {phase === 'story' && <div className={styles.cinema} aria-hidden="true"><span className={styles.grain} /></div>}

      {phase === 'story' && scene === 2 && !stillExt && !videos && (
        <div className={styles.cast} aria-hidden="true">
          {CLASSES.map((c, i) => (
            <div key={c.id} className={styles.castMember} style={{ animationDelay: `${0.6 + i * 0.45}s`, ['--glow' as string]: c.glow }}>
              <ClassCharacter id={c.id} size={110} />
              <span style={{ color: c.color }}>{c.name}</span>
            </div>
          ))}
        </div>
      )}

      {phase === 'loading' && <div className={styles.center}><div className={styles.spinner} /></div>}

      {phase === 'gate' && (
        <div className={styles.center}>
          <h1 className={styles.gateTitle}>Veyra</h1>
          <p className={styles.gateSub}>Sound on for the full story</p>
          <button className={styles.primary} onClick={begin} autoFocus>
            Enter <ChevronRight size={18} />
          </button>
          {canSkip && <button className={styles.textButton} onClick={goChoose}>Skip to choosing a class</button>}
        </div>
      )}

      {phase !== 'loading' && phase !== 'gate' && (
        <div className={styles.controls}>
          <button className={styles.iconButton} onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          {phase === 'story' && canSkip && (
            <button className={styles.skip} onClick={goChoose}>
              Skip <SkipForward size={15} />
            </button>
          )}
        </div>
      )}

      {phase === 'story' && story && (
        <div className={styles.storyText} key={story.id} onClick={canSkip ? () => runStory(scene + 1) : undefined}>
          {story.lines.map((line, i) => (
            <p key={i} className={styles.line} style={{ animationDelay: `${0.5 + i * 1.6}s` }}>{line}</p>
          ))}
          <div className={styles.progress}>
            {STORY.map((s, i) => <span key={s.id} className={i <= scene ? styles.dotOn : styles.dot} />)}
          </div>
        </div>
      )}

      {phase === 'choose' && (
        <div className={styles.choose}>
          <h2 className={styles.chooseTitle}>Choose who you are</h2>
          <p className={styles.chooseSub}>Your class shows on your name and gives you a power. You can change it after 30 days.</p>
          <div className={styles.grid}>
            {CLASSES.map((c, i) => (
              <button
                key={c.id}
                className={`${styles.card} ${picked?.id === c.id ? styles.cardPicked : ''}`}
                style={{ background: c.gradient, ['--glow' as string]: c.glow, ['--accent' as string]: c.color, animationDelay: `${i * 0.08}s` }}
                onClick={() => pick(c)}
                onMouseMove={e => {
                  const r = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 14}deg`);
                  e.currentTarget.style.setProperty('--rx', `${-((e.clientY - r.top) / r.height - 0.5) * 14}deg`);
                }}
                onMouseLeave={e => { e.currentTarget.style.setProperty('--rx', '0deg'); e.currentTarget.style.setProperty('--ry', '0deg'); }}
                aria-pressed={picked?.id === c.id}
              >
                <span className={styles.motes} aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(k => <i key={k} />)}</span>
                <span className={styles.portrait}><ClassCharacter id={c.id} size={120} active={picked?.id === c.id} fill /></span>
                <span className={styles.cardName}>{c.name}</span>
                <span className={styles.cardTag}>{c.tagline}</span>
                <span className={styles.cardShard}>{c.shard}</span>
              </button>
            ))}
          </div>

          <div className={styles.detail} aria-live="polite">
            {picked ? (
              <>
                <p className={styles.detailDesc}>{picked.description}</p>
                <p className={styles.detailPower}>
                  <strong style={{ color: picked.color }}>{picked.power.name}:</strong> {picked.power.description}
                </p>
                <p className={styles.detailSuits}>Best for: {picked.suits}</p>
                {error && <p className={styles.error}>{error}</p>}
                <button className={styles.primary} style={{ background: picked.color }} onClick={confirm} disabled={saving}>
                  {saving ? 'Joining…' : `Become ${/^[AEIOU]/.test(picked.name) ? 'an' : 'a'} ${picked.name}`}
                </button>
              </>
            ) : (
              <p className={styles.detailHint}>Pick a class to see its power.</p>
            )}
            <p className={styles.signIn}>
              Already have an account? <Link href="/login" onClick={() => picked && setPendingClass(picked.id)}>Sign in</Link>
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
