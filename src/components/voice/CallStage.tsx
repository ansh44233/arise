'use client';

import { useEffect, useRef, useState } from 'react';
import { Headphones, HeadphoneOff, Maximize2, Mic, MicOff, Minimize2, Phone, PhoneOff, Video } from 'lucide-react';
import LiveVoiceRoom from './LiveVoiceRoom';
import type { LiveKitVoice } from '@/lib/voice/useLiveKitVoice';
import styles from './CallStage.module.css';

export interface CallPeer { id: string; username: string; displayName?: string | null; avatarUrl?: string | null }
export interface LkCall {
  callId?: string;
  peer: CallPeer;
  type: 'voice' | 'video';
  phase: 'outgoing' | 'incoming' | 'connecting' | 'live';
  startedAt?: number;
}

function Avatar({ peer, size }: { peer: CallPeer; size: number }) {
  return (
    <div className={styles.avatar} style={{ width: size, height: size, backgroundImage: peer.avatarUrl ? `url(${peer.avatarUrl})` : undefined, fontSize: size * 0.4 }}>
      {!peer.avatarUrl && peer.username.charAt(0).toUpperCase()}
    </div>
  );
}

function useClock(startedAt?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  if (!startedAt) return '';
  const s = Math.max(0, Math.floor((now - startedAt) / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mm.slice(-2)}:${ss}` : `${mm}:${ss}`;
}

/**
 * Everything about a 1:1 call: the ringing card, the full call view and the small floating panel
 * that stays on screen (with mute, deafen and hang up) while you keep using the app.
 */
export default function CallStage({ call, voice, minimized, onMinimize, onAccept, onDecline, onHangup, onError }: {
  call: LkCall;
  voice: LiveKitVoice;
  minimized: boolean;
  onMinimize: (v: boolean) => void;
  onAccept: (withVideo: boolean) => void;
  onDecline: () => void;
  onHangup: () => void;
  onError: (msg: string) => void;
}) {
  const clock = useClock(call.startedAt);
  const name = call.peer.displayName || call.peer.username;
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  if (call.phase === 'incoming') {
    return (
      <div className={styles.incoming} role="alertdialog" aria-label={`Incoming call from ${name}`}>
        <div className={styles.ringAvatar}><Avatar peer={call.peer} size={64} /></div>
        <div className={styles.incomingText}>
          <strong>{name}</strong>
          <span>Incoming {call.type === 'video' ? 'video' : 'voice'} call</span>
        </div>
        <div className={styles.incomingBtns}>
          <button className={styles.decline} onClick={onDecline} aria-label="Decline"><PhoneOff size={20} /></button>
          {call.type === 'video' && <button className={styles.accept} onClick={() => onAccept(true)} aria-label="Accept with video"><Video size={20} /></button>}
          <button className={styles.accept} onClick={() => onAccept(false)} aria-label="Accept"><Phone size={20} /></button>
        </div>
      </div>
    );
  }

  if (call.phase === 'outgoing' || call.phase === 'connecting') {
    return (
      <div className={styles.dialing} role="dialog" aria-label={`Calling ${name}`}>
        <div className={styles.dialCard}>
          <div className={styles.ringAvatar}><Avatar peer={call.peer} size={110} /></div>
          <h2>{name}</h2>
          <p>{call.phase === 'outgoing' ? 'Calling…' : 'Connecting…'}</p>
          <button className={styles.hangupBig} onClick={onHangup} aria-label="Cancel call"><PhoneOff size={24} /></button>
        </div>
      </div>
    );
  }

  const micOn = voice.local.micOn;
  const deaf = voice.local.deafened;
  const safe = (fn: () => Promise<void>) => { fn().catch(err => onError((err as Error)?.message || 'Failed')); };

  if (minimized) {
    return (
      <div
        className={styles.mini}
        style={pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
        onPointerDown={e => {
          if ((e.target as HTMLElement).closest('button')) return;
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          if (!drag.current) return;
          const x = Math.min(window.innerWidth - 80, Math.max(8, e.clientX - drag.current.dx));
          const y = Math.min(window.innerHeight - 60, Math.max(8, e.clientY - drag.current.dy));
          setPos({ x, y });
        }}
        onPointerUp={() => { drag.current = null; }}
        role="region"
        aria-label={`Call with ${name}`}
      >
        <button className={styles.miniInfo} onClick={() => onMinimize(false)} aria-label="Open call">
          <Avatar peer={call.peer} size={36} />
          <span className={styles.miniText}><strong>{name}</strong><em>{voice.status === 'reconnecting' ? 'Reconnecting…' : clock}</em></span>
        </button>
        <button className={`${styles.miniBtn} ${!micOn ? styles.miniOff : ''}`} onClick={() => safe(voice.toggleMic)} aria-label={micOn ? 'Mute' : 'Unmute'}>{micOn ? <Mic size={17} /> : <MicOff size={17} />}</button>
        <button className={`${styles.miniBtn} ${deaf ? styles.miniOff : ''}`} onClick={() => safe(voice.toggleDeafen)} aria-label={deaf ? 'Undeafen' : 'Deafen'}>{deaf ? <HeadphoneOff size={17} /> : <Headphones size={17} />}</button>
        <button className={styles.miniBtn} onClick={() => onMinimize(false)} aria-label="Expand"><Maximize2 size={16} /></button>
        <button className={`${styles.miniBtn} ${styles.miniHang}`} onClick={onHangup} aria-label="Hang up"><PhoneOff size={17} /></button>
      </div>
    );
  }

  return (
    <div className={styles.full} role="dialog" aria-label={`Call with ${name}`}>
      <div className={styles.fullBar}>
        <Avatar peer={call.peer} size={28} />
        <strong>{name}</strong>
        <span className={styles.clock}>{clock}</span>
        <button className={styles.minBtn} onClick={() => onMinimize(true)} aria-label="Minimize call"><Minimize2 size={16} /> Keep chatting</button>
      </div>
      <LiveVoiceRoom voice={voice} channelName={`Call with ${name}`} kind="call" onLeave={onHangup} onError={onError} />
    </div>
  );
}
