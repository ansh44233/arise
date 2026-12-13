'use client';

import { useEffect } from 'react';

/** Registers the service worker so the app can be installed. Needs HTTPS (or localhost). */
export default function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return null;
}
