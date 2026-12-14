"use client";

import BimziMark from '@/components/brand/BimziMark';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import CodeInput from '@/components/auth/CodeInput';
import { useCountdown } from '@/components/auth/useCountdown';
import { finishOnboarding } from '@/lib/pendingClass';
import styles from '../login/login.module.css';

export default function ForgotPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const resend = useCountdown();
  const pwOk = password.length >= 8 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/password/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Could not send the code.'); if (data.resendIn) resend.start(data.resendIn); return; }
      setStep('reset'); setCode(''); resend.start(data.resendIn || 60);
    } catch {
      setError('Network error. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Could not reset the password.'); if (data.field === 'code') setCode(''); setLoading(false); return; }
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      router.push(await finishOnboarding(data.token, data.user.className));
    } catch {
      setError('Network error. Check your connection and try again.');
      setLoading(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authBackdrop} aria-hidden />
      <motion.div className={`glass-panel ${styles.authCard}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className={styles.brand}><BimziMark size={64} animate /><span>BIMZI</span></div>
        <div className={styles.mailIcon}><KeyRound size={26} /></div>
        {step === 'email' ? (
          <>
            <h1 className={styles.authTitle}>Forgot your password?</h1>
            <p className={styles.authSubtitle}>Enter your account email and we will send you a code.</p>
            {error && <div className={styles.error} role="alert">{error}</div>}
            <form onSubmit={send} className={styles.form}>
              <div className={styles.inputGroup}>
                <label className={styles.label} htmlFor="email">Email</label>
                <input id="email" type="email" className={styles.input} value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required autoFocus />
              </div>
              <button type="submit" className={`btn-primary ${styles.submitBtn}`} disabled={loading || resend.left > 0}>
                {loading ? <><Loader2 size={18} className={styles.spin} /> Sending</> : resend.left > 0 ? `Wait ${resend.left}s` : 'Send code'}
              </button>
            </form>
          </>
        ) : (
          <>
            <button className={styles.backBtn} onClick={() => { setStep('email'); setError(''); }}><ArrowLeft size={16} /> Back</button>
            <h1 className={styles.authTitle}>Choose a new password</h1>
            <p className={styles.authSubtitle}>If <strong>{email}</strong> has an account, a code is on its way. Check Spam too.</p>
            {error && <div className={styles.error} role="alert">{error}</div>}
            <form onSubmit={reset} className={styles.form}>
              <CodeInput value={code} onChange={setCode} disabled={loading} />
              <div className={styles.inputGroup}>
                <label className={styles.label} htmlFor="password">New password</label>
                <div className={styles.pwWrap}>
                  <input id="password" type={showPw ? 'text' : 'password'} className={styles.input} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" required />
                  <button type="button" className={styles.pwToggle} onClick={() => setShowPw(v => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
                <span className={password && !pwOk ? styles.hintBad : styles.hint}>At least 8 characters, with a letter and a number. You will be logged out everywhere else.</span>
              </div>
              <button type="submit" className={`btn-primary ${styles.submitBtn}`} disabled={loading || code.length !== 6 || !pwOk}>
                {loading ? <><Loader2 size={18} className={styles.spin} /> Saving</> : 'Save and log in'}
              </button>
            </form>
            <p className={styles.link}>
              {resend.left > 0 ? <>Send a new code in {resend.left}s</> : <button className={styles.linkBtn} onClick={() => send()}>Send a new code</button>}
            </p>
          </>
        )}
        <p className={styles.link}><Link href="/login">Back to log in</Link></p>
      </motion.div>
    </div>
  );
}
