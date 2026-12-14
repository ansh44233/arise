'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioPresets,
  ConnectionQuality,
  DisconnectReason,
  Participant,
  RemoteParticipant,
  RemoteTrack,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type VideoTrack,
} from 'livekit-client';

export type StreamQuality = '720p30' | '1080p30' | '1080p60';

/** Capture and encoding settings for each Go Live quality choice. */
export const STREAM_QUALITIES: Record<StreamQuality, { label: string; width: number; height: number; fps: number; maxBitrate: number }> = {
  '720p30': { label: '720p 30fps', width: 1280, height: 720, fps: 30, maxBitrate: 2_000_000 },
  '1080p30': { label: '1080p 30fps', width: 1920, height: 1080, fps: 30, maxBitrate: 3_500_000 },
  '1080p60': { label: '1080p 60fps', width: 1920, height: 1080, fps: 60, maxBitrate: 6_000_000 },
};

export interface VoiceParticipant {
  identity: string;
  name: string;
  avatarUrl: string | null;
  className: string | null;
  isLocal: boolean;
  isSpeaking: boolean;
  micMuted: boolean;
  cameraTrack: VideoTrack | null;
  screenTrack: VideoTrack | null;
  quality: 'excellent' | 'good' | 'poor' | 'lost' | 'unknown';
}

export type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

export interface LocalVoiceState {
  micOn: boolean;
  deafened: boolean;
  cameraOn: boolean;
  screenOn: boolean;
}

interface JoinOptions {
  url: string;
  token: string;
  channelId: string;
  inputDeviceId?: string;
  startMuted?: boolean;
}

interface Callbacks {
  onLocalState?: (s: LocalVoiceState) => void;
  onDisconnected?: (reason: string) => void;
  /** The call connected but no microphone could start: you stay in the channel, muted and able to listen. */
  onMicError?: (err: Error) => void;
}

/** Words a person can act on for a microphone that would not start. */
export function micErrorText(err: Error | undefined): string {
  switch (err?.name) {
    case 'NotAllowedError': return 'Microphone is blocked. Allow it for Bimzi (the lock or mic icon in the address bar), then unmute.';
    case 'NotFoundError': return 'No microphone found. Plug one in, then unmute. You can still listen.';
    case 'NotReadableError': return 'Your microphone is busy in another app. Close that app, then unmute. You can still listen.';
    case 'OverconstrainedError': return 'Your saved microphone is not available. Pick one in Settings, Voice, then unmute.';
    default: return `Your microphone could not start${err?.message ? ` (${err.message})` : ''}. You can still listen.`;
  }
}

function parseMeta(p: Participant): { avatarUrl: string | null; className: string | null } {
  try {
    const m = JSON.parse(p.metadata || '{}');
    return { avatarUrl: typeof m.avatarUrl === 'string' ? m.avatarUrl : null, className: typeof m.className === 'string' ? m.className : null };
  } catch {
    return { avatarUrl: null, className: null };
  }
}

function qualityName(q: ConnectionQuality): VoiceParticipant['quality'] {
  switch (q) {
    case ConnectionQuality.Excellent: return 'excellent';
    case ConnectionQuality.Good: return 'good';
    case ConnectionQuality.Poor: return 'poor';
    case ConnectionQuality.Lost: return 'lost';
    default: return 'unknown';
  }
}

function videoOf(p: Participant, source: Track.Source): VideoTrack | null {
  const pub = p.getTrackPublication(source);
  if (!pub || pub.isMuted || !pub.track) return null;
  return pub.track as VideoTrack;
}

function toView(p: Participant, isLocal: boolean): VoiceParticipant {
  const meta = parseMeta(p);
  const mic = p.getTrackPublication(Track.Source.Microphone);
  return {
    identity: p.identity,
    name: p.name || p.identity,
    avatarUrl: meta.avatarUrl,
    className: meta.className,
    isLocal,
    isSpeaking: p.isSpeaking,
    micMuted: !mic || mic.isMuted,
    cameraTrack: videoOf(p, Track.Source.Camera),
    screenTrack: videoOf(p, Track.Source.ScreenShare),
    quality: qualityName(p.connectionQuality),
  };
}

/**
 * One LiveKit voice room for the whole app page. The room stays connected while the user browses other channels,
 * like Discord. Remote audio is played through hidden audio elements owned by this hook.
 */
export function useLiveKitVoice(callbacks: Callbacks = {}) {
  const roomRef = useRef<Room | null>(null);
  const audioElsRef = useRef<Map<string, HTMLMediaElement>>(new Map());
  const volumesRef = useRef<Map<string, number>>(new Map());
  const deafenedRef = useRef(false);
  const callbacksRef = useRef(callbacks);
  useEffect(() => { callbacksRef.current = callbacks; });

  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [channelId, setChannelId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [local, setLocal] = useState<LocalVoiceState>({ micOn: false, deafened: false, cameraOn: false, screenOn: false });
  const [volumes, setVolumes] = useState<Record<string, number>>({});

  const refresh = useCallback(() => {
    const room = roomRef.current;
    if (!room) { setParticipants([]); return; }
    const list = [toView(room.localParticipant, true), ...[...room.remoteParticipants.values()].map(p => toView(p, false))];
    setParticipants(list);
    const lp = room.localParticipant;
    const next: LocalVoiceState = {
      micOn: lp.isMicrophoneEnabled,
      deafened: deafenedRef.current,
      cameraOn: lp.isCameraEnabled,
      screenOn: lp.isScreenShareEnabled,
    };
    setLocal(prev => {
      if (prev.micOn === next.micOn && prev.deafened === next.deafened && prev.cameraOn === next.cameraOn && prev.screenOn === next.screenOn) return prev;
      callbacksRef.current.onLocalState?.(next);
      return next;
    });
  }, []);

  const applyVolume = useCallback((p: RemoteParticipant) => {
    const v = deafenedRef.current ? 0 : (volumesRef.current.get(p.identity) ?? 1);
    p.setVolume(v, Track.Source.Microphone);
    p.setVolume(v, Track.Source.ScreenShareAudio);
  }, []);

  const cleanupAudio = useCallback(() => {
    audioElsRef.current.forEach(el => el.remove());
    audioElsRef.current.clear();
  }, []);

  const leave = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      room.removeAllListeners();
      await room.disconnect(true).catch(() => {});
    }
    cleanupAudio();
    deafenedRef.current = false;
    setStatus('idle');
    setChannelId(null);
    setParticipants([]);
    setLocal({ micOn: false, deafened: false, cameraOn: false, screenOn: false });
  }, [cleanupAudio]);

  const join = useCallback(async ({ url, token, channelId: cid, inputDeviceId, startMuted }: JoinOptions) => {
    if (roomRef.current) await leave();

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      disconnectOnPageLeave: true,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        voiceIsolation: true,
        channelCount: 1,
        deviceId: inputDeviceId || undefined,
      },
      videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
      publishDefaults: {
        audioPreset: AudioPresets.musicHighQuality,
        dtx: true,
        red: true,
        simulcast: true,
        videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
        stopMicTrackOnMute: false,
      },
    });
    roomRef.current = room;
    deafenedRef.current = false;
    setStatus('connecting');
    setChannelId(cid);

    room
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub, participant: RemoteParticipant) => {
        if (track.kind === Track.Kind.Audio) {
          const el = track.attach();
          el.style.display = 'none';
          el.dataset.lkAudio = participant.identity;
          document.body.appendChild(el);
          audioElsRef.current.set(track.sid || `${participant.identity}-${track.source}`, el);
          applyVolume(participant);
        }
        refresh();
      })
      .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Audio) {
          const key = track.sid || '';
          track.detach().forEach(el => el.remove());
          audioElsRef.current.delete(key);
        }
        refresh();
      })
      .on(RoomEvent.ParticipantConnected, (p: RemoteParticipant) => { applyVolume(p); refresh(); })
      .on(RoomEvent.ParticipantDisconnected, refresh)
      .on(RoomEvent.ActiveSpeakersChanged, refresh)
      .on(RoomEvent.TrackMuted, refresh)
      .on(RoomEvent.TrackUnmuted, refresh)
      .on(RoomEvent.TrackPublished, refresh)
      .on(RoomEvent.TrackUnpublished, refresh)
      .on(RoomEvent.LocalTrackPublished, refresh)
      .on(RoomEvent.LocalTrackUnpublished, refresh)
      .on(RoomEvent.ParticipantMetadataChanged, refresh)
      .on(RoomEvent.ConnectionQualityChanged, refresh)
      .on(RoomEvent.Reconnecting, () => setStatus('reconnecting'))
      .on(RoomEvent.Reconnected, () => { setStatus('connected'); refresh(); })
      .on(RoomEvent.Disconnected, (reason) => {
        if (roomRef.current !== room) return;
        roomRef.current = null;
        cleanupAudio();
        setStatus('idle');
        setChannelId(null);
        setParticipants([]);
        callbacksRef.current.onDisconnected?.(reason === undefined ? 'UNKNOWN_REASON' : (DisconnectReason[reason] ?? String(reason)));
      });

    try {
      // Retries cover a dropped first attempt on slow or far-away networks.
      await room.connect(url, token, { autoSubscribe: true, maxRetries: 3, websocketTimeout: 15000, peerConnectionTimeout: 20000 });
    } catch (err) {
      if (roomRef.current === room) roomRef.current = null;
      setStatus('idle');
      setChannelId(null);
      throw err;
    }
    setStatus('connected');
    await room.startAudio().catch(() => {});
    if (!startMuted) {
      // Like Discord: a microphone problem never throws you out of the call.
      // 1) the chosen mic, 2) the system default mic (a saved mic may be unplugged or from another device),
      // 3) stay connected, muted, and say why.
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
      } catch (first) {
        let micErr = first as Error;
        if (inputDeviceId) {
          try {
            await room.localParticipant.setMicrophoneEnabled(true, { ...room.options.audioCaptureDefaults, deviceId: undefined });
            micErr = undefined as unknown as Error;
          } catch (second) {
            micErr = second as Error;
          }
        }
        if (micErr && roomRef.current === room) {
          await room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
          callbacksRef.current.onMicError?.(micErr);
        }
      }
    }
    refresh();
  }, [applyVolume, cleanupAudio, leave, refresh]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const turnOn = !room.localParticipant.isMicrophoneEnabled;
    if (turnOn && deafenedRef.current) {
      deafenedRef.current = false;
      room.remoteParticipants.forEach(applyVolume);
    }
    try {
      await room.localParticipant.setMicrophoneEnabled(turnOn);
    } catch (err) {
      if (!turnOn) throw err;
      // The saved mic may be gone: fall back to the system default before giving up.
      await room.localParticipant.setMicrophoneEnabled(true, { ...room.options.audioCaptureDefaults, deviceId: undefined });
    }
    refresh();
  }, [applyVolume, refresh]);

  const toggleDeafen = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    deafenedRef.current = !deafenedRef.current;
    room.remoteParticipants.forEach(applyVolume);
    if (deafenedRef.current && room.localParticipant.isMicrophoneEnabled) {
      await room.localParticipant.setMicrophoneEnabled(false);
    }
    refresh();
  }, [applyVolume, refresh]);

  const toggleCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    await room.localParticipant.setCameraEnabled(!room.localParticipant.isCameraEnabled);
    refresh();
  }, [refresh]);

  const startScreenShare = useCallback(async (quality: StreamQuality) => {
    const room = roomRef.current;
    if (!room) return;
    const q = STREAM_QUALITIES[quality];
    await room.localParticipant.setScreenShareEnabled(
      true,
      {
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        resolution: { width: q.width, height: q.height, frameRate: q.fps },
        contentHint: q.fps >= 60 ? 'motion' : 'detail',
        systemAudio: 'include',
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include',
      },
      {
        screenShareEncoding: { maxBitrate: q.maxBitrate, maxFramerate: q.fps },
        degradationPreference: q.fps >= 60 ? 'maintain-framerate' : 'maintain-resolution',
      },
    );
    refresh();
  }, [refresh]);

  const stopScreenShare = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    await room.localParticipant.setScreenShareEnabled(false);
    refresh();
  }, [refresh]);

  const setVolume = useCallback((identity: string, volume: number) => {
    const v = Math.max(0, Math.min(2, volume));
    volumesRef.current.set(identity, v);
    setVolumes(prev => ({ ...prev, [identity]: v }));
    const p = roomRef.current?.remoteParticipants.get(identity);
    if (p) applyVolume(p);
  }, [applyVolume]);

  useEffect(() => () => {
    const room = roomRef.current;
    roomRef.current = null;
    room?.removeAllListeners();
    room?.disconnect(true).catch(() => {});
    audioElsRef.current.forEach(el => el.remove());
  }, []);

  return {
    status, channelId, participants, local, volumes,
    join, leave, toggleMic, toggleDeafen, toggleCamera, startScreenShare, stopScreenShare, setVolume,
  };
}

export type LiveKitVoice = ReturnType<typeof useLiveKitVoice>;
