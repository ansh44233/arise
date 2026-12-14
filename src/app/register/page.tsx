"use client";

import BimziMark from '@/components/brand/BimziMark';
import { finishOnboarding } from '@/lib/pendingClass';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Check, Eye, EyeOff, Loader2, Mail, X } from 'lucide-react';
import CodeInput from '@/components/auth/CodeInput';
import { useCountdown } from '@/components/auth/useCountdown';
import styles from '../login/login.module.css';

type Avail = 'idle' | 'checking' | 'ok' | 'taken' | 'invalid';

function useAvailability(kind: 'username' | 'email', value: string): Avail {
  const [state, setState] = useState<Avail>('idle');
  useEffect(() => {
    const v = value.trim();
    if (!v) return;
    let alive = true;
    const t = setTimeout(async () => {
      if (alive) setState('checking');
      try {
        const r = await fetch(`/api/auth/check?${kind}=${encodeURIComponent(v)}`);
        const d = await r.json();
        if (alive) setState(d[kind] || 'idle');
      } catch { if (alive) setState('idle'); }
    }, 450);
    return () => { alive = false; clearTimeout(t); };
  }, [kind, value]);
  return value.trim() ? state : 'idle';
}

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [code, setCode] = useState('');
  const resend = useCountdown();

  const userAvail = useAvailability('username', username);
  const emailAvail = useAvailability('email', email);
  const pwOk = password.length >= 8 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);

  const signIn = async (data: { token: string; user: { className?: string | null } }) => {
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    router.push(await finishOnboarding(data.token, data.user.className));
  };

  const start = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Could not create the account.'); if (data.resendIn) resend.start(data.resendIn); return; }
      if (data.needsCode) { setStep('code'); setCode(''); resend.start(data.resendIn || 60); return; }
      await signIn(data);
    } catch {
      setError('Network error. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const verify = async (value = code) => {
    if (value.length !== 6) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'That code did not work.'); setCode(''); setLoading(false); return; }
      await signIn(data);
    } catch {
      setError('Network error. Check your connection and try again.');
      setLoading(false);
    }
  };

  const mark = (a: Avail, okText: string, takenText: string, invalidText: string) =>
    a === 'idle' ? null : (
      <span className={a === 'ok' ? styles.availOk : a === 'checking' ? styles.availWait : styles.availBad}>
        {a === 'ok' ? <><Check size={13} /> {okText}</> : a === 'checking' ? 'Checking…' : <><X size={13} /> {a === 'taken' ? takenText : invalidText}</>}
      </span>
    );

  return (
    <div className={styles.authPage}>
      <div className={styles.authBackdrop} aria-hidden />
      <motion.div className={`glass-panel ${styles.authCard}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className={styles.brand}><BimziMark size={64} animate /><span>BIMZI</span></div>
        {step === 'form' ? (
          <>
            <h1 className={styles.authTitle}>Create your account</h1>
            <p className={styles.authSubtitle}>One account for the web and the app.</p>
            {error && <div className={styles.error} role="alert">{error}</div>}
            <form onSubmit={start} className={styles.form}>
              <div className={styles.inputGroup}>
                <div className={styles.labelRow}><label className={styles.label} htmlFor="email">Email</label>{mark(emailAvail, 'Looks good', 'Already has an account', 'Not a valid email')}</div>
                <input id="email" type="email" className={styles.input} value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required autoFocus />
              </div>
              <div className={styles.inputGroup}>
                <div className={styles.labelRow}><label className={styles.label} htmlFor="username">Username</label>{mark(userAvail, 'Available', 'Taken', '2–32 letters, numbers, _ or .')}</div>
                <input id="username" className={styles.input} value={username} onChange={e => setUsername(e.target.value.replace(/\s/g, ''))} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={32} required />
                <span className={styles.hint}>Friends add you with this name.</span>
              </div>
              <div className={styles.inputGroup}>
                <label className={styles.label} htmlFor="password">Password</label>
                <div className={styles.pwWrap}>
                  <input id="password" type={showPw ? 'text' : 'password'} className={styles.input} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" required />
                  <button type="button" className={styles.pwToggle} onClick={() => setShowPw(v => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
                <span className={password && !pwOk ? styles.hintBad : styles.hint}>At least 8 characters, with a letter and a number.</span>
              </div>
              <button type="submit" className={`btn-primary ${styles.submitBtn}`} disabled={loading || !pwOk || userAvail === 'taken' || emailAvail === 'taken'}>
                {loading ? <><Loader2 size={18} className={styles.spin} /> Working</> : 'Continue'}
              </button>
            </form>
            <p className={styles.link}>Already have an account? <Link href="/login">Log in</Link></p>
          </>
        ) : (
          <>
            <button className={styles.backBtn} onClick={() => { setStep('form'); setError(''); }}><ArrowLeft size={16} /> Back</button>
            <div className={styles.mailIcon}><Mail size={26} /></div>
            <h1 className={styles.authTitle}>Check your email</h1>
            <p className={styles.authSubtitle}>We sent a 6-digit code to <strong>{email}</strong>. It works for 10 minutes. Check Spam if you do not see it.</p>
            {error && <div className={styles.error} role="alert">{error}</div>}
            <CodeInput value={code} onChange={setCode} onComplete={verify} disabled={loading} />
            <button className={`btn-primary ${styles.submitBtn}`} onClick={() => verify()} disabled={loading || code.length !== 6}>
              {loading ? <><Loader2 size={18} className={styles.spin} /> Checking</> : 'Create account'}
            </button>
            <p className={styles.link}>
              {resend.left > 0 ? <>Send a new code in {resend.left}s</> : <button className={styles.linkBtn} onClick={() => start()}>Send a new code</button>}
            </p>
          </>
        )}
      </motion.div>
    </div>
  );
}
