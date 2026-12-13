'use client';

import { useEffect, useRef, useState } from 'react';
import type { VideoTrack } from 'livekit-client';
import { Camera, CameraOff, Headphones, Maximize, MicOff, Mic, Monitor, MonitorOff, PhoneOff, Radio, Volume2, Wifi, X } from 'lucide-react';
import { getClass } from '@/lib/classes';
import { STREAM_QUALITIES, type LiveKitVoice, type StreamQuality, type VoiceParticipant } from '@/lib/voice/useLiveKitVoice';
import styles from './LiveVoiceRoom.module.css';

function TrackVideo({ track, mirror = false, fit = 'cover' }: { track: VideoTrack; mirror?: boolean; fit?: 'cover' | 'contain' }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => { track.detach(el); };
  }, [track]);
  return <video ref={ref} className={styles.video} style={{ objectFit: fit, transform: mirror ? 'scaleX(-1)' : undefined }} autoPlay playsInline muted />;
}

type Focus = { identity: string; kind: 'screen' | 'camera' } | null;

const QUALITY_BARS: Record<VoiceParticipant['quality'], number> = { excellent: 3, good: 2, poor: 1, lost: 0, unknown: 3 };

export default function LiveVoiceRoom({ voice, channelName, onLeave, onError, kind = 'voice' }: {
  voice: LiveKitVoice;
  channelName: string;
  kind?: 'voice' | 'call';
  onLeave: () => void;
  onError: (message: string) => void;
}) {
  const [focus, setFocus] = useState<Focus>(null);
  const [quality, setQuality] = useState<StreamQuality>('1080p60');
  const [goLiveOpen, setGoLiveOpen] = useState(false);
  const [volumeFor, setVolumeFor] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const { participants, local, status } = voice;
  const streams = participants.filter(p => p.screenTrack);
  const focused = focus && participants.find(p => p.identity === focus.identity);
  const focusTrack = focused ? (focus.kind === 'screen' ? focused.screenTrack : focused.cameraTrack) : null;
  const me = participants.find(p => p.isLocal);

  const run = async (fn: () => Promise<void>, what: string) => {
    try { await fn(); } catch (err) {
      const e = err as Error;
      if (e?.name === 'NotAllowedError') onError(`${what}: permission was blocked by the browser.`);
      else onError(`${what}: ${e?.message || 'failed'}`);
    }
  };

  const fullscreen = () => { stageRef.current?.requestFullscreen?.().catch(() => {}); };

  return (
    <div className={styles.room}>
      <header className={styles.header}>
        <Volume2 size={18} />
        <span className={styles.channelName}>{channelName}</span>
        <span className={styles.livePill}>{status === 'reconnecting' ? 'RECONNECTING' : kind === 'call' ? 'CALL' : 'VOICE'}</span>
        <span className={styles.count}>{participants.length} in room</span>
        {me && (
          <span className={styles.signal} title={`Connection: ${me.quality}`}>
            <Wifi size={14} /> {me.quality === 'unknown' ? 'good' : me.quality}
          </span>
        )}
      </header>

      {focused && focusTrack && (
        <div className={styles.stage} ref={stageRef}>
          <TrackVideo track={focusTrack} fit="contain" mirror={focused.isLocal && focus?.kind === 'camera'} />
          <div className={styles.stageTag}>
            {focus?.kind === 'screen' && <span className={styles.liveBadge}>LIVE</span>}
            {focused.isLocal ? 'You' : focused.name}{focus?.kind === 'screen' ? ' is streaming' : ''}
          </div>
          <div className={styles.stageActions}>
            <button onClick={fullscreen} title="Full screen"><Maximize size={16} /></button>
            <button onClick={() => setFocus(null)} title="Close"><X size={16} /></button>
          </div>
        </div>
      )}

      {streams.length > 0 && (
        <div className={styles.streamRow}>
          {streams.map(p => (
            <button
              key={`s-${p.identity}`}
              className={`${styles.streamCard} ${focus?.identity === p.identity && focus.kind === 'screen' ? styles.streamCardOn : ''}`}
              onClick={() => setFocus({ identity: p.identity, kind: 'screen' })}
            >
              {p.screenTrack && <TrackVideo track={p.screenTrack} />}
              <span className={styles.streamCardTag}><span className={styles.liveBadge}>LIVE</span>{p.isLocal ? 'Your stream' : p.name}</span>
              <span className={styles.watch}>Watch</span>
            </button>
          ))}
        </div>
      )}

      <div className={styles.grid}>
        {participants.map(p => {
          const cls = getClass(p.className);
          const color = cls?.color || '#8b9cff';
          const glow = cls?.glow || 'rgba(139,156,255,0.5)';
          const vol = voice.volumes[p.identity] ?? 1;
          return (
            <div
              key={p.identity}
              className={`${styles.tile} ${p.isSpeaking && !p.micMuted ? styles.speaking : ''}`}
              style={{ ['--cls' as string]: color, ['--clsGlow' as string]: glow }}
              onContextMenu={e => { if (!p.isLocal) { e.preventDefault(); setVolumeFor(volumeFor === p.identity ? null : p.identity); } }}
            >
              {p.cameraTrack ? (
                <button className={styles.tileVideo} onClick={() => setFocus({ identity: p.identity, kind: 'camera' })} title="Enlarge">
                  <TrackVideo track={p.cameraTrack} mirror={p.isLocal} />
                </button>
              ) : (
                <div className={styles.avatarWrap}>
                  <div className={styles.aura} />
                  <div className={styles.avatar} style={p.avatarUrl ? { backgroundImage: `url(${p.avatarUrl})` } : undefined}>
                    {!p.avatarUrl && p.name.charAt(0).toUpperCase()}
                  </div>
                </div>
              )}
              <div className={styles.nameRow}>
                <span className={styles.name}>{p.isLocal ? `${p.name} (you)` : p.name}</span>
                {cls && <span className={styles.cls}>{cls.name}</span>}
                {p.micMuted && <MicOff size={13} className={styles.mutedIcon} />}
                {p.isLocal && local.deafened && <Headphones size={13} className={styles.mutedIcon} />}
                {p.screenTrack && <Radio size={13} className={styles.liveIcon} />}
                <span className={styles.bars} aria-label={`connection ${p.quality}`}>
                  {[1, 2, 3].map(i => <i key={i} className={i <= QUALITY_BARS[p.quality] ? styles.barOn : ''} />)}
                </span>
              </div>
              {!p.isLocal && volumeFor === p.identity && (
                <div className={styles.volume} onClick={e => e.stopPropagation()}>
                  <span>Volume {Math.round(vol * 100)}%</span>
                  <input type="range" min={0} max={200} value={Math.round(vol * 100)} onChange={e => voice.setVolume(p.identity, Number(e.target.value) / 100)} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {participants.length <= 1 && <p className={styles.alone}>Nobody else is here yet. Share the server invite and talk.</p>}
      <p className={styles.hint}>Right-click a person to change their volume.</p>

      <footer className={styles.controls}>
        <button className={!local.micOn ? styles.ctrlRed : ''} onClick={() => run(voice.toggleMic, 'Microphone')} title={local.micOn ? 'Mute' : 'Unmute'}>
          {local.micOn ? <Mic size={20} /> : <MicOff size={20} />}<span>{local.micOn ? 'Mute' : 'Unmute'}</span>
        </button>
        <button className={local.deafened ? styles.ctrlRed : ''} onClick={() => run(voice.toggleDeafen, 'Deafen')} title="Deafen">
          <Headphones size={20} /><span>{local.deafened ? 'Undeafen' : 'Deafen'}</span>
        </button>
        <button className={local.cameraOn ? styles.ctrlOn : ''} onClick={() => run(voice.toggleCamera, 'Camera')} title="Camera">
          {local.cameraOn ? <Camera size={20} /> : <CameraOff size={20} />}<span>Camera</span>
        </button>
        <div className={styles.goLiveWrap}>
          {local.screenOn ? (
            <button className={styles.ctrlLive} onClick={() => run(voice.stopScreenShare, 'Stop stream')} title="Stop streaming">
              <MonitorOff size={20} /><span>Stop Live</span>
            </button>
          ) : (
            <button className={styles.ctrlGoLive} onClick={() => setGoLiveOpen(o => !o)} title="Go Live">
              <Monitor size={20} /><span>Go Live</span>
            </button>
          )}
          {goLiveOpen && !local.screenOn && (
            <div className={styles.goLiveMenu}>
              <div className={styles.goLiveTitle}>Stream quality</div>
              {(Object.keys(STREAM_QUALITIES) as StreamQuality[]).map(q => (
                <label key={q} className={styles.goLiveOption}>
                  <input type="radio" name="lkq" checked={quality === q} onChange={() => setQuality(q)} />
                  {STREAM_QUALITIES[q].label}
                </label>
              ))}
              <button
                className={styles.goLiveStart}
                onClick={() => { setGoLiveOpen(false); run(() => voice.startScreenShare(quality), 'Go Live'); }}
              >
                Choose screen and go live
              </button>
            </div>
          )}
        </div>
        <button className={styles.ctrlLeave} onClick={onLeave} title="Leave">
          <PhoneOff size={20} /><span>Leave</span>
        </button>
      </footer>
    </div>
  );
}
