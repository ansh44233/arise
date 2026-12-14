"use client";

import BimziMark from '@/components/brand/BimziMark';
import { finishOnboarding } from '@/lib/pendingClass';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import styles from './login.module.css';

export default function LoginPage() {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not log in. Try again.');
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      router.push(await finishOnboarding(data.token, data.user.className));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not log in. Try again.');
      setLoading(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authBackdrop} aria-hidden />
      <motion.div className={`glass-panel ${styles.authCard}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className={styles.brand}><BimziMark size={64} animate /><span>BIMZI</span></div>
        <h1 className={styles.authTitle}>Welcome back</h1>
        <p className={styles.authSubtitle}>Veyra kept your place.</p>

        {error && <div className={styles.error} role="alert">{error}</div>}

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.inputGroup}>
            <label className={styles.label} htmlFor="login">Email or username</label>
            <input id="login" className={styles.input} value={login} onChange={e => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
          </div>
          <div className={styles.inputGroup}>
            <div className={styles.labelRow}>
              <label className={styles.label} htmlFor="password">Password</label>
              <Link href="/forgot" className={styles.smallLink}>Forgot password?</Link>
            </div>
            <div className={styles.pwWrap}>
              <input id="password" type={showPw ? 'text' : 'password'} className={styles.input} value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
              <button type="button" className={styles.pwToggle} onClick={() => setShowPw(v => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </div>
          <button type="submit" className={`btn-primary ${styles.submitBtn}`} disabled={loading}>
            {loading ? <><Loader2 size={18} className={styles.spin} /> Logging in</> : 'Log in'}
          </button>
        </form>

        <p className={styles.link}>New to Veyra? <Link href="/register">Create an account</Link></p>
      </motion.div>
    </div>
  );
}
