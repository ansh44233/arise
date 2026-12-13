'use client';

import { useRef } from 'react';
import styles from '@/app/login/login.module.css';

/** Six boxes for a one-time code. Typing, Backspace and pasting the whole code all work. */
export default function CodeInput({ value, onChange, onComplete, disabled }: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  disabled?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const set = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, 6);
    onChange(clean);
    if (clean.length === 6) onComplete?.(clean);
    return clean;
  };

  return (
    <div className={styles.codeRow} role="group" aria-label="6-digit code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={el => { refs.current[i] = el; }}
          className={styles.codeBox}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          maxLength={6}
          value={d}
          disabled={disabled}
          autoFocus={i === 0}
          onChange={e => {
            const typed = e.target.value.replace(/\D/g, '');
            if (!typed) return;
            if (typed.length > 1) { const v = set(value.slice(0, i) + typed); refs.current[Math.min(v.length, 5)]?.focus(); return; }
            const v = set((value.slice(0, i) + typed + value.slice(i + 1)).slice(0, 6));
            if (i < 5 && v.length > i) refs.current[i + 1]?.focus();
          }}
          onKeyDown={e => {
            if (e.key === 'Backspace') {
              e.preventDefault();
              if (d) set(value.slice(0, i) + value.slice(i + 1));
              else if (i > 0) { set(value.slice(0, i - 1) + value.slice(i)); refs.current[i - 1]?.focus(); }
            } else if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
            else if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus();
          }}
          onPaste={e => {
            e.preventDefault();
            const v = set(e.clipboardData.getData('text'));
            refs.current[Math.min(v.length, 5)]?.focus();
          }}
        />
      ))}
    </div>
  );
}
