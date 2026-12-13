'use client';

import { useEffect, useState } from 'react';

/** Seconds left on a resend timer. start(n) restarts it. */
export function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(l => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return { left, start: (n: number) => setLeft(n) };
}
