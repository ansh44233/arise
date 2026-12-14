"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send, Plus, Hash, LogOut, MessageSquare, Users, Mic, MicOff,
  Headphones, Settings, Volume2, Phone, Video, X, UserCheck, ShoppingBag, Gem,
  Check, PhoneOff, Camera, Trash2, Monitor, SmilePlus, Paperclip,
  Reply, CornerUpLeft, PhoneCall, UserPlus, Copy, Link, Menu, Maximize, Pin, Search, Pencil,
  Palette, Bell, Download, ChevronDown, UserMinus, Compass, DoorOpen, MessageSquareText, Timer
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import styles from './app.module.css';
import ClassTag, { classNameColor } from '@/components/world/ClassTag';
import MessageContent from '@/components/chat/MessageContent';
import Attachment from '@/components/chat/Attachment';
import MessageRow, { type RowActions } from '@/components/chat/MessageRow';
import { acceptInvite, OPEN_REALM_KEY, PENDING_INVITE_KEY } from '@/components/invite/InviteCard';
import { inviteCodeFrom } from '@/lib/invite';
import ThreadPanel from '@/components/chat/ThreadPanel';
import ModerationTools from '@/components/chat/ModerationTools';
import RealmModeration from '@/components/chat/RealmModeration';
import chatStyles from '@/components/chat/chat.module.css';
import { checkFile, uploadFile } from '@/lib/upload';
import { SLOWMODE_STEPS, shortWait } from '@/lib/chatRules';
import { mentionsUser } from '@/lib/markdown';
import LiveVoiceRoom from '@/components/voice/LiveVoiceRoom';
import CallStage, { type LkCall, type CallPeer } from '@/components/voice/CallStage';
import { useLiveKitVoice, micErrorText } from '@/lib/voice/useLiveKitVoice';
import { resolveLivekitUrl } from '@/lib/voice/livekitEnv';
import { getClass } from '@/lib/classes';
import ProfileCard from '@/components/profile/ProfileCard';
import ProfileEditor from '@/components/profile/ProfileEditor';
import { hasSeenStory } from '@/lib/pendingClass';
import OpeningScreen from '@/components/world/OpeningScreen';
import BimziMark from '@/components/brand/BimziMark';
import SettingsShell from '@/components/settings/SettingsShell';
import ShopPanel from '@/components/settings/ShopPanel';
import AccountPanel from '@/components/settings/AccountPanel';
import AppearancePanel, { applyAppearance } from '@/components/settings/AppearancePanel';
import SoundsPanel from '@/components/settings/SoundsPanel';
import { playSound, startLoop, stopLoop, unlockSounds } from '@/lib/sfx';
import { levelFromXp, levelProgress, xpForLevel } from '@/lib/progression';

/* ─── Types ─────────────────────────────────────────────── */
interface User {
  id: string;
  username: string;
  email: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  about?: string | null;
  badges?: string | null;
  customStatus?: string | null;
  pronouns?: string | null;
  accentColor?: string | null;
  className?: string | null;
  xp?: number | null;
  displayName?: string | null;
  accentColor2?: string | null;
  profileFrame?: string | null;
  profileEffect?: string | null;
  profileTitle?: string | null;
  bannerPreset?: string | null;
  createdAt?: string | null;
}
interface Friendship { id: string; senderId: string; receiverId: string; status: string; sender: User; receiver: User; }
interface Server { id: string; name: string; ownerId?: string; channels: Channel[]; inviteCode?: string; }
interface Channel { id: string; name: string; type: string; topic?: string | null; slowmodeSec?: number; }
interface ReplyRef { id: string; content: string; fileUrl?: string | null; user: { id: string; username: string; displayName?: string | null } }
interface RealmAccess { isOwner: boolean; canManageChannels: boolean; canManageServer: boolean; canModerate: boolean; }
interface ReactionSummary { emoji: string; userIds: string[]; }
interface Message { id: string; content: string; fileUrl?: string; createdAt: string; channelId?: string; editedAt?: string | null; pinned?: boolean; reactions?: ReactionSummary[]; replyTo?: ReplyRef | null; threadParentId?: string | null; threadCount?: number; pending?: boolean; failed?: string | null; user: { id: string; username: string; displayName?: string | null; avatarUrl?: string; className?: string | null; xp?: number | null }; }

const reactionRecord = (list?: ReactionSummary[]) => Object.fromEntries((list || []).map(r => [r.emoji, r.userIds]));
const reactionsFromMessages = (list: Message[]) => Object.fromEntries(list.filter(m => m.reactions).map(m => [m.id, reactionRecord(m.reactions)]));
interface DirectMessage { id: string; content: string; fileUrl?: string | null; senderId: string; createdAt: string; sender: User; pending?: boolean; failed?: string | null; }
interface OnlineUser { userId: string; username: string; }
interface DmConversationSummary { id: string; userOneId: string; userTwoId: string; messages?: { createdAt: string }[] }
interface RemoteVoicePeer { socketId: string; userId: string; username: string; avatarUrl?: string; stream?: MediaStream; }
interface ServerRole { id: string; name: string; color: string; permissions: string; }

/* ─── Badge SVG Icons ─────────────────────────────────────── */
const BadgeIcons: Record<string, React.FC<{ size?: number }>> = {
  OWNER: ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 2L14.09 8.26L21 9.27L16 14.14L17.18 21.02L12 17.77L6.82 21.02L8 14.14L3 9.27L9.91 8.26L12 2Z" fill="#faa61a" stroke="#faa61a" strokeWidth="1"/>
    </svg>
  ),
  EARLY_SUPPORTER: ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="#5865f2"/>
    </svg>
  ),
  NITRO: ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" fill="#f47fff" opacity="0.2"/>
      <path d="M13 2L4.09 12.6A1 1 0 004.83 14H11v8l8.91-10.6A1 1 0 0019.17 10H13V2z" fill="#f47fff"/>
    </svg>
  ),
  ACTIVE_DEV: ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="18" height="18" rx="4" fill="#23272a" stroke="#57f287" strokeWidth="1.5"/>
      <path d="M8 9l-3 3 3 3M16 9l3 3-3 3M13 7l-2 10" stroke="#57f287" strokeWidth="1.8" strokeLinecap="round"/>
    </svg>
  ),
  STAFF: ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 2L3 7v5c0 5.25 3.75 10.15 9 11.4C17.25 22.15 21 17.25 21 12V7l-9-5z" fill="#eb459e" opacity="0.25"/>
      <path d="M12 2L3 7v5c0 5.25 3.75 10.15 9 11.4C17.25 22.15 21 17.25 21 12V7l-9-5z" stroke="#eb459e" strokeWidth="1.5" fill="none"/>
      <path d="M9 12l2 2 4-4" stroke="#eb459e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  HYPESQUAD: ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" fill="none" stroke="#fee75c" strokeWidth="1.5"/>
      <circle cx="12" cy="12" r="3" fill="#fee75c"/>
    </svg>
  ),
};

const BADGE_MAP: Record<string, { label: string; color: string; bg: string }> = {
  OWNER:          { label: 'Server Owner',    color: '#faa61a', bg: 'rgba(250,166,26,0.15)' },
  EARLY_SUPPORTER:{ label: 'Early Supporter', color: '#5865f2', bg: 'rgba(88,101,242,0.15)' },
  NITRO:          { label: 'Nitro',           color: '#f47fff', bg: 'rgba(244,127,255,0.15)' },
  ACTIVE_DEV:     { label: 'Active Dev',      color: '#57f287', bg: 'rgba(87,242,135,0.15)' },
  STAFF:          { label: 'Bimzi Staff',     color: '#eb459e', bg: 'rgba(235,69,158,0.15)' },
  HYPESQUAD:      { label: 'HypeSquad',       color: '#fee75c', bg: 'rgba(254,231,92,0.15)'  },
};


/* ─── Emoji sets ─────────────────────────────────────────── */
const EMOJIS = [
  '😀','😂','🤣','😍','🥰','😎','🤔','😭','😤','🥳','🎉','🔥','💯','❤️','👍','👎',
  '🙏','💪','😊','😴','🤯','👋','🤝','🎮','🎵','🍕','🚀','💀','👀','😏','🥺','😈',
  '💜','💙','💚','💛','🧡','🤍','🤎','🖤','❣️','💔','✨','⚡','🌊','🎯','🏆','👑',
];

const STICKERS = ['🐶','🐱','🐭','🐹','🦊','🐻','🐼','🐨','🐯','🦁','🐸','🐧','🐦','🦆','🦅',
  '🦋','🐌','🦗','🦂','🐢','🦎','🐍','🐲','🦕','🦖','🦦','🦥','🦨','🦡','🦦'];

let socket: Socket | null = null;



/** CSS variables that tint the whole app in the player's class colour. */
const nowMs = () => Date.now();

/** While the tab is hidden: a desktop notification (if allowed) and an unread count in the tab title. */
let hiddenUnread = 0;
/**
 * The fetched list wins, but keep live messages that arrived after the fetch began
 * (or while it was retrying), so nothing that was just sent disappears.
 */
function mergeLive<T extends { id: string; createdAt: string }>(fetched: T[], shown: T[], live: Set<string>): T[] {
  if (!shown.length || !live.size) return fetched;
  const have = new Set(fetched.map(m => m.id));
  const last = fetched.length ? new Date(fetched[fetched.length - 1].createdAt).getTime() : 0;
  const extra = shown.filter(m => live.has(m.id) && !have.has(m.id) && new Date(m.createdAt).getTime() >= last);
  return extra.length ? [...fetched, ...extra] : fetched;
}

function notifyDesktop(title: string, body: string) {
  if (typeof document === 'undefined' || !document.hidden) return;
  hiddenUnread += 1;
  document.title = `(${hiddenUnread}) Bimzi`;
  if ('Notification' in window && Notification.permission === 'granted') {
    const text = body.startsWith('data:') || body.startsWith('/api/files/') ? 'Sent an attachment' : body.slice(0, 140);
    try { new Notification(title, { body: text, icon: '/icons/icon-192.png', tag: 'bimzi-msg' }); } catch { /* blocked */ }
  }
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && hiddenUnread) { hiddenUnread = 0; document.title = 'Bimzi'; }
  });
}

/** Turns a voice connection error into something a person can act on. */
async function voiceFailureText(err: Error | undefined): Promise<string> {
  const msg = err?.message || '';
  if (/signal connection|Failed to fetch|websocket/i.test(msg)) {
    const health = await fetch('/api/voice/health').then(r => r.json()).catch(() => null);
    if (health && health.ok === false) return 'The voice server is offline right now. Try again in a minute.';
    return 'Could not reach the voice server. Check your internet, or try again in a moment.';
  }
  console.warn('[voice] connect failed:', msg);
  // The signal link worked but audio could not flow: the voice server's media ports (UDP) or TURN relay are not reachable.
  if (/could not establish pc connection|ice|peer/i.test(msg)) return 'Voice reached the server but audio could not connect. The server needs its voice ports open (UDP 50000-50100, TCP 7881) or TURN.';
  if (/not configured/i.test(msg)) return 'Voice is not set up on the server yet.';
  return `Could not connect voice: ${msg || 'unknown error'}`;
}

function auraStyle(className?: string | null): React.CSSProperties {
  const cls = getClass(className);
  if (!cls) return {};
  return { ['--aura' as string]: cls.color, ['--aura-glow' as string]: cls.glow } as React.CSSProperties;
}

export default function AppPage() {
  const router = useRouter();
  const [isAppLoading, setIsAppLoading] = useState(true);
  /** Set once realms, friends, DMs and the first messages are in memory. */
  const [bootDone, setBootDone] = useState(false);
  const bootDoneRef = useRef(false);
  const bootFinishRef = useRef<() => void>(() => {});

  // Like Discord's splash: the opening plays on every load and app start, and hides the loading.
  // It ends when both the animation has had its moment and everything is fetched (at most 7 s).
  useEffect(() => {
    let animDone = false;
    const finish = () => { if (animDone) setIsAppLoading(false); };
    const anim = setTimeout(() => { animDone = true; if (bootDoneRef.current) finish(); }, 2200);
    const cap = setTimeout(() => setIsAppLoading(false), 7000);
    bootFinishRef.current = finish;
    return () => { clearTimeout(anim); clearTimeout(cap); };
  }, []);
  useEffect(() => {
    if (!bootDone) return;
    bootDoneRef.current = true;
    bootFinishRef.current();
  }, [bootDone]);

  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState('');
  
  // Dynamic WebRTC ICE/TURN servers
  const iceServersRef = useRef<RTCIceServer[]>([
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.services.mozilla.com:3478' },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turns:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' }
  ]);

  const [servers, setServers] = useState<Server[]>([]);
  const [activeServer, setActiveServer] = useState<Server | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const activeChannelRef = useRef<Channel | null>(null);
  /** Ids of messages that arrived over the socket, kept when a slower fetch lands. */
  const liveIdsRef = useRef(new Set<string>());
  const activeServerIdRef = useRef<string | null>(null);
  const fetchServersRef = useRef<() => Promise<unknown>>(async () => {});
  const [unread, setUnread] = useState<Record<string, { count: number; mention: boolean }>>({});
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const editDraftRef = useRef('');
  /** Text the edit box starts with; the live draft stays in editDraftRef so typing does not re-render. */
  const [editSeed, setEditSeed] = useState('');
  const rowActionsRef = useRef<RowActions>(null as unknown as RowActions);
  const [showPins, setShowPins] = useState(false);
  const [pins, setPins] = useState<Message[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);
  const [chatError, setChatError] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const openThreadRef = useRef<string | null>(null);
  useEffect(() => { openThreadRef.current = openThreadId; }, [openThreadId]);
  const [realmAccess, setRealmAccess] = useState<RealmAccess | null>(null);
  const [upload, setUpload] = useState<{ name: string; progress: number } | null>(null);
  const [channelEdit, setChannelEdit] = useState<{ channel: Channel; name: string; topic: string; slowmodeSec: number } | null>(null);

  const [friends, setFriends] = useState<User[]>([]);
  const [pendingReceived, setPendingReceived] = useState<Friendship[]>([]);
  const [pendingSent, setPendingSent] = useState<Friendship[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const notificationsRef = useRef(true);
  useEffect(() => { notificationsRef.current = notificationsEnabled; }, [notificationsEnabled]);
  /** Which channel failed to load, so the chat can offer Retry instead of sitting empty. */
  const [msgLoadError, setMsgLoadError] = useState<string | null>(null);

  // Voice & Video device settings & mic test
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputDevice, setSelectedInputDevice] = useState<string>('');
  const [selectedOutputDevice, setSelectedOutputDevice] = useState<string>('');
  const [micTestState, setMicTestState] = useState<'idle' | 'recording' | 'playing'>('idle');
  const [micTestVolume, setMicTestVolume] = useState(0);

  const [addFriendInput, setAddFriendInput] = useState('');
  const [friendStatusMsg, setFriendStatusMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [appToast, setAppToast] = useState<{ text: string; error?: boolean } | null>(null);
  const appToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (text: string, error = false) => {
    setAppToast({ text, error });
    if (appToastTimer.current) clearTimeout(appToastTimer.current);
    appToastTimer.current = setTimeout(() => setAppToast(null), 4200);
  };
  const fetchFriendsRef = useRef<() => void>(() => {});

  const [activeDmUser, setActiveDmUser] = useState<User | null>(null);
  const [dmConversationId, setDmConversationId] = useState<string | null>(null);
  const [dmConversations, setDmConversations] = useState<any[]>([]);
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [newDmMessage, setNewDmMessage] = useState('');

  const fetchDmConversations = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/dms', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) { setDmConversations(data); return data as DmConversationSummary[]; }
      }
    } catch {}
  }, [token]);

  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [serverMembers, setServerMembers] = useState<User[]>([]);

  // Voice channel state
  const [activeVoiceChannelId, setActiveVoiceChannelId] = useState<string | null>(null);
  /** Latest voice channel and user for socket handlers, which live as long as the connection. */
  const voiceChannelRef = useRef<string | null>(null);
  useEffect(() => { voiceChannelRef.current = activeVoiceChannelId; }, [activeVoiceChannelId]);
  const [voiceChannelUsersMap, setVoiceChannelUsersMap] = useState<Record<string, { userId: string; username: string; avatarUrl?: string; socketId?: string }[]>>({});
  const [remoteVoicePeers, setRemoteVoicePeers] = useState<Map<string, RemoteVoicePeer>>(new Map());
  const [speakingUsers, setSpeakingUsers] = useState<Set<string>>(new Set()); // socketIds
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [isCamOn, setIsCamOn] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [activeStreams, setActiveStreams] = useState<Map<string, { socketId: string; userId: string; username: string; stream: MediaStream }>>(new Map());
  const [watchingStreamSocketId, setWatchingStreamSocketId] = useState<string | null>(null);

  // LiveKit (SFU) voice: used when the server has LIVEKIT_* set, otherwise the peer-to-peer mesh below is used.
  const [voiceProvider, setVoiceProvider] = useState<'mesh' | 'livekit'>('mesh');
  const voiceProviderRef = useRef<'mesh' | 'livekit'>('mesh');
  useEffect(() => { voiceProviderRef.current = voiceProvider; }, [voiceProvider]);
  const userRef = useRef<User | null>(null);
  useEffect(() => { userRef.current = user; }, [user]);
  /** Runs after the socket reconnects: refetch the open channel so nothing sent meanwhile is missed. */
  const resyncRef = useRef<() => void>(() => {});
  const voiceProviderUrlRef = useRef('');
  // 1:1 calls over LiveKit (ringing goes through the socket server)
  const [lkCall, setLkCall] = useState<LkCall | null>(null);
  const [callMinimized, setCallMinimized] = useState(false);
  const lkCallRef = useRef<LkCall | null>(null);
  useEffect(() => { lkCallRef.current = lkCall; }, [lkCall]);
  const callEventsRef = useRef<Record<string, (data: never) => void>>({});
  const lkLeaveHandlerRef = useRef<(reason: string) => void>(() => {});
  /** Automatic reconnects since voice last worked; capped so a dead server does not loop forever. */
  const lkRejoinRef = useRef(0);
  const lk = useLiveKitVoice({
    onLocalState: (st) => { setIsMuted(!st.micOn); setIsDeafened(st.deafened); setIsScreenSharing(st.screenOn); setIsCamOn(st.cameraOn); },
    onDisconnected: (reason) => lkLeaveHandlerRef.current(reason),
    onMicError: (err) => showToast(micErrorText(err), true),
  });
  const lkActive = voiceProvider === 'livekit' && lk.status !== 'idle';
  const lkSpeaking = new Set(lk.participants.filter(p => p.isSpeaking && !p.micMuted).map(p => p.identity));

  // WebRTC refs
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenshareStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingVoiceIceCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const speakingTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const audioContextsRef = useRef<Map<string, AudioContext>>(new Map());
  const createPeerConnectionRef = useRef<(peerId: string, peerUserId: string, peerUsername: string, peerAvatarUrl?: string) => RTCPeerConnection>(null as any);

  // DM call state
  const [activeCall, setActiveCall] = useState<{ targetUser: User; type: 'voice' | 'video'; peerSocketId?: string } | null>(null);
  const [incomingCall, setIncomingCall] = useState<{ fromSocketId: string; fromUserId: string; fromUsername: string; type: 'voice' | 'video'; offer: RTCSessionDescriptionInit } | null>(null);
  const [callMicMuted, setCallMicMuted] = useState(false);
  const [callCamOff, setCallCamOff] = useState(false);
  const [callStatus, setCallStatus] = useState<'calling' | 'ringing' | 'connected' | 'reconnecting' | 'failed'>('calling');
  const [callDuration, setCallDuration] = useState(0);
  const [callAudioLevel, setCallAudioLevel] = useState(0);
  const callPcRef = useRef<RTCPeerConnection | null>(null);
  const callPeerSocketIdRef = useRef<string | null>(null);
  const pendingCallIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingDmRemoteIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const callLocalStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const callRemoteAudioRef = useRef<HTMLAudioElement>(null);
  const callAudioAnalyserRef = useRef<AnalyserNode | null>(null);
  const callAudioCtxRef = useRef<AudioContext | null>(null);
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const callAudioAnimRef = useRef<number | null>(null);

  const ringtoneIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startRingtone = useCallback(() => { startLoop('callIncoming'); }, []);
  const stopRingtone = useCallback(() => { stopLoop(); }, []);

  // Global mobile/desktop audio unlock for strict autoplay policies & typing
  useEffect(() => {
    const unlockAudio = () => {
      unlockSounds();
      audioContextsRef.current.forEach(ctx => {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      });
      if (callAudioCtxRef.current && callAudioCtxRef.current.state === 'suspended') {
        callAudioCtxRef.current.resume().catch(() => {});
      }
      document.querySelectorAll('audio').forEach(audio => {
        if (audio.paused) audio.play().catch(() => {});
      });
    };
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  /* ─── Emoji / file ───────────────────────────────────────── */
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiPickerFor, setEmojiPickerFor] = useState<'msg' | 'dm'>('msg');
  const [reactionTargetMsgId, setReactionTargetMsgId] = useState<string | null>(null);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [reactions, setReactions] = useState<Record<string, Record<string, string[]>>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dmFileInputRef = useRef<HTMLInputElement>(null);
  const [showMsgEmoji, setShowMsgEmoji] = useState(false);
  const [showDmEmoji, setShowDmEmoji] = useState(false);
  const msgInputRef = useRef<HTMLInputElement>(null);
  const dmInputRef = useRef<HTMLInputElement>(null);

  // Profile
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [editAbout, setEditAbout] = useState('');
  const [editBadges, setEditBadges] = useState<string[]>(['EARLY_SUPPORTER']);
  const [editCustomStatus, setEditCustomStatus] = useState('');
  const [editPronouns, setEditPronouns] = useState('');
  const [editAccentColor, setEditAccentColor] = useState('#6366f1');
  const [profileSaveMsg, setProfileSaveMsg] = useState('');

  // UI Modals
  const [showCreateServer, setShowCreateServer] = useState(false);
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [addServerTab, setAddServerTab] = useState<'create' | 'join'>('create');
  const [joinInviteInput, setJoinInviteInput] = useState('');
  const [joinServerError, setJoinServerError] = useState('');
  const [newServerName, setNewServerName] = useState('');
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelType, setNewChannelType] = useState('TEXT');
  const [showMembers, setShowMembers] = useState(true);
  const [isHome, setIsHome] = useState(true);
  const [friendsTab, setFriendsTab] = useState<'online' | 'all' | 'pending' | 'add'>('online');
  const [selectedUserForProfile, setSelectedUserForProfile] = useState<User | null>(null);
  const profilePopupId = selectedUserForProfile?.id;
  useEffect(() => {
    if (!profilePopupId || !token) return;
    let gone = false;
    fetch(`/api/profile?userId=${encodeURIComponent(profilePopupId)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(full => { if (!gone && full?.id) setSelectedUserForProfile(cur => (cur?.id === full.id ? { ...cur, ...full } : cur)); })
      .catch(() => {});
    return () => { gone = true; };
  }, [profilePopupId, token]);
  const [showSettings, setShowSettings] = useState(false);
  const closeSettings = useCallback(() => setShowSettings(false), []);
  const [showServerMenu, setShowServerMenu] = useState(false);
  const [serverActionError, setServerActionError] = useState('');
  const [createChannelError, setCreateChannelError] = useState('');
  const [createServerError, setCreateServerError] = useState('');
  const [renameServerInput, setRenameServerInput] = useState('');
  useEffect(() => { applyAppearance(); }, []);
  const [settingsTab, setSettingsTab] = useState('account');
  const [settingsDirect, setSettingsDirect] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dmMessagesEndRef = useRef<HTMLDivElement>(null);

  /* ─── Auth check ─────────────────────────────────────────── */
  useEffect(() => {
    const t = localStorage.getItem('token');
    const u = localStorage.getItem('user');
    if (!t || !u) { router.replace(hasSeenStory() ? '/login' : '/welcome'); return; }
    setToken(t);
    const pu = JSON.parse(u);
    setUser(pu);
    setEditAvatarUrl(pu.avatarUrl || '');
    setEditBannerUrl(pu.bannerUrl || '');
    setEditAbout(pu.about || '');
    setEditBadges(pu.badges ? pu.badges.split(',').filter(Boolean) : ['EARLY_SUPPORTER']);
    setEditCustomStatus(pu.customStatus || '');
    setEditPronouns(pu.pronouns || '');
    setEditAccentColor(pu.accentColor || '#6366f1');

    // New accounts go through the story and class choice first; also refreshes class + XP.
    // Refresh the cached user with the saved profile (display name, frame, theme...)
    fetch('/api/profile', { headers: { Authorization: `Bearer ${t}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(full => {
        if (!full?.id) return;
        setUser(prev => {
          if (!prev || prev.id !== full.id) return prev;
          const next = { ...prev, ...full };
          localStorage.setItem('user', JSON.stringify(next));
          return next;
        });
      })
      .catch(() => {});

    fetch('/api/onboarding', { headers: { Authorization: `Bearer ${t}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data) return;
        if (!data.onboarded) { router.replace('/welcome'); return; }
        setUser(prev => {
          if (!prev) return prev;
          const next = { ...prev, className: data.className, xp: data.xp };
          localStorage.setItem('user', JSON.stringify(next));
          return next;
        });
      })
      .catch(() => {});


    fetch('/api/voice/config')
      .then(r => r.json())
      .then(data => {
        if (data?.provider === 'livekit' && typeof data.url === 'string') {
          voiceProviderUrlRef.current = data.url;
          setVoiceProvider('livekit');
        }
      })
      .catch(() => {});

    // Fetch dynamic WebRTC ICE/TURN credentials
    fetch('/api/webrtc/ice')
      .then(r => r.json())
      .then(data => {
        if (data.iceServers) {
          iceServersRef.current = data.iceServers;
        }
      })
      .catch(err => console.error('Failed to load dynamic WebRTC config:', err));
  }, [router]);

  /* ─── WebRTC helpers ─────────────────────────────────────── */
  const setupSpeakingDetection = useCallback((peerId: string, stream: MediaStream) => {
    try {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      audioContextsRef.current.set(peerId, audioCtx);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let running = true;
      let isSpeaking = false;
      let stopTimer: ReturnType<typeof setTimeout> | null = null;

      const check = () => {
        if (!running) return;
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;

        if (avg > 18) {
          if (!isSpeaking) {
            isSpeaking = true;
            setSpeakingUsers(prev => new Set(prev).add(peerId));
          }
          if (stopTimer) clearTimeout(stopTimer);
          stopTimer = setTimeout(() => {
            isSpeaking = false;
            setSpeakingUsers(prev => {
              const n = new Set(prev);
              n.delete(peerId);
              return n;
            });
          }, 500);
        }
        if (running) setTimeout(check, 100);
      };
      check();
      return () => { running = false; if (stopTimer) clearTimeout(stopTimer); audioCtx.close(); };
    } catch { /* ignore */ }
  }, []);

  const createPeerConnection = useCallback((peerId: string, peerUserId: string, peerUsername: string, peerAvatarUrl?: string) => {
    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current, iceCandidatePoolSize: 10 });

    localStreamRef.current?.getTracks().forEach(track => {
      const sender = pc.addTrack(track, localStreamRef.current!);
      if (track.kind === 'audio') {
        try {
          const params = sender.getParameters();
          if (!params.encodings) params.encodings = [{}];
          params.encodings[0].maxBitrate = 64000; // 64kbps HD Voice
          sender.setParameters(params).catch(() => {});
        } catch {}
      }
    });

    pc.onicecandidate = (e) => {
      if (e.candidate && socket && user) {
        socket.emit('webrtc-signal', { to: peerId, fromUserId: user.id, fromUsername: user.username, signal: { type: 'ice', candidate: e.candidate } });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);

      if (e.track.kind === 'video') {
        setActiveStreams(prev => {
          const next = new Map(prev);
          next.set(peerId, { socketId: peerId, userId: peerUserId, username: peerUsername, stream });
          return next;
        });
        setWatchingStreamSocketId(peerId);
      } else {
        let audioEl = document.getElementById(`audio-${peerId}`) as HTMLAudioElement;
        if (!audioEl) {
          audioEl = document.createElement('audio');
          audioEl.id = `audio-${peerId}`;
          audioEl.autoplay = true;
          audioEl.setAttribute('playsinline', 'true');
          document.body.appendChild(audioEl);
        }
        audioEl.srcObject = stream;
        audioEl.play().catch(() => {});

        setRemoteVoicePeers(prev => {
          const next = new Map(prev);
          const existing = next.get(peerId) || { socketId: peerId, userId: peerUserId, username: peerUsername, avatarUrl: peerAvatarUrl };
          next.set(peerId, { ...existing, stream });
          return next;
        });
        setupSpeakingDetection(peerId, stream);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        peerConnectionsRef.current.delete(peerId);
        pendingVoiceIceCandidatesRef.current.delete(peerId);
      }
    };

    return pc;
  }, [user, setupSpeakingDetection]);

  createPeerConnectionRef.current = createPeerConnection;

  /* ─── Socket + WebRTC events ─────────────────────────────── */
  useEffect(() => {
    if (!token || !user) return;
    // One connection for the whole session: it lives as long as the login, not as long as a
    // profile object, so saving a profile or switching channels never drops voice or chat.
    socket = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      auth: { token },
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
    });
    let connectedBefore = false;

    socket.on('connect', () => {
      const me = userRef.current || user;
      socket?.emit('user-online', { userId: me.id, username: me.username, avatarUrl: me.avatarUrl });
      // The server keeps my voice seat for a short grace period; this claims it again after a blip.
      const vc = voiceChannelRef.current;
      if (vc && !vc.startsWith('dm_')) {
        socket?.emit('voice-join', { channelId: vc, userId: me.id, username: me.username, avatarUrl: me.avatarUrl, sfu: voiceProviderRef.current === 'livekit', rejoin: true });
      }
      const ch = activeChannelRef.current;
      if (ch) socket?.emit('join-channel', ch.id);
      if (connectedBefore) resyncRef.current();
      connectedBefore = true;
    });

    socket.on('online-users-update', (list: OnlineUser[]) => setOnlineUsers(list));

    socket.on('voice-users-update', (data: { channelId: string; users: { userId: string; username: string; avatarUrl?: string; socketId?: string }[] }) => {
      setVoiceChannelUsersMap(prev => ({ ...prev, [data.channelId]: data.users }));
    });

    socket.on('screenshare-started', () => {
      // Real-time screenshare notification
    });

    socket.on('screenshare-stopped', (data: { socketId: string }) => {
      setActiveStreams(prev => {
        const next = new Map(prev);
        next.delete(data.socketId);
        return next;
      });
      setWatchingStreamSocketId(cur => cur === data.socketId ? null : cur);
    });


    socket.on('new-message', (message: Message) => {
      const msgUserId = message.user?.id || (message as unknown as { userId?: string }).userId;
      const isMention = Boolean(user.username && mentionsUser(message.content || '', user.username));
      const current = activeChannelRef.current;
      const inView = !message.channelId || message.channelId === current?.id;
      if (msgUserId !== user.id && isMention) notifyDesktop(`${message.user?.displayName || message.user?.username || 'Someone'} mentioned you`, message.content || 'Attachment');
      if (message.threadParentId) {
        // Thread replies live in the thread panel; the channel only shows the reply count.
        const pid = message.threadParentId;
        if (inView && openThreadRef.current !== pid) setMessages(prev => prev.map(m => m.id === pid ? { ...m, threadCount: (m.threadCount || 0) + 1 } : m));
        if (msgUserId !== user.id && notificationsRef.current && isMention) playSound('mention');
        return;
      }
      if (inView) {
        liveIdsRef.current.add(message.id);
        if (liveIdsRef.current.size > 500) liveIdsRef.current = new Set([...liveIdsRef.current].slice(-200));
        setMessages(prev => prev.some(m => m.id === message.id) ? prev : [...prev, message]);
        setReactions(prev => ({ ...prev, ...reactionsFromMessages([message]) }));
      } else if (msgUserId !== user.id && message.channelId) {
        const cid = message.channelId;
        setUnread(u => ({ ...u, [cid]: { count: (u[cid]?.count || 0) + 1, mention: Boolean(u[cid]?.mention) || isMention } }));
      }
      if (msgUserId !== user.id && notificationsRef.current && (inView || isMention)) {
        playSound(isMention ? 'mention' : 'message');
      }
    });

    socket.on('channel-event', ({ type, payload }: { channelId: string; type: string; payload: Record<string, unknown> }) => {
      if (type === 'message-edited') {
        const { id, content, editedAt } = payload as { id: string; content: string; editedAt: string };
        setMessages(prev => prev.map(m => m.id === id ? { ...m, content, editedAt } : m));
      } else if (type === 'message-deleted') {
        const { id } = payload as { id: string };
        setMessages(prev => prev.filter(m => m.id !== id));
        setPins(prev => prev.filter(m => m.id !== id));
      } else if (type === 'reactions-updated') {
        const { messageId, reactions: list } = payload as { messageId: string; reactions: ReactionSummary[] };
        setReactions(prev => ({ ...prev, [messageId]: reactionRecord(list) }));
      } else if (type === 'channel-updated') {
        const next = payload as unknown as Channel;
        setChannels(prev => prev.map(c => c.id === next.id ? { ...c, ...next } : c));
        setActiveChannel(cur => cur?.id === next.id ? { ...cur, ...next } : cur);
      } else if (type === 'pin-updated') {
        const { id, pinned } = payload as { id: string; pinned: boolean };
        setMessages(prev => prev.map(m => m.id === id ? { ...m, pinned } : m));
        if (!pinned) setPins(prev => prev.filter(m => m.id !== id));
      }
    });

    socket.on('new-dm', (data: { conversationId: string; message: DirectMessage }) => {
      setDmConversationId(cur => {
        if (cur && data.conversationId === cur) {
          setDmMessages(prev => prev.some(m => m.id === data.message.id) ? prev : [...prev, data.message]);
        }
        return cur;
      });
      if (user && data.message.senderId !== user.id && notificationsRef.current) {
        playSound('dm');
      }
      if (user && data.message.senderId !== user.id) {
        notifyDesktop(data.message.sender?.displayName || data.message.sender?.username || 'New message', data.message.content || 'Attachment');
      }
    });

    socket.on('friend-request-received', ({ friendship }: { friendship?: { sender?: { username?: string; displayName?: string | null } } }) => {
      fetchFriendsRef.current();
      const who = friendship?.sender?.displayName || friendship?.sender?.username;
      showToast(who ? `${who} sent you a friend request` : 'New friend request');
      playSound('friendRequest');
    });
    // A moderator kicked, banned or timed me out: refresh my realm list and say so.
    socket.on('realm-moderated', ({ serverId, action }: { serverId: string; action: string }) => {
      void fetchServersRef.current();
      if (action === 'kick' || action === 'ban') {
        if (activeServerIdRef.current === serverId) { setActiveServer(null); setActiveChannel(null); setIsHome(true); }
        showToast(action === 'ban' ? 'You were banned from a realm.' : 'You were removed from a realm.', true);
      } else if (action === 'timeout') {
        showToast('A moderator timed you out in a realm.', true);
      }
    });
    socket.on('friend-request-updated', ({ action }: { action?: string }) => {
      fetchFriendsRef.current();
      if (action === 'ACCEPT') { showToast('A friend request was accepted'); playSound('friendAccepted'); }
    });

    socket.on('profile-updated', ({ user: updated }: { user: User }) => {
      if (user?.id === updated.id) setUser(updated);
      setServerMembers(prev => prev.map(m => m.id === updated.id ? { ...m, ...updated } : m));
      setFriends(prev => prev.map(f => f.id === updated.id ? { ...f, ...updated } : f));
      setOnlineUsers(prev => prev.map(o => o.userId === updated.id ? { ...o, avatarUrl: updated.avatarUrl } : o));
      setSelectedUserForProfile(cur => cur?.id === updated.id ? { ...cur, ...updated } : cur);
      setActiveDmUser(cur => cur?.id === updated.id ? { ...cur, ...updated } : cur);
    });

    // ── Voice WebRTC ──────────────────────────────────────────
    socket.on('voice-new-peer', async ({ socketId, userId, username, avatarUrl }: { socketId: string; userId: string; username: string; avatarUrl?: string }) => {
      if (!user) return;
      const pc = createPeerConnectionRef.current(socketId, userId, username, avatarUrl);
      peerConnectionsRef.current.set(socketId, pc);
      setRemoteVoicePeers(prev => { const n = new Map(prev); n.set(socketId, { socketId, userId, username, avatarUrl }); return n; });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket?.emit('webrtc-signal', { to: socketId, fromUserId: user.id, fromUsername: user.username, signal: { type: 'offer', sdp: offer } });
    });

    socket.on('voice-existing-peer', ({ socketId, userId, username, avatarUrl }: { socketId: string; userId: string; username: string; avatarUrl?: string }) => {
      setRemoteVoicePeers(prev => { const n = new Map(prev); n.set(socketId, { socketId, userId, username, avatarUrl }); return n; });
    });

    socket.on('webrtc-signal', async ({ from, fromUserId, fromUsername, signal }: { from: string; fromUserId: string; fromUsername: string; signal: { type: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } }) => {
      if (!user) return;
      if (signal.type === 'offer' && signal.sdp) {
        let pc = peerConnectionsRef.current.get(from);
        if (!pc) { pc = createPeerConnectionRef.current(from, fromUserId, fromUsername); peerConnectionsRef.current.set(from, pc); }
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket?.emit('webrtc-signal', { to: from, fromUserId: user.id, fromUsername: user.username, signal: { type: 'answer', sdp: answer } });
        // Drain pending ICE candidates
        const pending = pendingVoiceIceCandidatesRef.current.get(from);
        if (pending) {
          for (const cand of pending) {
            try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch { /* ignore */ }
          }
          pendingVoiceIceCandidatesRef.current.delete(from);
        }
      } else if (signal.type === 'answer' && signal.sdp) {
        const pc = peerConnectionsRef.current.get(from);
        if (pc && pc.signalingState !== 'stable') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          // Drain pending ICE candidates
          const pending = pendingVoiceIceCandidatesRef.current.get(from);
          if (pending) {
            for (const cand of pending) {
              try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch { /* ignore */ }
            }
            pendingVoiceIceCandidatesRef.current.delete(from);
          }
        }
      } else if (signal.type === 'ice' && signal.candidate) {
        const pc = peerConnectionsRef.current.get(from);
        if (pc && pc.remoteDescription) {
          try { await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)); } catch { /* ignore */ }
        } else {
          // Queue candidate until remote description is set
          const q = pendingVoiceIceCandidatesRef.current.get(from) || [];
          q.push(signal.candidate);
          pendingVoiceIceCandidatesRef.current.set(from, q);
        }
      }
    });

    socket.on('voice-peer-left', ({ socketId }: { socketId: string }) => {
      peerConnectionsRef.current.get(socketId)?.close();
      peerConnectionsRef.current.delete(socketId);
      pendingVoiceIceCandidatesRef.current.delete(socketId);
      document.getElementById(`audio-${socketId}`)?.remove();
      audioContextsRef.current.get(socketId)?.close();
      audioContextsRef.current.delete(socketId);
      setRemoteVoicePeers(prev => { const n = new Map(prev); n.delete(socketId); return n; });
      setSpeakingUsers(prev => { const n = new Set(prev); n.delete(socketId); return n; });
    });

    // ── DM Call signaling ─────────────────────────────────────
    socket.on('dm-incoming-call', (data: { fromSocketId: string; fromUserId: string; fromUsername: string; offer: RTCSessionDescriptionInit; callType: 'voice' | 'video' }) => {
      setIncomingCall({ fromSocketId: data.fromSocketId, fromUserId: data.fromUserId, fromUsername: data.fromUsername, offer: data.offer, type: data.callType });
      startRingtone();
    });

    socket.on('dm-call-answered', async ({ answer, fromSocketId }: { answer: RTCSessionDescriptionInit; fromSocketId?: string }) => {
      stopLoop('callOutgoing');
      playSound('callConnect');
      if (fromSocketId) {
        callPeerSocketIdRef.current = fromSocketId;
        setActiveCall(prev => prev ? { ...prev, peerSocketId: fromSocketId } : null);
        if (pendingCallIceCandidatesRef.current.length > 0) {
          pendingCallIceCandidatesRef.current.forEach(cand => {
            socket?.emit('dm-call-ice', { toSocketId: fromSocketId, candidate: cand });
          });
          pendingCallIceCandidatesRef.current = [];
        }
      }
      if (callPcRef.current) {
        await callPcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        setCallStatus('connected');
        // Drain pending remote candidates
        if (pendingDmRemoteIceCandidatesRef.current.length > 0) {
          for (const cand of pendingDmRemoteIceCandidatesRef.current) {
            try { await callPcRef.current.addIceCandidate(new RTCIceCandidate(cand)); } catch { /* ignore */ }
          }
          pendingDmRemoteIceCandidatesRef.current = [];
        }
      }
    });

    socket.on('dm-call-ice', async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
      if (callPcRef.current && callPcRef.current.remoteDescription) {
        try { await callPcRef.current.addIceCandidate(new RTCIceCandidate(candidate)); } catch { /* ignore */ }
      } else {
        pendingDmRemoteIceCandidatesRef.current.push(candidate);
      }
    });

    socket.on('dm-call-rejected', () => { stopRingtone(); endCall(); showToast('Call was declined.'); });
    socket.on('dm-call-ended', () => { stopRingtone(); endCall(); });

    // 1:1 calls over LiveKit; handlers live in a ref so they always see the latest state.
    for (const ev of ['call:ringing', 'call:incoming', 'call:accepted', 'call:declined', 'call:cancelled', 'call:ended', 'call:missed', 'call:failed', 'call:taken']) {
      socket.on(ev, (data: unknown) => callEventsRef.current[ev]?.(data as never));
    }

    return () => { socket?.disconnect(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user?.id]);


  /* ─── Data fetching ─────────────────────────────────────── */
  const fetchServers = useCallback(async () => {
    if (!token) return;
    const res = await fetch('/api/servers', { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      router.push('/login');
      return;
    }
    if (res.ok) {
      const list = await res.json();
      setServers(list);
      return list as Server[];
    }
  }, [token, router]);

  useEffect(() => { activeServerIdRef.current = activeServer?.id ?? null; }, [activeServer]);
  // What I may do in the open realm (edit channels, moderate), so only working tools are shown.
  useEffect(() => {
    if (!activeServer || !token) return;
    let alive = true;
    fetch(`/api/servers/${activeServer.id}/access`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(a => { if (alive) setRealmAccess(a); })
      .catch(() => { if (alive) setRealmAccess(null); });
    return () => { alive = false; };
  }, [activeServer, token]);

  useEffect(() => { fetchServersRef.current = fetchServers; }, [fetchServers]);

  // Ask once, on the first click, whether Bimzi may show desktop notifications for mentions and DMs.
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'default') return;
    if (localStorage.getItem('bimzi.notifAsked')) return;
    const ask = () => {
      localStorage.setItem('bimzi.notifAsked', '1');
      void Notification.requestPermission();
    };
    window.addEventListener('pointerdown', ask, { once: true });
    return () => window.removeEventListener('pointerdown', ask);
  }, []);

  const fetchFriends = useCallback(async () => {
    if (!token) return;
    const res = await fetch('/api/friends', { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      router.push('/login');
      return;
    }
    if (res.ok) {
      const d = await res.json();
      setFriends(d.friends || []);
      setPendingReceived(d.pendingReceived || []);
      setPendingSent(d.pendingSent || []);
    }
  }, [token, router]);
  useEffect(() => { fetchFriendsRef.current = fetchFriends; }, [fetchFriends]);


  const fetchServerMembers = useCallback(async (serverId: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/servers/${serverId}/members`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setServerMembers(await res.json());
    } catch { /* ignore */ }
  }, [token]);


  /** Last known messages per channel, so switching channels is instant. */
  const messageCacheRef = useRef(new Map<string, Message[]>());
  const inflightRef = useRef(new Map<string, Promise<Message[] | null>>());
  /** True when the next message list should jump to the bottom instead of scrolling smoothly. */
  const jumpScrollRef = useRef(true);
  const loadChannelMessages = useCallback((channelId: string): Promise<Message[] | null> => {
    const running = inflightRef.current.get(channelId);
    if (running) return running;
    // Up to three tries: a flaky mobile network or a restarting server should not leave an empty channel.
    const attempt = async (): Promise<Message[] | null> => {
      for (let i = 0; i < 3; i++) {
        try {
          const r = await fetch(`/api/channels/${channelId}/messages`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
          if (r.status === 401 || r.status === 403 || r.status === 404) return null; // retrying will not help
          if (r.ok) {
            const data = await r.json();
            if (Array.isArray(data)) {
              messageCacheRef.current.set(channelId, data as Message[]);
              return data as Message[];
            }
          }
        } catch { /* network error: try again */ }
        await new Promise(res => setTimeout(res, 400 * 3 ** i));
      }
      return null;
    };
    const p = attempt().finally(() => { inflightRef.current.delete(channelId); });
    inflightRef.current.set(channelId, p);
    return p;
  }, [token]);
  /** Last known DM conversation per person, so opening a DM is instant. */
  const dmCacheRef = useRef(new Map<string, { id: string; messages: DirectMessage[] }>());
  const openDmRef = useRef<string | null>(null);
  const loadDm = useCallback(async (targetUserId: string): Promise<{ id: string; messages: DirectMessage[] } | null> => {
    for (let i = 0; i < 2; i++) {
      try {
        const res = await fetch(`/api/dms?targetUserId=${encodeURIComponent(targetUserId)}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (res.ok) {
          const c = await res.json();
          const entry = { id: c.id as string, messages: (c.messages || []) as DirectMessage[] };
          dmCacheRef.current.set(targetUserId, entry);
          return entry;
        }
        if (res.status < 500) return null;
      } catch { /* retry once */ }
      await new Promise(r => setTimeout(r, 600));
    }
    return null;
  }, [token]);
  // Start-up: everything the first screens need is fetched while the opening plays, so nothing pops in after it.
  useEffect(() => {
    if (!token) return;
    let alive = true;
    (async () => {
      const [srvs, , convs] = await Promise.all([fetchServers(), fetchFriends(), fetchDmConversations()]);
      if (!alive) return;
      const warm: Promise<unknown>[] = [];
      // The realm I was in last time opens again, with its channels' messages ready.
      const lastId = localStorage.getItem('bimzi.lastRealm');
      const list = Array.isArray(srvs) ? srvs : [];
      const realm = list.find(x => x.id === lastId);
      if (realm && !localStorage.getItem(OPEN_REALM_KEY)) {
        const lastCh = localStorage.getItem('bimzi.lastChannel');
        const texts = (realm.channels || []).filter(c => c.type === 'TEXT');
        const first = texts.find(c => c.id === lastCh) || texts[0];
        if (first) warm.push(loadChannelMessages(first.id));
        texts.filter(c => c !== first).slice(0, 5).forEach(c => warm.push(loadChannelMessages(c.id)));
        setActiveServer(realm);
        if (first) setActiveChannel(first);
        setIsHome(false);
      }
      // The most recent DMs, so opening one is instant.
      const me = userRef.current?.id;
      const recent = (Array.isArray(convs) ? convs : [])
        .filter(c => c.messages?.length)
        .sort((a, b) => (b.messages![0].createdAt > a.messages![0].createdAt ? 1 : -1))
        .slice(0, 6);
      for (const c of recent) {
        const other = c.userOneId === me ? c.userTwoId : c.userOneId;
        warm.push(loadDm(other));
      }
      await Promise.race([Promise.allSettled(warm), new Promise(r => setTimeout(r, 4000))]);
      if (alive) setBootDone(true);
    })().catch(() => { if (alive) setBootDone(true); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  // Remember where I was, to open there next time.
  useEffect(() => {
    if (!bootDone) return; // the start-up above reads it first
    if (activeServer) localStorage.setItem('bimzi.lastRealm', activeServer.id);
    else if (isHome) localStorage.removeItem('bimzi.lastRealm');
  }, [activeServer, isHome, bootDone]);
  // Keep the DM cache in step with what is on screen.
  useEffect(() => {
    const other = openDmRef.current;
    if (other && dmConversationId) dmCacheRef.current.set(other, { id: dmConversationId, messages: dmMessages.filter(m => !m.pending && !m.failed) });
  }, [dmMessages, dmConversationId]);
  useEffect(() => { if (activeChannel?.type === 'TEXT') localStorage.setItem('bimzi.lastChannel', activeChannel.id); }, [activeChannel]);

  /** Warm the cache before a click: on hover, and for every text channel of the open realm. */
  const prefetchChannel = useCallback((channelId: string) => {
    if (!token || messageCacheRef.current.has(channelId)) return;
    void loadChannelMessages(channelId);
  }, [token, loadChannelMessages]);

  // Keep the cache in step with what is on screen (new, edited and deleted messages).
  useEffect(() => {
    const id = activeChannelRef.current?.id;
    if (id && activeChannelRef.current?.type === 'TEXT') messageCacheRef.current.set(id, messages.filter(m => !m.pending && !m.failed));
  }, [messages]);

  useEffect(() => {
    if (!activeServer || !token) return;
    fetch(`/api/servers/${activeServer.id}/channels`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(data => {
        if (!Array.isArray(data)) { setChannels([]); return; }
        setChannels(data);
        // Prefetch a few channels in the background so the first clicks are instant.
        setTimeout(() => { (data as Channel[]).filter(c => c.type === 'TEXT').slice(0, 8).forEach(c => prefetchChannel(c.id)); }, 300);
        setActiveChannel(cur => {
          if (cur && data.some((c: Channel) => c.id === cur.id)) return cur;
          return data.find((c: Channel) => c.type === 'TEXT') || null;
        });
      })
      .catch(() => setChannels([]));
    fetchServerMembers(activeServer.id);
  }, [activeServer, token, fetchServerMembers, prefetchChannel]);

  useEffect(() => { activeChannelRef.current = activeChannel; }, [activeChannel]);
  const activeChannelKey = activeChannel && activeChannel.type === 'TEXT' ? activeChannel.id : null;
  useEffect(() => {
    // Keyed on the channel id: a topic or name change must not wipe the open chat.
    if (!activeChannelKey || !token) return;
    const channelId = activeChannelKey;
    // Show what we already have at once (like Discord), then refresh quietly in the background.
    const cached = messageCacheRef.current.get(channelId);
    jumpScrollRef.current = true;
    setMessages(cached || []);
    setShowPins(false);
    setSearchResults(null);
    setEditingMsgId(null);
    setOpenThreadId(null);
    setUnread(u => { if (!u[channelId]) return u; const n = { ...u }; delete n[channelId]; return n; });
    setMsgLoadError(null);
    void loadChannelMessages(channelId).then(list => {
      if (activeChannelRef.current?.id !== channelId) return; // switched away meanwhile
      if (!list) { if (!cached) setMsgLoadError(channelId); return; }
      jumpScrollRef.current = !cached;
      setMessages(prev => mergeLive(list, prev, liveIdsRef.current));
      setReactions(prev => ({ ...prev, ...reactionsFromMessages(list) }));
    });
    // Stay in the room after leaving the channel so unread dots keep working.
    socket?.emit('join-channel', channelId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChannelKey, token]);

  /** Fetch the open channel again: after a reconnect, or when the person presses Retry. */
  const reloadActiveChannel = useCallback(() => {
    const channelId = activeChannelRef.current?.type === 'TEXT' ? activeChannelRef.current.id : null;
    if (!channelId) return;
    setMsgLoadError(null);
    void loadChannelMessages(channelId).then(list => {
      if (activeChannelRef.current?.id !== channelId) return;
      if (!list) { setMsgLoadError(cur => cur ?? channelId); return; }
      setMessages(prev => mergeLive(list, prev, liveIdsRef.current));
      setReactions(prev => ({ ...prev, ...reactionsFromMessages(list) }));
    });
  }, [loadChannelMessages]);
  useEffect(() => { resyncRef.current = reloadActiveChannel; }, [reloadActiveChannel]);

  // Listen to every text channel of every server, for unread dots and mention badges.
  useEffect(() => {
    if (!socket) return;
    const s = socket;
    const joinAll = () => {
      for (const srv of servers) for (const ch of srv.channels || []) if (ch.type === 'TEXT') s.emit('join-channel', ch.id);
    };
    joinAll();
    s.on('connect', joinAll);
    return () => { s.off('connect', joinAll); };
  }, [servers, token, user]);

  useEffect(() => {
    // Opening a channel lands at the newest message at once; only new messages glide in.
    messagesEndRef.current?.scrollIntoView({ behavior: jumpScrollRef.current ? 'auto' : 'smooth', block: 'end' });
    jumpScrollRef.current = false;
  }, [messages]);
  useEffect(() => { dmMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [dmMessages]);

  /* ─── Voice Channel ─────────────────────────────────────── */
  /** Voice passes fetched on hover, so a click can connect without waiting for the server. */
  const voiceTokenCacheRef = useRef(new Map<string, { at: number; promise: Promise<{ token: string; url?: string }> }>());
  const pendingLeaveRef = useRef<Promise<unknown>>(Promise.resolve());
  const getVoiceToken = (channelId: string, fresh = false): Promise<{ token: string; url?: string }> => {
    const hit = voiceTokenCacheRef.current.get(channelId);
    if (!fresh && hit && nowMs() - hit.at < 60_000) {
      voiceTokenCacheRef.current.delete(channelId); // a pass is used once
      return hit.promise;
    }
    const promise = fetch(`/api/voice/token?channelId=${encodeURIComponent(channelId)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.token) throw new Error(data.error || 'Could not get a voice pass');
        return data as { token: string; url?: string };
      });
    promise.catch(() => voiceTokenCacheRef.current.delete(channelId));
    return promise;
  };
  const prefetchVoiceToken = (channelId: string) => {
    if (voiceProvider !== 'livekit' || !token || activeVoiceChannelId === channelId) return;
    const hit = voiceTokenCacheRef.current.get(channelId);
    if (hit && nowMs() - hit.at < 60_000) return;
    voiceTokenCacheRef.current.set(channelId, { at: nowMs(), promise: getVoiceToken(channelId, true) });
  };
  const joinVoiceChannel = async (channel: Channel) => {
    if (!user || !socket) return;
    if (lkCallRef.current) {
      if (!window.confirm('Leave your call to join this voice channel?')) return;
      hangupLkCall();
    }
    if (activeVoiceChannelId === channel.id) {
      setActiveChannel(channel);
      setIsHome(false);
      return;
    }
    if (activeVoiceChannelId) await leaveVoiceChannel();
    if (voiceProvider === 'livekit') {
      // Optimistic: you are shown in the channel straight away while the voice link connects behind it.
      const joinInfo = {
        channelId: channel.id,
        channelName: channel.name,
        serverName: activeServer?.name || '',
        userId: user.id,
        username: user.username,
        avatarUrl: user.avatarUrl,
        sfu: true,
      };
      setActiveVoiceChannelId(channel.id);
      setActiveChannel(channel);
      setIsHome(false);
      socket.emit('voice-join', joinInfo);
      try {
        const data = await getVoiceToken(channel.id);
        await pendingLeaveRef.current; // finish leaving the previous room first
        await lk.join({ url: resolveLivekitUrl(data.url || voiceProviderUrlRef.current), token: data.token, channelId: channel.id, inputDeviceId: selectedInputDevice || undefined });
      } catch (err: unknown) {
        const error = err as Error;
        socket.emit('voice-leave', { channelId: channel.id, channelName: channel.name, serverName: activeServer?.name || '' });
        setActiveVoiceChannelId(cur => (cur === channel.id ? null : cur));
        showToast(error?.name === 'NotAllowedError' ? 'Microphone is blocked. Allow it in the browser and try again.' : await voiceFailureText(error), true);
      }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
          sampleRate: { ideal: 48000 },
          sampleSize: { ideal: 16 },
          channelCount: { ideal: 1 },
          deviceId: selectedInputDevice ? { exact: selectedInputDevice } : undefined,
        },
        video: false,
      });
      localStreamRef.current = stream;
      stream.getAudioTracks().forEach(t => { t.enabled = !isMuted; });

      // Setup local speaking detection
      setupSpeakingDetection('local', stream);

      setActiveVoiceChannelId(channel.id);
      setActiveChannel(channel);
      setIsHome(false);

      socket.emit('voice-join', {
        channelId: channel.id,
        channelName: channel.name,
        serverName: activeServer?.name || '',
        userId: user.id,
        username: user.username,
        avatarUrl: user.avatarUrl,
      });
    } catch (err: unknown) {
      const error = err as Error;
      if (error.name === 'NotAllowedError') {
        alert('🎤 Microphone access denied! Please allow microphone in your browser settings and try again.');
      } else if (error.name === 'NotFoundError') {
        alert('🎤 No microphone found! Please connect a microphone and try again.');
      } else {
        alert('Could not access microphone: ' + error.message);
      }
    }
  };

  const leaveVoiceChannel = async () => {
    if (!activeVoiceChannelId || !socket) return;
    socket.emit('voice-leave', {
      channelId: activeVoiceChannelId,
      channelName: channels.find(c => c.id === activeVoiceChannelId)?.name,
      serverName: activeServer?.name || '',
    });
    if (voiceProvider === 'livekit') {
      // The UI leaves at once; the voice link closes in the background.
      setActiveVoiceChannelId(null);
      setIsMuted(false);
      setIsDeafened(false);
      setIsScreenSharing(false);
      setIsCamOn(false);
      const leaving = lk.leave().catch(() => undefined);
      pendingLeaveRef.current = leaving;
      await Promise.race([leaving, new Promise(r => setTimeout(r, 0))]);
      return;
    }

    // Stop local stream
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;

    // Stop screenshare
    screenshareStreamRef.current?.getTracks().forEach(t => t.stop());
    screenshareStreamRef.current = null;
    setIsScreenSharing(false);

    // Close all peer connections
    peerConnectionsRef.current.forEach(pc => pc.close());
    peerConnectionsRef.current.clear();

    // Remove audio elements
    remoteVoicePeers.forEach((_, sid) => {
      document.getElementById(`audio-${sid}`)?.remove();
      audioContextsRef.current.get(sid)?.close();
    });
    document.getElementById('audio-local')?.remove();
    audioContextsRef.current.forEach(ctx => ctx.close());
    audioContextsRef.current.clear();

    setRemoteVoicePeers(new Map());
    setSpeakingUsers(new Set());
    setActiveVoiceChannelId(null);
    setIsCamOn(false);
  };

  /** LiveKit gave up on its own retries (long network drop, server restart): get a fresh pass and join again. */
  const rejoinVoice = async (channelId: string) => {
    lkRejoinRef.current += 1;
    showToast('Voice dropped. Reconnecting…');
    try {
      const data = await getVoiceToken(channelId, true);
      if (voiceChannelRef.current !== channelId) return; // left meanwhile
      await lk.join({ url: resolveLivekitUrl(data.url || voiceProviderUrlRef.current), token: data.token, channelId, inputDeviceId: selectedInputDevice || undefined, startMuted: isMuted });
      lkRejoinRef.current = 0;
      showToast('Voice reconnected.');
    } catch {
      if (voiceChannelRef.current !== channelId) return;
      if (lkRejoinRef.current < 3) {
        setTimeout(() => { if (voiceChannelRef.current === channelId) void rejoinVoice(channelId); }, 1500 * lkRejoinRef.current);
      } else {
        lkRejoinRef.current = 0;
        void leaveVoiceChannel();
        showToast('Voice disconnected. Check your connection and join again.', true);
      }
    }
  };



  const toggleMic = () => {
    if (lkActive) { lk.toggleMic().catch(err => showToast(micErrorText(err as Error), true)); return; }
    const newMuted = !isMuted;
    setIsMuted(newMuted);

    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(t => {
        t.enabled = !newMuted;
      });
    }

    peerConnectionsRef.current.forEach(pc => {
      pc.getSenders().forEach(sender => {
        if (sender.track && sender.track.kind === 'audio') {
          sender.track.enabled = !newMuted;
        }
      });
    });

    if (activeVoiceChannelId && socket && user) {
      socket.emit('voice-state-update', {
        channelId: activeVoiceChannelId,
        userId: user.id,
        isMuted: newMuted,
        isDeafened,
      });
    }
  };

  const toggleDeafen = () => {
    if (lkActive) { lk.toggleDeafen().catch(() => {}); return; }
    const newDeafened = !isDeafened;
    setIsDeafened(newDeafened);
    const newMuted = newDeafened ? true : isMuted;
    if (newDeafened) setIsMuted(true);

    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(t => {
        t.enabled = !newMuted;
      });
    }

    peerConnectionsRef.current.forEach(pc => {
      pc.getSenders().forEach(sender => {
        if (sender.track && sender.track.kind === 'audio') {
          sender.track.enabled = !newMuted;
        }
      });
    });

    remoteVoicePeers.forEach((_, socketId) => {
      const audioEl = document.getElementById(`audio-${socketId}`) as HTMLAudioElement;
      if (audioEl) {
        audioEl.muted = newDeafened;
      }
    });

    if (activeVoiceChannelId && socket && user) {
      socket.emit('voice-state-update', {
        channelId: activeVoiceChannelId,
        userId: user.id,
        isMuted: newMuted,
        isDeafened: newDeafened,
      });
    }
  };

  const toggleScreenShare = async () => {
    if (lkActive) {
      try {
        if (lk.local.screenOn) await lk.stopScreenShare();
        else await lk.startScreenShare('1080p60');
      } catch (err) {
        if ((err as Error)?.name !== 'NotAllowedError') showChatError('Go Live: ' + (err as Error).message);
      }
      return;
    }
    if (isScreenSharing) {
      if (screenshareStreamRef.current) {
        screenshareStreamRef.current.getTracks().forEach(t => t.stop());
      }
      peerConnectionsRef.current.forEach(async (pc, targetSocketId) => {
        const senders = pc.getSenders().filter(s => s.track && screenshareStreamRef.current?.getTracks().some(st => st.id === s.track?.id));
        senders.forEach(s => pc.removeTrack(s));
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket?.emit('webrtc-signal', { to: targetSocketId, fromUserId: user?.id, fromUsername: user?.username, signal: { type: 'offer', sdp: offer } });
        } catch {}
      });
      screenshareStreamRef.current = null;
      setIsScreenSharing(false);
      if (activeVoiceChannelId) socket?.emit('screenshare-stop', { channelId: activeVoiceChannelId });
    } else {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: 1920, max: 2560 },
            height: { ideal: 1080, max: 1440 },
            frameRate: { ideal: 60, max: 60 },
          },
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        screenshareStreamRef.current = stream;
        setIsScreenSharing(true);

        peerConnectionsRef.current.forEach(async (pc, targetSocketId) => {
          stream.getTracks().forEach(track => {
            try {
              const sender = pc.addTrack(track, stream);
              const params = sender.getParameters();
              if (!params.encodings) params.encodings = [{}];
              if (track.kind === 'video') params.encodings[0].maxBitrate = 6000000;
              else if (track.kind === 'audio') params.encodings[0].maxBitrate = 512000;
              sender.setParameters(params).catch(() => {});
            } catch {}
          });
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket?.emit('webrtc-signal', { to: targetSocketId, fromUserId: user?.id, fromUsername: user?.username, signal: { type: 'offer', sdp: offer } });
          } catch {}
        });

        if (activeVoiceChannelId) socket?.emit('screenshare-start', { channelId: activeVoiceChannelId, username: user?.username, userId: user?.id });

        stream.getVideoTracks()[0].onended = () => {
          stream.getTracks().forEach(t => t.stop());
          setIsScreenSharing(false);
          screenshareStreamRef.current = null;
          if (activeVoiceChannelId) socket?.emit('screenshare-stop', { channelId: activeVoiceChannelId });
        };
      } catch { /* user cancelled picker */ }
    }
  };

  /* ─── DM Calls ──────────────────────────────────────────── */
  /* ─── 1:1 calls over LiveKit ─────────────────────────────── */
  const peerOf = (u: { id: string; username: string; displayName?: string | null; avatarUrl?: string | null }): CallPeer =>
    ({ id: u.id, username: u.username, displayName: u.displayName ?? null, avatarUrl: u.avatarUrl ?? null });

  const clearLkCall = async (sound: 'callEnd' | null) => {
    stopLoop();
    const had = lkCallRef.current;
    lkCallRef.current = null;
    setLkCall(null);
    setCallMinimized(false);
    if (had && lk.channelId?.startsWith('dm_')) await lk.leave().catch(() => {});
    if (sound) playSound(sound);
  };

  useEffect(() => {
    lkLeaveHandlerRef.current = (reason: string) => {
      const call = lkCallRef.current;
      if (call && (call.phase === 'live' || call.phase === 'connecting')) {
        // A 1:1 call's media link dropped for good: end it on both sides instead of leaving a silent call open.
        if (call.callId) socket?.emit('call:end', { callId: call.callId });
        void clearLkCall('callEnd');
        if (reason !== 'CLIENT_INITIATED') showToast(reason === 'DUPLICATE_IDENTITY' ? 'The call moved to your other device.' : 'Call dropped. Check your connection and call again.', true);
        return;
      }
      const channelId = voiceChannelRef.current;
      if (reason === 'DUPLICATE_IDENTITY') {
        // Same account joined voice on another device or tab; like Discord, voice follows the newest one.
        void leaveVoiceChannel();
        showToast('Voice moved to your other device.');
        return;
      }
      const deliberate = ['CLIENT_INITIATED', 'PARTICIPANT_REMOVED', 'ROOM_DELETED', 'ROOM_CLOSED', 'USER_REJECTED'].includes(reason);
      if (channelId && !channelId.startsWith('dm_') && !deliberate && lkRejoinRef.current < 3) {
        void rejoinVoice(channelId);
        return;
      }
      void leaveVoiceChannel();
      if (reason === 'PARTICIPANT_REMOVED') showToast('You were removed from voice.', true);
    };
  });
  const joinLkCall = async (call: LkCall, withVideo: boolean) => {
    const next: LkCall = { ...call, phase: 'connecting' };
    lkCallRef.current = next; setLkCall(next);
    try {
      if (activeVoiceChannelId) await leaveVoiceChannel();
      const res = await fetch(`/api/voice/dm-token?peerId=${encodeURIComponent(call.peer.id)}`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) throw new Error(data.error || 'Could not start the call');
      await lk.join({ url: resolveLivekitUrl(data.url || voiceProviderUrlRef.current), token: data.token, channelId: data.room, inputDeviceId: selectedInputDevice || undefined });
      if (withVideo) await lk.toggleCamera().catch(() => {});
      if (!lkCallRef.current || lkCallRef.current.peer.id !== call.peer.id) return; // hung up meanwhile
      const live: LkCall = { ...next, phase: 'live', startedAt: nowMs() };
      lkCallRef.current = live; setLkCall(live);
      playSound('callConnect');
    } catch (err) {
      const e = err as Error;
      showToast(e?.name === 'NotAllowedError' ? 'Microphone is blocked. Allow it in the browser and try again.' : await voiceFailureText(e), true);
      if (lkCallRef.current?.callId) socket?.emit('call:end', { callId: lkCallRef.current.callId });
      await clearLkCall(null);
    }
  };

  const startLkCall = (target: User, type: 'voice' | 'video') => {
    if (lkCallRef.current) { showToast('You are already in a call.', true); return; }
    if (!socket?.connected) { showToast('Not connected. Check your internet and try again.', true); return; }
    const call: LkCall = { peer: peerOf(target), type, phase: 'outgoing' };
    lkCallRef.current = call; setLkCall(call);
    socket.emit('call:invite', { toUserId: target.id, type, from: { username: user?.displayName || user?.username, avatarUrl: user?.avatarUrl } });
    startLoop('callOutgoing');
  };

  const hangupLkCall = () => {
    const c = lkCallRef.current;
    if (c?.callId) socket?.emit(c.phase === 'incoming' ? 'call:decline' : 'call:end', { callId: c.callId });
    void clearLkCall(c && c.phase !== 'incoming' ? 'callEnd' : null);
  };

  const acceptLkCall = (withVideo: boolean) => {
    const c = lkCallRef.current;
    if (!c || c.phase !== 'incoming' || !c.callId) return;
    stopLoop('callIncoming');
    socket?.emit('call:accept', { callId: c.callId });
    void joinLkCall(c, withVideo);
  };

  useEffect(() => { callEventsRef.current = {
    'call:ringing': ((d: { callId: string }) => {
      const c = lkCallRef.current;
      if (c && c.phase === 'outgoing') { const n = { ...c, callId: d.callId }; lkCallRef.current = n; setLkCall(n); }
    }) as (data: never) => void,
    'call:incoming': ((d: { callId: string; type: 'voice' | 'video'; from: { id: string; username: string; avatarUrl?: string | null } }) => {
      if (lkCallRef.current) { socket?.emit('call:decline', { callId: d.callId }); return; }
      const known = friends.find(f => f.id === d.from.id);
      const call: LkCall = { callId: d.callId, type: d.type, phase: 'incoming', peer: known ? peerOf(known) : peerOf(d.from) };
      lkCallRef.current = call; setLkCall(call);
      startLoop('callIncoming');
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification(`${call.peer.displayName || call.peer.username} is calling`, { body: 'Open Bimzi to answer.', tag: 'arise-call' }); } catch { /* not allowed */ }
      }
    }) as (data: never) => void,
    'call:accepted': ((d: { callId: string }) => {
      const c = lkCallRef.current;
      if (!c || c.callId !== d.callId) return;
      stopLoop('callOutgoing');
      void joinLkCall(c, c.type === 'video');
    }) as (data: never) => void,
    'call:declined': (() => { const c = lkCallRef.current; void clearLkCall('callEnd'); if (c) showToast(`${c.peer.displayName || c.peer.username} declined the call.`); }) as (data: never) => void,
    'call:cancelled': (() => { const c = lkCallRef.current; const wasIncoming = c?.phase === 'incoming'; void clearLkCall(wasIncoming ? null : 'callEnd'); if (c && wasIncoming) showToast(`Missed call from ${c.peer.displayName || c.peer.username}`); }) as (data: never) => void,
    'call:ended': (() => { if (lkCallRef.current) void clearLkCall('callEnd'); }) as (data: never) => void,
    'call:taken': ((d: { callId: string }) => { const c = lkCallRef.current; if (c?.phase === 'incoming' && c.callId === d.callId) { void clearLkCall(null); showToast('Answered on another device.'); } }) as (data: never) => void,
    'call:missed': (() => { const c = lkCallRef.current; void clearLkCall(null); if (c) showToast(c.phase === 'incoming' ? `Missed call from ${c.peer.displayName || c.peer.username}` : `${c.peer.displayName || c.peer.username} did not answer.`); }) as (data: never) => void,
    'call:failed': ((d: { reason?: string }) => { void clearLkCall(null); showToast(d.reason || 'Could not call.', true); }) as (data: never) => void,
  }; });

  const startCall = async (targetUser: User, type: 'voice' | 'video') => {
    if (!socket || !user) return;
    if (voiceProvider === 'livekit') { startLkCall(targetUser, type); return; }
    try {
      callPeerSocketIdRef.current = null;
      pendingCallIceCandidatesRef.current = [];

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      });
      callLocalStreamRef.current = stream;
      if (localVideoRef.current && type === 'video') {
        localVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current, iceCandidatePoolSize: 10 });
      callPcRef.current = pc;
      stream.getTracks().forEach(t => pc.addTrack(t, stream));

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') setCallStatus('connected');
        else if (state === 'checking') setCallStatus('ringing');
        else if (state === 'disconnected') setCallStatus('reconnecting');
        else if (state === 'failed' || state === 'closed') setCallStatus('failed');
      };

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          const peerSockId = callPeerSocketIdRef.current;
          if (peerSockId) {
            socket?.emit('dm-call-ice', { toSocketId: peerSockId, candidate: e.candidate });
          } else {
            pendingCallIceCandidatesRef.current.push(e.candidate);
          }
        }
      };

      pc.ontrack = (e) => {
        const remoteStream = e.streams[0] || new MediaStream([e.track]);
        let audioEl = callRemoteAudioRef.current || (document.getElementById('dm-call-audio') as HTMLAudioElement);
        if (!audioEl) {
          audioEl = document.createElement('audio');
          audioEl.id = 'dm-call-audio';
          audioEl.autoplay = true;
          audioEl.setAttribute('playsinline', 'true');
          document.body.appendChild(audioEl);
        }
        audioEl.srcObject = remoteStream;
        audioEl.play().catch(() => {});
        if (remoteVideoRef.current && e.track.kind === 'video') {
          remoteVideoRef.current.srcObject = remoteStream;
          remoteVideoRef.current.play().catch(() => {});
        }
        // Setup audio analyser for remote stream
        try {
          const actx = new AudioContext();
          const src = actx.createMediaStreamSource(remoteStream);
          const analyser = actx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          callAudioCtxRef.current = actx;
          callAudioAnalyserRef.current = analyser;
        } catch { /* ignore */ }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socket.emit('dm-call-offer', {
        targetUserId: targetUser.id,
        offer,
        callerName: user.username,
        callType: type,
      });

      setCallStatus('calling');
      setCallDuration(0);
      startLoop('callOutgoing');
      setActiveCall({ targetUser, type });
    } catch (err) {
      console.error('Call error:', err);
      alert('Could not access camera/microphone for call.');
    }
  };

  const answerCall = async () => {
    stopRingtone();
    playSound('callConnect');
    if (!incomingCall || !socket || !user) return;
    try {
      callPeerSocketIdRef.current = incomingCall.fromSocketId;
      pendingCallIceCandidatesRef.current = [];

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: incomingCall.type === 'video',
      });
      callLocalStreamRef.current = stream;
      if (localVideoRef.current && incomingCall.type === 'video') {
        localVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current, iceCandidatePoolSize: 10 });
      callPcRef.current = pc;
      stream.getTracks().forEach(t => pc.addTrack(t, stream));

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') setCallStatus('connected');
        else if (state === 'checking') setCallStatus('ringing');
        else if (state === 'disconnected') setCallStatus('reconnecting');
        else if (state === 'failed' || state === 'closed') setCallStatus('failed');
      };

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          const peerSockId = callPeerSocketIdRef.current;
          if (peerSockId) {
            socket?.emit('dm-call-ice', { toSocketId: peerSockId, candidate: e.candidate });
          } else {
            pendingCallIceCandidatesRef.current.push(e.candidate);
          }
        }
      };

      pc.ontrack = (e) => {
        const remoteStream = e.streams[0] || new MediaStream([e.track]);
        let audioEl = callRemoteAudioRef.current || (document.getElementById('dm-call-audio') as HTMLAudioElement);
        if (!audioEl) {
          audioEl = document.createElement('audio');
          audioEl.id = 'dm-call-audio';
          audioEl.autoplay = true;
          audioEl.setAttribute('playsinline', 'true');
          document.body.appendChild(audioEl);
        }
        audioEl.srcObject = remoteStream;
        audioEl.play().catch(() => {});

        if (remoteVideoRef.current && e.track.kind === 'video') {
          remoteVideoRef.current.srcObject = remoteStream;
          remoteVideoRef.current.play().catch(() => {});
        }
        // Setup audio analyser for remote stream
        try {
          const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioContextClass) {
            const actx = new AudioContextClass();
            if (actx.state === 'suspended') actx.resume().catch(() => {});
            const src = actx.createMediaStreamSource(remoteStream);
            const analyser = actx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            callAudioCtxRef.current = actx;
            callAudioAnalyserRef.current = analyser;
          }
        } catch { /* ignore */ }
      };


      await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('dm-call-answer', { toSocketId: incomingCall.fromSocketId, toUserId: incomingCall.fromUserId, answer });

      const callerUser: User = { id: incomingCall.fromUserId, username: incomingCall.fromUsername, email: '' };
      setCallStatus('connected');
      setCallDuration(0);
      setActiveCall({ targetUser: callerUser, type: incomingCall.type, peerSocketId: incomingCall.fromSocketId });
      setIncomingCall(null);
    } catch (err) {
      console.error('Answer call error:', err);
      alert('Could not access media devices.');
    }
  };

  const rejectCall = () => {
    stopRingtone();
    if (incomingCall && socket) {
      socket.emit('dm-call-reject', { toSocketId: incomingCall.fromSocketId, toUserId: incomingCall.fromUserId });
    }
    setIncomingCall(null);
  };

  const endCall = () => {
    stopRingtone();
    if (callPcRef.current) playSound('callEnd');
    if (callPeerSocketIdRef.current && socket) {
      socket.emit('dm-call-end', { toSocketId: callPeerSocketIdRef.current, toUserId: activeCall?.targetUser.id });
    }
    callPcRef.current?.close();
    callPcRef.current = null;
    callPeerSocketIdRef.current = null;
    pendingCallIceCandidatesRef.current = [];
    pendingDmRemoteIceCandidatesRef.current = [];
    callLocalStreamRef.current?.getTracks().forEach(t => t.stop());
    callLocalStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (callRemoteAudioRef.current) callRemoteAudioRef.current.srcObject = null;
    if (callTimerRef.current) { clearInterval(callTimerRef.current); callTimerRef.current = null; }
    if (callAudioAnimRef.current) { cancelAnimationFrame(callAudioAnimRef.current); callAudioAnimRef.current = null; }
    callAudioCtxRef.current?.close().catch(() => {});
    callAudioCtxRef.current = null;
    callAudioAnalyserRef.current = null;


    setCallDuration(0);
    setCallAudioLevel(0);
    setCallStatus('calling');
    setActiveCall(null);
  };

  // Call duration timer
  useEffect(() => {
    if (activeCall && callStatus === 'connected') {
      callTimerRef.current = setInterval(() => setCallDuration(d => d + 1), 1000);
    } else {
      if (callTimerRef.current) { clearInterval(callTimerRef.current); callTimerRef.current = null; }
    }
    return () => { if (callTimerRef.current) clearInterval(callTimerRef.current); };
  }, [activeCall, callStatus]);

  // Audio level analyser
  useEffect(() => {
    if (!activeCall || callStatus !== 'connected') return;
    const tick = () => {
      if (callAudioAnalyserRef.current) {
        const data = new Uint8Array(callAudioAnalyserRef.current.frequencyBinCount);
        callAudioAnalyserRef.current.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setCallAudioLevel(Math.min(avg / 80, 1)); // normalize 0-1
      }
      callAudioAnimRef.current = requestAnimationFrame(tick);
    };
    callAudioAnimRef.current = requestAnimationFrame(tick);
    return () => { if (callAudioAnimRef.current) cancelAnimationFrame(callAudioAnimRef.current); };
  }, [activeCall, callStatus]);

  const formatCallDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  /* ─── Messages ──────────────────────────────────────────── */
  const jumpToMessage = (id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) { showToast('That message is too far back to show here.', true); return; }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.animate([{ background: 'color-mix(in srgb, var(--aura, #8b7cf6) 22%, transparent)' }, { background: 'transparent' }], { duration: 1600, easing: 'ease-out' });
  };
  const showChatError = (text: string) => { setChatError(text); setTimeout(() => setChatError(''), 4000); };
  /**
   * Sending works like Discord: the message appears at once, the box clears, and the saved copy
   * replaces it when the server answers. A failure keeps the text with Resend and Discard.
   */
  const tmpSeqRef = useRef(0);
  /** The same text to the same place within half a second is a double press, not a second message. */
  const lastSendRef = useRef({ key: '', at: 0 });
  const isDoubleSend = (key: string) => {
    const now = nowMs();
    const dup = lastSendRef.current.key === key && now - lastSendRef.current.at < 500;
    lastSendRef.current = { key, at: now };
    return dup;
  };
  const outboxRef = useRef(new Map<string, { kind: 'channel' | 'dm'; target: string; body: Record<string, unknown> }>());
  const swapSent = <T extends { id: string }>(prev: T[], tmpId: string, saved: T): T[] =>
    prev.some(m => m.id === saved.id) ? prev.filter(m => m.id !== tmpId) : prev.map(m => (m.id === tmpId ? saved : m));
  const deliver = async (tmpId: string) => {
    const job = outboxRef.current.get(tmpId);
    if (!job || !token) return;
    const markFailed = (why: string) => {
      if (job.kind === 'channel') setMessages(prev => prev.map(m => (m.id === tmpId ? { ...m, pending: false, failed: why } : m)));
      else setDmMessages(prev => prev.map(m => (m.id === tmpId ? { ...m, pending: false, failed: why } : m)));
    };
    // The temporary id doubles as a nonce, so a retry can never post the message twice.
    const post = () => fetch(job.kind === 'channel' ? `/api/channels/${job.target}/messages` : '/api/dms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...job.body, nonce: tmpId }),
    });
    let res: Response;
    try {
      res = await post();
    } catch {
      try {
        await new Promise(r => setTimeout(r, 700));
        res = await post();
      } catch {
        markFailed('Not sent: no connection.');
        return;
      }
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.id) {
      markFailed(data?.error ? `Not sent: ${data.error}` : 'Not sent. Try again.');
      return;
    }
    outboxRef.current.delete(tmpId);
    liveIdsRef.current.add(data.id);
    if (job.kind === 'channel') setMessages(prev => swapSent(prev, tmpId, data as Message));
    else setDmMessages(prev => swapSent(prev, tmpId, data as DirectMessage));
  };
  const retrySend = (tmpId: string) => {
    if (!outboxRef.current.has(tmpId)) return;
    setMessages(prev => prev.map(m => (m.id === tmpId ? { ...m, pending: true, failed: null } : m)));
    setDmMessages(prev => prev.map(m => (m.id === tmpId ? { ...m, pending: true, failed: null } : m)));
    void deliver(tmpId);
  };
  const discardFailed = (tmpId: string) => {
    outboxRef.current.delete(tmpId);
    setMessages(prev => prev.filter(m => m.id !== tmpId));
    setDmMessages(prev => prev.filter(m => m.id !== tmpId));
  };
  const newTmpId = () => `tmp-${nowMs().toString(36)}-${(++tmpSeqRef.current).toString(36)}`;


  const sendMessage = async (attachedFile?: string) => {
    if ((!newMessage.trim() && !attachedFile) || !activeChannel || !token || !user) return;
    const content = newMessage.trim() || '📎';
    if (isDoubleSend(`${activeChannel.id}|${content}|${attachedFile || ''}`)) return;
    const tmpId = newTmpId();
    const body = { content, fileUrl: attachedFile, replyToId: replyTo?.id };
    outboxRef.current.set(tmpId, { kind: 'channel', target: activeChannel.id, body });
    const draft: Message = {
      id: tmpId,
      content,
      fileUrl: attachedFile,
      createdAt: new Date(nowMs()).toISOString(),
      channelId: activeChannel.id,
      replyTo: replyTo ? { id: replyTo.id, content: replyTo.content, fileUrl: replyTo.fileUrl, user: replyTo.user } : null,
      pending: true,
      user: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl || undefined, className: user.className, xp: user.xp },
    };
    jumpScrollRef.current = true;
    setMessages(prev => [...prev, draft]);
    setNewMessage('');
    setReplyTo(null);
    await deliver(tmpId);
  };

  const sendDirectMessage = async (attachedFile?: string) => {
    if ((!newDmMessage.trim() && !attachedFile) || !dmConversationId || !activeDmUser || !token || !user) return;
    const content = newDmMessage.trim() || '📎';
    if (isDoubleSend(`${dmConversationId}|${content}|${attachedFile || ''}`)) return;
    const tmpId = newTmpId();
    outboxRef.current.set(tmpId, { kind: 'dm', target: dmConversationId, body: { conversationId: dmConversationId, content, fileUrl: attachedFile } });
    setDmMessages(prev => [...prev, { id: tmpId, content, fileUrl: attachedFile, senderId: user.id, createdAt: new Date(nowMs()).toISOString(), sender: user, pending: true }]);
    setNewDmMessage('');
    await deliver(tmpId);
  };

  const handleFileAttach = (forDm: boolean) => {
    const input = forDm ? dmFileInputRef.current : fileInputRef.current;
    input?.click();
  };

  /** Files go to the server first (with a progress bar), then the message carries a short link instead of the file itself. */
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, forDm: boolean) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await uploadAndSend(file, forDm);
  };
  /** Pasted screenshots and dropped files take the same path as the paperclip. */
  const filesFrom = (list: DataTransferItemList | FileList | null | undefined): File[] => {
    if (!list) return [];
    if ('length' in list && list.length && list[0] instanceof File) return Array.from(list as FileList);
    return Array.from(list as DataTransferItemList).filter(i => i.kind === 'file').map(i => i.getAsFile()).filter((f): f is File => Boolean(f));
  };
  const onComposerPaste = (e: React.ClipboardEvent, forDm: boolean) => {
    const files = filesFrom(e.clipboardData?.items);
    if (!files.length) return; // plain text paste
    e.preventDefault();
    void uploadAndSend(files[0], forDm);
  };
  const onComposerDrop = (e: React.DragEvent, forDm: boolean) => {
    const files = filesFrom(e.dataTransfer?.files);
    if (!files.length) return;
    e.preventDefault();
    void uploadAndSend(files[0], forDm);
  };
  const uploadAndSend = async (file: File, forDm: boolean) => {
    if (!token || upload) return;
    const bad = checkFile(file);
    if (bad) { showToast(bad, true); return; }
    setUpload({ name: file.name, progress: 0 });
    try {
      const up = await uploadFile(file, token, p => setUpload({ name: file.name, progress: p }));
      if (forDm) await sendDirectMessage(up.url);
      else await sendMessage(up.url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed. Try again.', true);
    } finally {
      setUpload(null);
    }
  };

  const isChannelMessage = (msgId: string) => messages.some(m => m.id === msgId);
  const authJson = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const emitChannelEvent = (type: string, payload: unknown) => {
    if (activeChannel) socket?.emit('channel-event', { channelId: activeChannel.id, type, payload });
  };

  const saveEdit = async (msgId: string) => {
    const content = editDraftRef.current.trim();
    if (!content) return;
    const res = await fetch(`/api/messages/${msgId}`, { method: 'PATCH', headers: authJson, body: JSON.stringify({ content }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { showChatError(data.error || 'Could not edit message'); return; }
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, content: data.content, editedAt: data.editedAt } : m));
    emitChannelEvent('message-edited', { id: msgId, content: data.content, editedAt: data.editedAt });
    setEditingMsgId(null);
  };

  const startEdit = (msg: Message) => {
    editDraftRef.current = msg.content;
    setEditSeed(msg.content);
    setEditingMsgId(msg.id);
  };

  const deleteMessage = async (msgId: string) => {
    if (isChannelMessage(msgId)) {
      const res = await fetch(`/api/messages/${msgId}`, { method: 'DELETE', headers: authJson });
      if (!res.ok) { const d = await res.json().catch(() => ({})); showChatError(d.error || 'Could not delete message'); return; }
      emitChannelEvent('message-deleted', { id: msgId });
    }
    setMessages(p => p.filter(m => m.id !== msgId));
    setPins(p => p.filter(m => m.id !== msgId));
  };

  const togglePin = async (msgId: string) => {
    const res = await fetch(`/api/messages/${msgId}/pin`, { method: 'POST', headers: authJson });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { showChatError(data.error || 'Could not pin message'); return; }
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, pinned: data.pinned } : m));
    if (!data.pinned) setPins(prev => prev.filter(m => m.id !== msgId));
    emitChannelEvent('pin-updated', { id: msgId, pinned: data.pinned });
  };

  const openPins = async () => {
    if (!activeChannel) return;
    if (showPins) { setShowPins(false); return; }
    setSearchResults(null);
    const res = await fetch(`/api/channels/${activeChannel.id}/pins`, { headers: authJson });
    setPins(res.ok ? await res.json() : []);
    setShowPins(true);
  };

  const runSearch = async () => {
    const q = searchQuery.trim();
    if (!activeChannel || !q) { setSearchResults(null); return; }
    setShowPins(false);
    const res = await fetch(`/api/channels/${activeChannel.id}/messages?q=${encodeURIComponent(q)}`, { headers: authJson });
    setSearchResults(res.ok ? await res.json() : []);
  };

  const addReaction = (msgId: string, emoji: string) => {
    if (!user) return;
    if (isChannelMessage(msgId)) {
      fetch(`/api/messages/${msgId}/reactions`, { method: 'POST', headers: authJson, body: JSON.stringify({ emoji }) })
        .then(async res => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) { showChatError(data.error || 'Could not react'); return; }
          setReactions(prev => ({ ...prev, [msgId]: reactionRecord(data.reactions) }));
          emitChannelEvent('reactions-updated', { messageId: msgId, reactions: data.reactions });
        })
        .catch(() => {});
    }
    setReactions(prev => {
      const msgReactions = { ...(prev[msgId] || {}) };
      const users = [...(msgReactions[emoji] || [])];
      const idx = users.indexOf(user.id);
      if (idx >= 0) users.splice(idx, 1); else users.push(user.id);
      if (users.length === 0) delete msgReactions[emoji]; else msgReactions[emoji] = users;
      return { ...prev, [msgId]: msgReactions };
    });
  };

  const openDirectMessage = async (targetUser: User) => {
    setIsHome(true); setActiveServer(null); setActiveChannel(null); setActiveDmUser(targetUser);
    openDmRef.current = targetUser.id;
    const cached = dmCacheRef.current.get(targetUser.id);
    if (cached) { setDmConversationId(cached.id); setDmMessages(cached.messages); }
    else setDmMessages([]);
    const fresh = await loadDm(targetUser.id);
    if (fresh && openDmRef.current === targetUser.id) {
      setDmConversationId(fresh.id);
      setDmMessages(prev => mergeLive(fresh.messages, prev, liveIdsRef.current));
    }
  };

  /** Sends a request by exact username; also used from profile popups with a user id. */
  const requestFriend = async (target: { username?: string; userId?: string }) => {
    if (!token) return null;
    try {
      const res = await fetch('/api/friends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(target),
      });
      if (res.status === 401) { localStorage.removeItem('token'); localStorage.removeItem('user'); router.push('/login'); return null; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { error: data.error || `Could not send the request (error ${res.status}).` };
      fetchFriends();
      if (data.targetUser?.id) {
        socket?.emit(data.accepted ? 'friend-request-action' : 'send-friend-request', data.accepted
          ? { targetUserId: data.targetUser.id, action: 'ACCEPT' }
          : { targetUserId: data.targetUser.id, friendship: data.friendship });
      }
      const name = data.targetUser?.displayName || data.targetUser?.username || 'them';
      return { text: data.accepted ? `You and ${name} are now friends.` : `Friend request sent to ${name}.` };
    } catch {
      return { error: 'Network error. Check your connection and try again.' };
    }
  };

  const sendFriendRequest = async () => {
    if (!addFriendInput.trim()) return;
    setFriendStatusMsg(null);
    const r = await requestFriend({ username: addFriendInput.trim() });
    if (!r) return;
    if ('error' in r) setFriendStatusMsg({ text: r.error, error: true });
    else { setFriendStatusMsg({ text: r.text }); setAddFriendInput(''); }
  };

  const handleFriendRequestAction = async (friendshipId: string, action: 'ACCEPT' | 'REJECT') => {
    const res = await fetch('/api/friends', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ friendshipId, action }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      fetchFriends();
      if (data.otherUserId) socket?.emit('friend-request-action', { targetUserId: data.otherUserId, action });
    } else {
      showToast(data.error || 'Could not update the request.', true);
    }
  };

  const removeFriend = async (other: User, label: 'remove' | 'cancel') => {
    if (label === 'remove' && !window.confirm(`Remove ${other.displayName || other.username} from your friends?`)) return;
    const res = await fetch(`/api/friends?userId=${encodeURIComponent(other.id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      fetchFriends();
      socket?.emit('friend-request-action', { targetUserId: other.id, action: 'REJECT' });
    } else {
      showToast('Could not update friends. Try again.', true);
    }
  };

  /** Stores a freshly saved profile and tells everyone else about it. */
  const applySavedProfile = (updated: User) => {
    setUser(updated);
    localStorage.setItem('user', JSON.stringify(updated));
    socket?.emit('user-online', { userId: updated.id, username: updated.username, avatarUrl: updated.avatarUrl });
    socket?.emit('profile-updated', { user: updated });
    if (activeVoiceChannelId) {
      socket?.emit('voice-join', {
        channelId: activeVoiceChannelId,
        channelName: channels.find(c => c.id === activeVoiceChannelId)?.name,
        serverName: activeServer?.name || '',
        userId: updated.id,
        username: updated.username,
        avatarUrl: updated.avatarUrl,
        sfu: voiceProvider === 'livekit',
      });
    }
  };

  const saveProfile = async () => {
    if (!token || !user) return;
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          avatarUrl: editAvatarUrl,
          bannerUrl: editBannerUrl,
          about: editAbout,
          customStatus: editCustomStatus,
          pronouns: editPronouns,
          accentColor: editAccentColor,
          // badges are auto-computed server-side
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setUser(updated);
        localStorage.setItem('user', JSON.stringify(updated));
        // Immediately sync new PFP/avatarUrl across socket online and voice channels
        socket?.emit('user-online', { userId: updated.id, username: updated.username, avatarUrl: updated.avatarUrl });
        socket?.emit('profile-updated', { user: updated });
        if (activeVoiceChannelId) {
          socket?.emit('voice-join', {
            channelId: activeVoiceChannelId,
            channelName: channels.find(c => c.id === activeVoiceChannelId)?.name,
            serverName: activeServer?.name || '',
            userId: updated.id,
            username: updated.username,
            avatarUrl: updated.avatarUrl,
          });
        }
        setProfileSaveMsg('Profile updated! ✨');
        setTimeout(() => setProfileSaveMsg(''), 3000);
      } else {
        const err = await res.json().catch(() => ({}));
        setProfileSaveMsg('Save failed: ' + (err.error || res.status));
        setTimeout(() => setProfileSaveMsg(''), 4000);
      }
    } catch {
      setProfileSaveMsg('Network error. Please try again.');
      setTimeout(() => setProfileSaveMsg(''), 4000);
    }
  };



  const createServer = async () => {
    if (!newServerName.trim() || !token) return;
    setCreateServerError('');
    try {
      const res = await fetch('/api/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: newServerName }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setServers(prev => [...prev, data]);
        setActiveChannel(null);
        setActiveServer(data);
        setIsHome(false);
        setActiveDmUser(null);
        setNewServerName('');
        setShowCreateServer(false);
        setAddServerTab('create');
        showToast(`${data.name} is ready. Invite friends from the realm menu.`);
      } else {
        setCreateServerError(data.error || `Could not create the realm (error ${res.status}).`);
      }
    } catch {
      setCreateServerError('Network error. Check your connection and try again.');
    }
  };

  const isServerOwner = Boolean(activeServer && user && activeServer.ownerId === user.id);
  const inviteLink = (srv: Server) => `${typeof window !== 'undefined' ? window.location.origin : ''}/invite/${srv.inviteCode}`;

  const copyInvite = async (srv: Server) => {
    if (!srv.inviteCode) return;
    try { await navigator.clipboard.writeText(inviteLink(srv)); showToast('Invite link copied'); }
    catch { window.prompt('Copy this invite link', inviteLink(srv)); }
  };

  const updateActiveServer = (srv: Server) => {
    setServers(prev => prev.map(x => x.id === srv.id ? { ...x, ...srv } : x));
    setActiveServer(cur => cur && cur.id === srv.id ? { ...cur, ...srv } : cur);
  };

  const patchServer = async (body: Record<string, unknown>) => {
    if (!activeServer) return false;
    setServerActionError('');
    const res = await fetch(`/api/servers/${activeServer.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setServerActionError(data.error || 'Could not save.'); return false; }
    updateActiveServer(data);
    return true;
  };

  const leaveOrDeleteServer = async () => {
    if (!activeServer) return;
    const owner = isServerOwner;
    const ok = window.confirm(owner
      ? `Delete ${activeServer.name}? Every channel and message in it is removed for everyone. This cannot be undone.`
      : `Leave ${activeServer.name}? You can come back with an invite.`);
    if (!ok) return;
    const res = await fetch(`/api/servers/${activeServer.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setServerActionError(d.error || 'Could not do that.'); return; }
    const goneId = activeServer.id;
    setServers(prev => prev.filter(x => x.id !== goneId));
    setShowServerSettings(false);
    setShowServerMenu(false);
    setActiveServer(null); setActiveChannel(null); setChannels([]); setIsHome(true);
    showToast(owner ? 'Realm deleted' : 'You left the realm');
  };

  const deleteChannel = async (ch: Channel) => {
    if (!activeServer) return;
    if (!window.confirm(`Delete ${ch.type === 'TEXT' ? '#' : ''}${ch.name}? Its messages are removed too.`)) return;
    const res = await fetch(`/api/servers/${activeServer.id}/channels/${ch.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setServerActionError(data.error || 'Could not delete the channel.'); return; }
    setChannels(prev => prev.filter(c => c.id !== ch.id));
    setActiveChannel(cur => (cur?.id === ch.id ? channels.find(c => c.type === 'TEXT' && c.id !== ch.id) || null : cur));
  };

  const openChannelEdit = (ch: Channel) => setChannelEdit({ channel: ch, name: ch.name, topic: ch.topic || '', slowmodeSec: ch.slowmodeSec || 0 });
  const saveChannelEdit = async () => {
    if (!activeServer || !channelEdit) return;
    const { channel, name, topic, slowmodeSec } = channelEdit;
    const body: Record<string, unknown> = {};
    if (name.trim() !== channel.name) body.name = name;
    if (topic.trim() !== (channel.topic || '')) body.topic = topic;
    if (slowmodeSec !== (channel.slowmodeSec || 0)) body.slowmodeSec = slowmodeSec;
    if (!Object.keys(body).length) { setChannelEdit(null); return; }
    const res = await fetch(`/api/servers/${activeServer.id}/channels/${channel.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { showToast(data.error || 'Could not save the channel.', true); return; }
    const next: Channel = { ...channel, name: data.name, topic: data.topic, slowmodeSec: data.slowmodeSec };
    setChannels(prev => prev.map(c => c.id === next.id ? { ...c, ...next } : c));
    setActiveChannel(cur => cur?.id === next.id ? { ...cur, ...next } : cur);
    socket?.emit('channel-event', { channelId: next.id, type: 'channel-updated', payload: next });
    setChannelEdit(null);
    showToast('Channel saved');
  };

  const joinServerByInvite = async () => {
    if (!joinInviteInput.trim() || !token) return;
    setJoinServerError('');
    try {
      const res = await fetch('/api/servers/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ inviteCode: joinInviteInput }),
      });
      if (res.ok) {
        const srv = await res.json();
        setServers(prev => prev.some(x => x.id === srv.id) ? prev : [...prev, srv]);
        setActiveServer(srv);
        setIsHome(false);
        setJoinInviteInput('');
        setShowCreateServer(false);
      } else {
        const err = await res.json();
        setJoinServerError(err.error || 'Failed to join server');
      }
    } catch {
      setJoinServerError('Error joining server');
    }
  };

  const joinServerByCode = async (code: string) => {
    const raw = code.trim();
    if (!raw) return;
    // Extract just the code part if a full URL was pasted
    const extracted = inviteCodeFrom(raw) || raw;
    setJoinServerError('');
    try {
      const res = await fetch('/api/servers/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ inviteCode: extracted }),
      });
      if (res.ok) {
        const srv = await res.json();
        setServers(prev => prev.some(x => x.id === srv.id) ? prev : [...prev, srv]);
        setActiveServer(srv);
        setIsHome(false);
        setJoinInviteInput('');
        setShowCreateServer(false);
        setAddServerTab('create');
      } else {
        const err = await res.json().catch(() => ({}));
        setJoinServerError(err.error || 'Invalid invite code');
      }
    } catch {
      setJoinServerError('Network error. Please try again.');
    }
  };

  // An invite opened while signed out waits in storage; accept it once the app has a login.
  const pendingInviteDone = useRef(false);
  useEffect(() => {
    if (!token || pendingInviteDone.current) return;
    pendingInviteDone.current = true;
    const code = localStorage.getItem(PENDING_INVITE_KEY);
    if (!code) return;
    localStorage.removeItem(PENDING_INVITE_KEY);
    void acceptInvite(code, token).then(r => {
      if ('error' in r) { showToast(r.error, true); return; }
      localStorage.setItem(OPEN_REALM_KEY, r.serverId);
      void fetchServersRef.current();
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  // Open the realm just joined from an invite page or card.
  useEffect(() => {
    const id = localStorage.getItem(OPEN_REALM_KEY);
    if (!id) return;
    const srv = servers.find(x => x.id === id);
    if (!srv) return;
    localStorage.removeItem(OPEN_REALM_KEY);
    setActiveServer(srv);
    setIsHome(false);
    showToast(`Welcome to ${srv.name}!`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servers]);



  const createChannel = async () => {
    if (!newChannelName.trim() || !activeServer || !token) return;
    setCreateChannelError('');
    try {
      const res = await fetch(`/api/servers/${activeServer.id}/channels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: newChannelName, type: newChannelType }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setCreateChannelError(data.error || `Could not create the channel (error ${res.status}).`); return; }
      setChannels(prev => [...prev, data]);
      setServers(prev => prev.map(x => x.id === activeServer.id ? { ...x, channels: [...(x.channels || []), data] } : x));
      if (data.type === 'TEXT') setActiveChannel(data);
      setNewChannelName(''); setNewChannelType('TEXT'); setShowCreateChannel(false);
    } catch {
      setCreateChannelError('Network error. Check your connection and try again.');
    }
  };

  // ── Sound effects for voice state, people joining, Go Live and level ups ──
  const sfxInVoice = Boolean(activeVoiceChannelId);
  const sfxMuted = lkActive ? !lk.local.micOn : isMuted;
  const sfxDeaf = lkActive ? lk.local.deafened : isDeafened;
  const sfxLive = lkActive ? lk.local.screenOn : isScreenSharing;
  const sfxLevel = levelFromXp(user?.xp ?? 0);
  const sfxPeers = activeVoiceChannelId ? (voiceChannelUsersMap[activeVoiceChannelId] || []).map(v => v.userId).filter(id => id !== user?.id).sort().join(',') : '';
  const sfxPrev = useRef({ inVoice: false, muted: false, deaf: false, live: false, level: 0, peers: '', channel: '' as string | null });
  useEffect(() => {
    const p = sfxPrev.current;
    const sameRoom = p.inVoice && sfxInVoice && p.channel === activeVoiceChannelId;
    if (!p.inVoice && sfxInVoice) playSound('voiceJoin');
    else if (p.inVoice && !sfxInVoice) playSound('voiceLeave');
    else if (sameRoom) {
      if (p.deaf !== sfxDeaf) playSound(sfxDeaf ? 'deafen' : 'undeafen');
      else if (p.muted !== sfxMuted) playSound(sfxMuted ? 'mute' : 'unmute');
      if (p.live !== sfxLive) playSound(sfxLive ? 'streamStart' : 'streamStop');
      if (p.peers !== sfxPeers) {
        const before = new Set(p.peers ? p.peers.split(',') : []);
        const after = new Set(sfxPeers ? sfxPeers.split(',') : []);
        if ([...after].some(id => !before.has(id))) playSound('userJoin');
        else if ([...before].some(id => !after.has(id))) playSound('userLeave');
      }
    }
    if (p.level && sfxLevel > p.level) { playSound('levelUp'); showToast(`Level up! You reached level ${sfxLevel}.`); }
    sfxPrev.current = { inVoice: sfxInVoice, muted: sfxMuted, deaf: sfxDeaf, live: sfxLive, level: sfxLevel, peers: sfxPeers, channel: activeVoiceChannelId };
  }, [sfxInVoice, sfxMuted, sfxDeaf, sfxLive, sfxLevel, sfxPeers, activeVoiceChannelId]);

  // Esc closes the top-most dialog or menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showServerSettings) { setShowServerSettings(false); return; }
      if (showCreateChannel) { setShowCreateChannel(false); return; }
      if (showCreateServer) { setShowCreateServer(false); return; }
      if (showServerMenu) { setShowServerMenu(false); return; }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showServerSettings, showCreateChannel, showCreateServer, showServerMenu]);

  const handleLogout = () => { localStorage.clear(); router.push('/login'); };

  const fmt = (d: string) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' });
  const isUserOnline = (userId: string) => onlineUsers.some(u => u.userId === userId);

  /* ─── Message rows ──────────────────────────────────────── */
  // Rows are memoised outside this component; they read the latest handlers through this ref,
  // so typing or voice activity never rebuilds (and never reloads the images of) the message list.
  useEffect(() => {
    rowActionsRef.current = {
      addReaction: (id, e) => addReaction(id, e),
      openReactionPicker: id => { setReactionTargetMsgId(id); setShowEmojiPicker(true); },
      reply: m => { setReplyTo(m as Message); msgInputRef.current?.focus(); },
      openThread: id => setOpenThreadId(id),
      startEdit: m => startEdit(m as Message),
      saveEdit: id => { void saveEdit(id); },
      cancelEdit: () => setEditingMsgId(null),
      editDraft: editDraftRef,
      togglePin: id => { void togglePin(id); },
      deleteMessage: id => { void deleteMessage(id); },
      openProfile: u => setSelectedUserForProfile({ id: u.id, username: u.username, email: '', avatarUrl: u.avatarUrl, className: u.className, xp: u.xp, displayName: u.displayName }),
      jumpTo: id => jumpToMessage(id),
      retrySend: id => retrySend(id),
      discardFailed: id => discardFailed(id),
      realmJoined: id => { localStorage.setItem(OPEN_REALM_KEY, id); void fetchServersRef.current(); },
    };
  });
  if (!user) return null;

  const textChannels = channels.filter(c => c.type === 'TEXT');
  const voiceChannels = channels.filter(c => c.type === 'VOICE');
  const onlineFriends = friends.filter(f => isUserOnline(f.id));



  /* ─── Voice Channel View ──────────────────────────────────── */
  // A plain render function, not a component: a component defined here would remount (and restart
  // its video elements) on every render of the page.
  const renderVoiceChannel = (channel: Channel) => {
    const isConnected = activeVoiceChannelId === channel.id;
    const normKey = activeServer?.name ? `${activeServer.name.toLowerCase()}:${channel.name.toLowerCase()}` : channel.id;
    const allChannelUsers = voiceChannelUsersMap[channel.id] || (normKey ? voiceChannelUsersMap[normKey] : undefined) || [];
    const remoteUsersInChannel = allChannelUsers.filter(u => u.userId !== user?.id);
    const peers = Array.from(remoteVoicePeers.values());
    const amSpeaking = speakingUsers.has('local');

    return (
      <div className={styles.voiceChannelView}>
        <div className={styles.voiceChannelHeader}>
          <Volume2 size={18} />
          <span>{channel.name}</span>
          {isConnected && <span className={styles.voiceLiveTag}>LIVE</span>}
        </div>

        {isConnected ? (
          <>
            {/* Active Watch Stream / Screenshare Theater View */}
            {watchingStreamSocketId && activeStreams.has(watchingStreamSocketId) && (
              <div style={{ width: '100%', maxWidth: 900, aspectRatio: '16/9', borderRadius: 16, overflow: 'hidden', background: '#000', position: 'relative', marginBottom: 16, border: '2px solid var(--accent)', boxShadow: '0 8px 32px rgba(99, 102, 241, 0.4)' }}>
                <video
                  ref={el => {
                    const item = activeStreams.get(watchingStreamSocketId);
                    if (el && item?.stream) el.srcObject = item.stream;
                  }}
                  autoPlay
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
                <div style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)', padding: '6px 12px', borderRadius: 8, fontSize: '0.85rem', fontWeight: 600, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ background: '#ed4245', color: '#fff', padding: '2px 6px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 800 }}>LIVE</span>
                  <span>{activeStreams.get(watchingStreamSocketId)?.username}'s Stream (1080p 60fps HD)</span>
                </div>
                <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 8 }}>
                  <button
                    className="btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '0.75rem', background: 'rgba(0,0,0,0.7)' }}
                    onClick={(e) => {
                      const videoEl = e.currentTarget.parentElement?.parentElement?.querySelector('video');
                      if (videoEl?.requestFullscreen) videoEl.requestFullscreen();
                    }}
                  >
                    <Maximize size={14} /> Fullscreen
                  </button>
                  <button
                    className="btn-danger"
                    style={{ padding: '6px 12px', fontSize: '0.75rem' }}
                    onClick={() => setWatchingStreamSocketId(null)}
                  >
                    <X size={14} /> Stop Watching
                  </button>
                </div>
              </div>
            )}

            {/* Local Screenshare Preview */}
            {isScreenSharing && (
              <div style={{ width: '100%', maxWidth: 900, aspectRatio: '16/9', borderRadius: 16, overflow: 'hidden', background: '#000', position: 'relative', marginBottom: 16, border: '2px solid #57f287', boxShadow: '0 8px 32px rgba(87, 242, 135, 0.3)' }}>
                <video
                  ref={el => { if (el && screenshareStreamRef.current) el.srcObject = screenshareStreamRef.current; }}
                  autoPlay
                  muted
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
                <div style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)', padding: '6px 12px', borderRadius: 8, fontSize: '0.85rem', fontWeight: 600, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ background: '#57f287', color: '#000', padding: '2px 6px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 800 }}>YOU ARE STREAMING</span>
                  <span>1080p 60fps HD</span>
                </div>
                <div style={{ position: 'absolute', top: 12, right: 12 }}>
                  <button className="btn-danger" style={{ padding: '6px 12px', fontSize: '0.75rem' }} onClick={toggleScreenShare}>
                    Stop Sharing
                  </button>
                </div>
              </div>
            )}

            {/* User tiles grid */}
            <div className={styles.voiceTilesGrid}>

              {/* Remote Peer Screenshare Tiles */}
              {peers.map(peer => {
                const hasVideo = peer.stream && peer.stream.getVideoTracks().length > 0;
                if (!hasVideo) return null;
                return (
                  <div key={`screen-${peer.socketId}`} style={{ width: '100%', maxWidth: 720, aspectRatio: '16/9', borderRadius: 12, overflow: 'hidden', background: '#000', position: 'relative', marginBottom: 12 }}>
                    <video
                      ref={el => { if (el && peer.stream) el.srcObject = peer.stream; }}
                      autoPlay
                      playsInline
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                    <div style={{ position: 'absolute', bottom: 10, left: 10, background: 'rgba(0,0,0,0.7)', padding: '4px 10px', borderRadius: 6, fontSize: '0.8rem', color: '#fff' }}>
                      🖥️ {peer.username}'s Screen
                    </div>
                  </div>
                );
              })}

              {/* Local user tile */}
              <div className={`${styles.voiceTile} ${amSpeaking && !isMuted ? styles.voiceTileSpeaking : ''}`}>
                <div
                  className={styles.voiceTileAvatar}
                  style={user.avatarUrl ? { backgroundImage: `url(${user.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}
                >
                  {!user.avatarUrl && user.username.charAt(0).toUpperCase()}
                </div>
                <div className={styles.voiceTileName}>{user.username}</div>
                <div className={styles.voiceTileIcons}>
                  {isMuted && <MicOff size={14} style={{ color: '#ed4245' }} />}
                  {isDeafened && <Headphones size={14} style={{ color: '#ed4245' }} />}
                </div>
              </div>

              {/* Remote peer tiles */}
              {remoteUsersInChannel.map(ru => {
                const peer = peers.find(p => p.userId === ru.userId || p.socketId === ru.socketId);
                const isSpeaking = speakingUsers.has(ru.socketId || '') || Boolean(peer && speakingUsers.has(peer.socketId));
                const avatar = ru.avatarUrl || peer?.avatarUrl;
                return (
                  <div key={ru.userId || ru.socketId} className={`${styles.voiceTile} ${isSpeaking ? styles.voiceTileSpeaking : ''}`}>
                    <div
                      className={styles.voiceTileAvatar}
                      style={avatar ? { backgroundImage: `url(${avatar})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}
                    >
                      {!avatar && ru.username.charAt(0).toUpperCase()}
                    </div>
                    <div className={styles.voiceTileName}>{ru.username}</div>
                    {isSpeaking && <div className={styles.speakingRing} />}
                  </div>
                );
              })}

              {remoteUsersInChannel.length === 0 && !isScreenSharing && (
                <div style={{ width: '100%', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: 16 }}>
                  You're alone in here. Invite friends to join!
                </div>
              )}
            </div>

            {/* Voice controls bar */}
            <div className={styles.voiceControlsBar}>
              <button className={`${styles.voiceCtrlBtn} ${isMuted ? styles.voiceCtrlBtnRed : ''}`} onClick={toggleMic} title={isMuted ? 'Unmute' : 'Mute'}>
                {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
                <span>{isMuted ? 'Unmuted' : 'Mute'}</span>
              </button>
              <button className={`${styles.voiceCtrlBtn} ${isDeafened ? styles.voiceCtrlBtnRed : ''}`} onClick={toggleDeafen} title={isDeafened ? 'Undeafen' : 'Deafen'}>
                <Headphones size={20} />
                <span>Deafen</span>
              </button>
              <button className={`${styles.voiceCtrlBtn} ${isScreenSharing ? styles.voiceCtrlBtnGreen : ''}`} onClick={toggleScreenShare} title="Screenshare">
                <Monitor size={20} />
                <span>Share</span>
              </button>
              <button className={`${styles.voiceCtrlBtn} ${styles.voiceCtrlBtnRed}`} onClick={leaveVoiceChannel} title="Disconnect">
                <PhoneOff size={20} />
                <span>Leave</span>
              </button>
            </div>
          </>
        ) : (
          <div className={styles.voiceJoinPrompt}>
            <div className={styles.voiceJoinIcon}>
              <Volume2 size={40} />
            </div>
            <h3>{channel.name}</h3>
            <p>Click to join this voice channel</p>
            <button className="btn-primary" onClick={() => joinVoiceChannel(channel)}>
              <PhoneCall size={16} style={{ display: 'inline', marginRight: 6 }} />
              Join Voice
            </button>
            {/* Show who's already in channel */}
            {(voiceChannelUsersMap[channel.id] || []).length > 0 && (
              <div className={styles.voiceJoinMembers}>
                {(voiceChannelUsersMap[channel.id] || []).map(vu => (
                  <div key={vu.userId} className={styles.voiceJoinMember}>
                    <div className={styles.voiceJoinMemberAvatar} style={vu.avatarUrl ? { backgroundImage: `url(${vu.avatarUrl})`, backgroundSize: 'cover' } : {}}>
                      {!vu.avatarUrl && vu.username.charAt(0).toUpperCase()}
                    </div>
                    <span>{vu.username}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  /* ─── Emoji Picker ──────────────────────────────────────── */
  const EmojiPickerPanel = ({ onPick, onClose }: { onPick: (e: string) => void; onClose: () => void }) => {
    const [tab, setTab] = useState<'emoji' | 'sticker'>('emoji');
    return (
      <div className={styles.emojiPicker}>
        <div className={styles.emojiPickerTabs}>
          <button className={`${styles.emojiPickerTab} ${tab === 'emoji' ? styles.emojiPickerTabActive : ''}`} onClick={() => setTab('emoji')}>😀 Emoji</button>
          <button className={`${styles.emojiPickerTab} ${tab === 'sticker' ? styles.emojiPickerTabActive : ''}`} onClick={() => setTab('sticker')}>🐶 Stickers</button>
          <button className={styles.emojiPickerClose} onClick={onClose}><X size={14} /></button>
        </div>
        <div className={styles.emojiGrid}>
          {(tab === 'emoji' ? EMOJIS : STICKERS).map(e => (
            <button key={e} className={styles.emojiBtn} onClick={() => onPick(e)}>{e}</button>
          ))}
        </div>
      </div>
    );
  };

  /* ─── Message Input (inlined to prevent React remounting / focus loss) ─── */

  // A held Enter key repeats, and phone keyboards fire Enter while composing a word: neither may send.
  const isSendKey = (e: React.KeyboardEvent) => e.key === 'Enter' && !e.shiftKey && !e.repeat && !e.nativeEvent.isComposing;
  const handleMsgKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isSendKey(e)) void sendMessage();
    }
  };

  const handleDmKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isSendKey(e)) void sendDirectMessage();
    }
  };

  const renderMessageInput = (forDm: boolean) => {
    const handleFormSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (forDm) sendDirectMessage();
      else sendMessage();
    };

    return (
      <form className={styles.inputContainer} onSubmit={handleFormSubmit}>
        {upload && (
          <div className={chatStyles.uploading} role="status">
            <span>Uploading {upload.name.length > 32 ? upload.name.slice(0, 30) + '…' : upload.name}</span>
            <span className={chatStyles.uploadBar}><i style={{ width: `${Math.round(upload.progress * 100)}%` }} /></span>
            <span>{Math.round(upload.progress * 100)}%</span>
          </div>
        )}
        {!forDm && (activeChannel?.slowmodeSec || 0) > 0 && !realmAccess?.canManageChannels && (
          <div className={chatStyles.composerNote} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 6px 4px' }}>
            <Timer size={13} aria-hidden /> Slow mode is on: one message every {shortWait(activeChannel?.slowmodeSec || 0)}.
          </div>
        )}
        {replyTo && !forDm && (
          <div className={styles.replyBar}>
            <CornerUpLeft size={14} />
            <span>Replying to <strong>@{replyTo.user.username}</strong>: {replyTo.content.slice(0, 50)}</span>
            <button type="button" onClick={() => setReplyTo(null)}><X size={14} /></button>
          </div>
        )}
        <div className={styles.inputWrapper} onDragOver={e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); }} onDrop={e => onComposerDrop(e, forDm)}>
          <button type="button" className={styles.inputActionBtn} onClick={() => handleFileAttach(forDm)} title="Attach a file (up to 25 MB)" disabled={Boolean(upload)}>
            <Paperclip size={18} />
          </button>
          <input ref={forDm ? dmFileInputRef : fileInputRef} type="file" accept="image/*,video/*,audio/*,.heic,.heif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md,.json,.zip,.rar,.7z" style={{ display: 'none' }} onChange={e => { void handleFileChange(e, forDm); }} />
          <input
            ref={forDm ? dmInputRef : msgInputRef}
            className={styles.messageInput}
            placeholder={forDm ? `Message @${activeDmUser?.username}` : `Message #${activeChannel?.name}`}
            value={forDm ? newDmMessage : newMessage}
            onChange={e => forDm ? setNewDmMessage(e.target.value) : setNewMessage(e.target.value)}
            onKeyDown={forDm ? handleDmKeyDown : handleMsgKeyDown}
            onPaste={e => onComposerPaste(e, forDm)}
            autoComplete="off"
          />
          <div style={{ position: 'relative' }}>
            <button type="button" className={styles.inputActionBtn} onClick={() => forDm ? setShowDmEmoji(!showDmEmoji) : setShowMsgEmoji(!showMsgEmoji)} title="Emoji & Stickers">
              <SmilePlus size={18} />
            </button>
            {(forDm ? showDmEmoji : showMsgEmoji) && (
              <div style={{ position: 'absolute', bottom: '44px', right: 0, zIndex: 200 }}>
                <EmojiPickerPanel
                  onPick={emoji => { forDm ? setNewDmMessage(p => p + emoji) : setNewMessage(p => p + emoji); forDm ? setShowDmEmoji(false) : setShowMsgEmoji(false); }}
                  onClose={() => forDm ? setShowDmEmoji(false) : setShowMsgEmoji(false)}
                />
              </div>
            )}
          </div>
          <button type="submit" className={styles.sendBtn} title="Send Message">
            <Send size={16} />
          </button>
        </div>
      </form>
    );
  };

  /* ─── JSX ────────────────────────────────────────────────── */
  if (!user) {
    return <OpeningScreen />;
  }

  return (
    <>
      <AnimatePresence>
        {isAppLoading && <OpeningScreen />}
      </AnimatePresence>
      <div className={styles.appLayout} style={auraStyle(user.className)}>
      {/* Mobile Drawer Backdrop */}
      {mobileNavOpen && <div className={styles.mobileBackdrop} onClick={() => setMobileNavOpen(false)} />}
      {mobileMembersOpen && <div className={styles.mobileBackdrop} onClick={() => setMobileMembersOpen(false)} />}

      {/* Mobile Left Drawer Container (Server + Channel Sidebars) */}
      <div className={`${styles.mobileDrawerContainer} ${mobileNavOpen ? styles.mobileDrawerOpen : ''}`}>
      {/* ── SERVER SIDEBAR ── */}
      <div className={styles.serverSidebar}>
        <div style={{ position: 'relative' }}>
          <button className={`${styles.homeBtn} ${isHome ? styles.homeBtnActive : ''}`} onClick={() => { setIsHome(true); setActiveServer(null); setActiveChannel(null); }} title="Direct Messages & Friends">
            <span style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', background: '#05060c', borderRadius: 'inherit' }}><BimziMark size={30} /></span>
          </button>
          {pendingReceived.length > 0 && <span className={styles.railBadge}>{pendingReceived.length}</span>}
        </div>
        <div className={styles.divider} />
        {servers.map(s => (
          <div key={s.id} style={{ position: 'relative' }}>
            {activeServer?.id === s.id && <div className={styles.serverIndicator} />}
            <button className={`${styles.serverIcon} ${activeServer?.id === s.id ? styles.serverIconActive : ''}`} onClick={() => { setActiveServer(s); setIsHome(false); setActiveDmUser(null); }} title={s.name}>
              <span className={styles.serverGlyph}>{s.name.charAt(0).toUpperCase()}</span>
            </button>
            {(s.channels || []).some(c => unread[c.id] && c.id !== activeChannel?.id) && activeServer?.id !== s.id && (
              <span className={(s.channels || []).some(c => unread[c.id]?.mention) ? styles.serverMentionDot : styles.serverUnreadDot} />
            )}
          </div>
        ))}
        <button className={styles.addServerBtn} onClick={() => { setAddServerTab('create'); setCreateServerError(''); setShowCreateServer(true); }} title="Create a realm" aria-label="Create a realm"><Plus size={20} /></button>
        <button className={styles.addServerBtn} onClick={() => { setAddServerTab('join'); setJoinServerError(''); setShowCreateServer(true); }} title="Join a realm with an invite" aria-label="Join a realm with an invite"><Compass size={20} /></button>
      </div>

      {/* ── CHANNEL / DM SIDEBAR ── */}
      <div className={styles.channelSidebar}>
        {isHome ? (
          <>
            <div className={styles.serverHeader}><span>Direct Messages</span><button className={styles.headerIconBtn} onClick={() => { setIsHome(true); setActiveDmUser(null); setFriendsTab('add'); setMobileNavOpen(false); }} title="Add Friend" aria-label="Add Friend"><UserPlus size={16} /></button></div>
            <div className={styles.channelList}>
              <div className={`${styles.channelItem} ${!activeDmUser ? styles.channelItemActive : ''}`} onClick={() => { setActiveDmUser(null); setMobileNavOpen(false); }}>
                <Users size={16} className={styles.channelIcon} /> Friends
                {pendingReceived.length > 0 && <span className={styles.mentionBadge}>{pendingReceived.length}</span>}
              </div>
              <div className={styles.channelItem} onClick={() => { setSettingsTab('shop'); setSettingsDirect(true); setShowSettings(true); setMobileNavOpen(false); }}>
                <ShoppingBag size={16} className={styles.channelIcon} /> Shop
              </div>
              <div className={styles.channelItem} onClick={() => { setSettingsTab('ascend'); setSettingsDirect(true); setShowSettings(true); setMobileNavOpen(false); }}>
                <Gem size={16} className={styles.channelIcon} style={{ color: '#ffcf70' }} /> Ascend
              </div>
              {/* Direct Messages Conversations */}
              {dmConversations.length > 0 && (
                <div className={styles.channelCategory} style={{ marginTop: 8 }}><span>Direct Messages</span></div>
              )}
              {dmConversations.map(c => {
                const otherUser = c.userOneId === user.id ? c.userTwo : c.userOne;
                if (!otherUser) return null;
                return (
                  <div key={c.id} className={`${styles.dmUserItem} ${activeDmUser?.id === otherUser.id ? styles.channelItemActive : ''}`} onClick={() => { openDirectMessage(otherUser); setMobileNavOpen(false); }}>
                    <div className={styles.dmUserAvatar} style={otherUser.avatarUrl ? { backgroundImage: `url(${otherUser.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}>
                      {!otherUser.avatarUrl && otherUser.username.charAt(0).toUpperCase()}
                      <div className={styles.statusDot} style={{ background: isUserOnline(otherUser.id) ? 'var(--green)' : 'var(--text-muted)' }} />
                    </div>
                    <div className={styles.dmUserName}>{otherUser.username}</div>
                  </div>
                );
              })}

              {friends.length > 0 && <div className={styles.channelCategory} style={{ marginTop: 12 }}><span>Friends ({friends.length})</span></div>}
              {friends.map(f => (
                <div key={f.id} className={`${styles.dmUserItem} ${activeDmUser?.id === f.id ? styles.channelItemActive : ''}`} onClick={() => { openDirectMessage(f); setMobileNavOpen(false); }}>
                  <div className={styles.dmUserAvatar} style={f.avatarUrl ? { backgroundImage: `url(${f.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}>
                    {!f.avatarUrl && f.username.charAt(0).toUpperCase()}
                    <div className={styles.statusDot} style={{ background: isUserOnline(f.id) ? 'var(--green)' : 'var(--text-muted)' }} />
                  </div>
                  <div className={styles.dmUserName}>{f.username}</div>
                </div>
              ))}
            </div>
          </>
        ) : activeServer ? (
          <>
            <div style={{ position: 'relative' }}>
              <button className={`${styles.serverHeader} ${styles.serverHeaderBtn}`} onClick={() => setShowServerMenu(v => !v)} aria-expanded={showServerMenu} aria-haspopup="menu">
                <span>{activeServer.name}</span>
                {showServerMenu ? <X size={16} /> : <ChevronDown size={16} />}
              </button>
              {showServerMenu && (
                <>
                  <div className={styles.serverMenuScrim} onClick={() => setShowServerMenu(false)} />
                  <div className={styles.serverMenu} role="menu">
                    <button role="menuitem" className={styles.serverMenuItemAccent} onClick={() => { setShowServerMenu(false); copyInvite(activeServer); }}><UserPlus size={16} /> Invite people</button>
                    {isServerOwner && (
                      <>
                        <button role="menuitem" onClick={() => { setShowServerMenu(false); setNewChannelType('TEXT'); setCreateChannelError(''); setShowCreateChannel(true); }}><Plus size={16} /> Create channel</button>
                        <button role="menuitem" onClick={() => { setShowServerMenu(false); setServerActionError(''); setRenameServerInput(activeServer.name); setShowServerSettings(true); }}><Settings size={16} /> Realm settings</button>
                      </>
                    )}
                    {!isServerOwner && (
                      <button role="menuitem" className={styles.serverMenuItemDanger} onClick={() => { setShowServerMenu(false); leaveOrDeleteServer(); }}><DoorOpen size={16} /> Leave realm</button>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className={styles.channelList}>
              <div className={styles.channelCategory}>
                <span>Text Channels</span>
                {isServerOwner && <button className={styles.channelCategoryAdd} onClick={() => { setNewChannelType('TEXT'); setCreateChannelError(''); setShowCreateChannel(true); }} title="Create text channel" aria-label="Create text channel"><Plus size={15} /></button>}
              </div>
              {textChannels.map(ch => (
                <div key={ch.id} className={`${styles.channelItem} ${activeChannel?.id === ch.id && !activeVoiceChannelId ? styles.channelItemActive : ''} ${unread[ch.id] && activeChannel?.id !== ch.id ? styles.channelItemUnread : ''}`} onPointerEnter={() => prefetchChannel(ch.id)} onPointerDown={() => prefetchChannel(ch.id)} onClick={() => { setActiveChannel(ch); setMobileNavOpen(false); }}>
                  <Hash size={16} className={styles.channelIcon} /> {ch.name}
                  {unread[ch.id]?.mention && activeChannel?.id !== ch.id && <span className={styles.mentionBadge}>{unread[ch.id].count}</span>}
                </div>
              ))}
              <div className={styles.channelCategory} style={{ marginTop: 12 }}>
                <span>Voice Channels</span>
                {isServerOwner && <button className={styles.channelCategoryAdd} onClick={() => { setNewChannelType('VOICE'); setCreateChannelError(''); setShowCreateChannel(true); }} title="Create voice channel" aria-label="Create voice channel"><Plus size={15} /></button>}
              </div>
              {voiceChannels.map(ch => {
                const normKey = activeServer?.name ? `${activeServer.name.toLowerCase()}:${ch.name.toLowerCase()}` : '';
                let vu = [...(voiceChannelUsersMap[ch.id] || (normKey ? voiceChannelUsersMap[normKey] : undefined) || [])];
                if (activeVoiceChannelId === ch.id && user && !vu.some(v => v.userId === user.id)) {
                  vu.unshift({ userId: user.id, username: user.username, avatarUrl: user.avatarUrl || undefined, socketId: 'local' });
                }
                return (
                  <div key={ch.id}>
                    <div className={`${styles.channelItem} ${activeVoiceChannelId === ch.id ? styles.channelItemActive : ''}`} onPointerEnter={() => prefetchVoiceToken(ch.id)} onPointerDown={() => prefetchVoiceToken(ch.id)} onClick={() => { joinVoiceChannel(ch); setMobileNavOpen(false); }}>
                      <Volume2 size={16} className={styles.channelIcon} />
                      <span style={{ flex: 1, fontWeight: 500 }}>{ch.name}</span>
                      {activeVoiceChannelId === ch.id && <span className={styles.voiceLiveTagSmall}>●</span>}
                    </div>
                    {vu.length > 0 && (
                      <div style={{ paddingLeft: 24, paddingRight: 8, display: 'flex', flexDirection: 'column', gap: 4, margin: '2px 0 6px' }}>
                        {vu.map(v => {
                          const isSelf = v.userId === user.id;
                          const muted = isSelf ? isMuted : false;
                          const deaf = isSelf ? isDeafened : false;
                          const speaking = speakingUsers.has(v.socketId || '') || (isSelf && speakingUsers.has('local')) || lkSpeaking.has(v.userId);
                          const isSharingThisUser = (isSelf && isScreenSharing) || (v.socketId && activeStreams.has(v.socketId)) || lk.participants.some(p => p.identity === v.userId && p.screenTrack);
                          return (
                            <div key={v.userId} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', borderRadius: 6, background: 'rgba(255,255,255,0.03)' }}>
                              <div style={{
                                width: 22, height: 22, borderRadius: '50%', background: 'var(--accent)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '0.65rem', fontWeight: 700, color: '#fff',
                                backgroundImage: v.avatarUrl ? `url(${v.avatarUrl})` : undefined,
                                backgroundSize: 'cover', backgroundPosition: 'center',
                                boxShadow: speaking ? '0 0 0 2px #57f287' : 'none',
                                transition: 'box-shadow 0.15s'
                              }}>
                                {!v.avatarUrl && v.username.charAt(0).toUpperCase()}
                              </div>
                              <span style={{ flex: 1, fontSize: '0.82rem', fontWeight: 500, color: speaking ? '#57f287' : 'var(--text-secondary)' }}>
                                {v.username}
                              </span>
                              {isSharingThisUser && (
                                <button
                                  className="btn-primary"
                                  style={{ padding: '2px 6px', fontSize: '0.65rem', background: '#ed4245', borderRadius: 4, height: 20, cursor: 'pointer' }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const vCh = voiceChannels.find(c => c.id === activeVoiceChannelId || c.name.toLowerCase() === 'general voice');
                                    if (vCh) { setActiveChannel(vCh); setIsHome(false); }
                                    if (v.socketId) setWatchingStreamSocketId(v.socketId);
                                  }}
                                  title="Watch Stream"
                                >
                                  🔴 LIVE
                                </button>
                              )}
                              {muted && <MicOff size={12} style={{ color: 'var(--red)', opacity: 0.85 }} />}
                              {deaf && <Headphones size={12} style={{ color: 'var(--red)', opacity: 0.85 }} />}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : null}

        {/* Voice connected bar */}
        {activeVoiceChannelId && (
          <div className={styles.voiceConnectedBar}>
            <div className={styles.voiceConnectedTop}>
              <div className={styles.voiceConnectedDot} />
              <div className={styles.voiceConnectedInfo} style={{ cursor: 'pointer' }} onClick={() => {
                const vCh = voiceChannels.find(c => c.id === activeVoiceChannelId || c.name.toLowerCase() === 'general voice');
                if (vCh) { setActiveChannel(vCh); setIsHome(false); }
              }}>
                <div className={styles.voiceConnectedText}>Voice Connected</div>
                <div className={styles.voiceConnectedChannel}>
                  {voiceChannels.find(c => c.id === activeVoiceChannelId)?.name || 'Voice Channel'}
                </div>
              </div>
              <button className={styles.voiceDisconnectBtn} onClick={leaveVoiceChannel} title="Disconnect">
                <PhoneOff size={14} />
              </button>
            </div>
            {/* Voice controls row: Screenshare & Camera */}
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <button className="btn-secondary" style={{ flex: 1, padding: '5px 8px', fontSize: '0.75rem', background: isScreenSharing ? 'var(--accent)' : 'rgba(255,255,255,0.06)' }} onClick={toggleScreenShare} title="Share Screen">
                <Monitor size={14} /> {isScreenSharing ? 'Sharing' : 'Screen'}
              </button>
              <button className="btn-secondary" style={{ flex: 1, padding: '5px 8px', fontSize: '0.75rem', background: isCamOn ? 'var(--accent)' : 'rgba(255,255,255,0.06)' }} onClick={() => setIsCamOn(!isCamOn)} title="Toggle Camera">
                <Video size={14} /> {isCamOn ? 'Cam On' : 'Camera'}
              </button>
            </div>
          </div>
        )}

        {/* User Panel: the player's HUD plate */}
        {(() => {
          const cls = getClass(user.className);
          const xp = user.xp || 0;
          const level = levelFromXp(xp);
          const progress = levelProgress(xp);
          const toNext = Math.max(0, xpForLevel(level + 1) - xp);
          return (
            <div className={styles.userPanel}>
              <div className={styles.hudRow}>
                <div className={styles.hudRing} style={{ ['--p' as string]: `${Math.round(progress * 360)}deg` }} title={`Level ${level}, ${toNext} XP to next level`}>
                  <div className={styles.userPanelAvatar}
                    style={user.avatarUrl ? { backgroundImage: `url(${user.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}
                    onClick={() => setSelectedUserForProfile(user)}>
                    {!user.avatarUrl && user.username.charAt(0).toUpperCase()}
                    <div className={styles.statusDot} />
                  </div>
                  <span className={styles.hudLevel}>{level}</span>
                </div>
                <div className={styles.userPanelInfo} onClick={() => setSelectedUserForProfile(user)}>
                  <div className={styles.userPanelName}>{user.displayName || user.username}</div>
                  <div className={styles.userPanelStatus}>{activeVoiceChannelId ? 'In voice' : cls ? cls.name : 'Wanderer'}</div>
                </div>
                <button className={styles.userPanelBtn} onClick={() => { setSettingsDirect(false); setShowSettings(true); }} title="Settings"><Settings size={16} /></button>
              </div>
              <div className={styles.hudRow}>
                <div className={styles.hudXp} role="progressbar" aria-label="Experience to next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} title={`${toNext} XP to level ${level + 1}`}>
                  <i style={{ width: `${Math.max(3, progress * 100)}%` }} />
                </div>
                <button className={styles.userPanelBtn} onClick={toggleMic} title={isMuted ? 'Unmute' : 'Mute'}>
                  {isMuted ? <MicOff size={16} style={{ color: 'var(--red)' }} /> : <Mic size={16} />}
                </button>
                <button className={styles.userPanelBtn} onClick={toggleDeafen} title={isDeafened ? 'Undeafen' : 'Deafen'}>
                  <Headphones size={16} style={isDeafened ? { color: 'var(--red)' } : {}} />
                </button>
              </div>
            </div>
          );
        })()}
      </div>
      </div>

      {/* ── MAIN CONTENT ── */}
      {isHome ? (
        activeDmUser ? (
          <div className={styles.chatArea}>
            <div className={styles.chatHeader}>
              <button className={styles.mobileMenuBtn} onClick={() => setMobileNavOpen(true)} title="Menu"><Menu size={20} /></button>
              <div className={styles.chatHeaderLeft}>
                <div className={styles.dmUserAvatar} style={activeDmUser.avatarUrl ? { backgroundImage: `url(${activeDmUser.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}>
                  {!activeDmUser.avatarUrl && activeDmUser.username.charAt(0).toUpperCase()}
                </div>
                <span className={styles.chatHeaderName}>@{activeDmUser.username}</span>
              </div>
              <div className={styles.chatHeaderActions}>
                <button className={styles.chatHeaderBtn} onClick={() => startCall(activeDmUser, 'voice')} title="Voice Call"><Phone size={18} /></button>
                <button className={styles.chatHeaderBtn} onClick={() => startCall(activeDmUser, 'video')} title="Video Call"><Video size={18} /></button>
                <button className={styles.chatHeaderBtn} onClick={() => setSelectedUserForProfile(activeDmUser)} title="Profile"><UserCheck size={18} /></button>
              </div>
            </div>
            <div className={styles.chatContent}>
              <div className={styles.messagesWrapper}>
                <div className={styles.messagesContainer}>
                  <div className={styles.welcomeMessage}>
                    <div className={styles.welcomeHash} style={activeDmUser.avatarUrl ? { backgroundImage: `url(${activeDmUser.avatarUrl})`, backgroundSize: 'cover' } : {}}>
                      {!activeDmUser.avatarUrl && activeDmUser.username.charAt(0).toUpperCase()}
                    </div>
                    <h2 className={styles.welcomeTitle}>{activeDmUser.username}</h2>
                    <p className={styles.welcomeDesc}>Start of your DM history with @{activeDmUser.username}</p>
                  </div>
                  {dmMessages.map((msg, i) => <MessageRow key={msg.id} msg={msg} prev={dmMessages[i - 1]} isOwn={msg.senderId === user.id} reactions={reactions[msg.id]} editText={null} meId={user.id} meName={user.username} channel={false} actions={rowActionsRef} />)}
                  <div ref={dmMessagesEndRef} />
                </div>
                {renderMessageInput(true)}
              </div>
            </div>
          </div>
        ) : (
          /* Friends Hub */
          <div className={styles.friendsPage}>
            <div className={styles.friendsHeader}>
              <button className={styles.mobileMenuBtn} onClick={() => setMobileNavOpen(true)} title="Menu"><Menu size={20} /></button>
              <span className={styles.friendsTitle}><Users size={18} style={{ display: 'inline', marginRight: 8 }} />Friends</span>
              <div className={styles.friendsTabs}>
                {(['online', 'all', 'pending', 'add'] as const).map(tab => (
                  <button key={tab} className={`${styles.friendsTab} ${friendsTab === tab ? styles.friendsTabActive : ''} ${tab === 'add' ? styles.addFriendTab : ''}`} onClick={() => { setFriendsTab(tab); setFriendStatusMsg(null); }}>
                    {tab === 'online' ? 'Online' : tab === 'all' ? 'All' : tab === 'pending' ? 'Pending' : <><UserPlus size={15} /> Add Friend</>}
                    {tab === 'pending' && pendingReceived.length > 0 && <span className={styles.friendsTabBadge}>{pendingReceived.length}</span>}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.friendsList}>
              {friendsTab === 'add' ? (
                <div className={styles.addFriendSection}>
                  <h3 className={styles.addFriendTitle}>Add a friend</h3>
                  <p className={styles.addFriendHint}>Type their exact Bimzi username (or their email). Yours is <strong>@{user.username}</strong>, share it so friends can add you.</p>
                  <form className={styles.addFriendInputGroup} onSubmit={e => { e.preventDefault(); sendFriendRequest(); }}>
                    <input className={styles.addFriendInput} placeholder="username" value={addFriendInput} onChange={e => { setAddFriendInput(e.target.value); setFriendStatusMsg(null); }} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Username" />
                    <button type="submit" className="btn-primary" disabled={!addFriendInput.trim()}>Send request</button>
                  </form>
                  {friendStatusMsg && <div role="status" className={friendStatusMsg.error ? styles.addFriendError : styles.addFriendOk}>{friendStatusMsg.text}</div>}
                </div>
              ) : friendsTab === 'pending' ? (
                <div>
                  <h4 className={styles.memberCategory}>Incoming — {pendingReceived.length}</h4>
                  {pendingReceived.map(req => (
                    <div key={req.id} className={styles.friendItem}>
                      <div className={styles.friendAvatar} onClick={() => setSelectedUserForProfile(req.sender)} style={req.sender.avatarUrl ? { backgroundImage: `url(${req.sender.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}>
                        {!req.sender.avatarUrl && req.sender.username.charAt(0).toUpperCase()}
                      </div>
                      <div className={styles.friendInfo}><div className={styles.friendName}>{req.sender.displayName || req.sender.username}</div><div className={styles.friendStatusText}>@{req.sender.username} wants to be friends</div></div>
                      <div className={styles.friendActions}>
                        <button className={styles.friendAcceptBtn} onClick={() => handleFriendRequestAction(req.id, 'ACCEPT')}><Check size={16} /> Accept</button>
                        <button className={styles.friendIgnoreBtn} onClick={() => handleFriendRequestAction(req.id, 'REJECT')}><X size={16} /> Ignore</button>
                      </div>
                    </div>
                  ))}
                  {pendingReceived.length === 0 && <p className={styles.friendsEmptyLine}>No one is waiting on you.</p>}

                  <h4 className={styles.memberCategory} style={{ marginTop: 20 }}>Sent — {pendingSent.length}</h4>
                  {pendingSent.map(req => (
                    <div key={req.id} className={styles.friendItem}>
                      <div className={styles.friendAvatar} onClick={() => setSelectedUserForProfile(req.receiver)} style={req.receiver.avatarUrl ? { backgroundImage: `url(${req.receiver.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}>
                        {!req.receiver.avatarUrl && req.receiver.username.charAt(0).toUpperCase()}
                      </div>
                      <div className={styles.friendInfo}><div className={styles.friendName}>{req.receiver.displayName || req.receiver.username}</div><div className={styles.friendStatusText}>Waiting for @{req.receiver.username}</div></div>
                      <div className={styles.friendActions}>
                        <button className={styles.friendIgnoreBtn} onClick={() => removeFriend(req.receiver, 'cancel')}><X size={16} /> Cancel</button>
                      </div>
                    </div>
                  ))}
                  {pendingSent.length === 0 && <p className={styles.friendsEmptyLine}>No requests sent.</p>}
                </div>
              ) : (
                <div>
                  <h4 className={styles.memberCategory}>{friendsTab === 'online' ? `Online — ${onlineFriends.length}` : `All friends — ${friends.length}`}</h4>
                  {(friendsTab === 'online' ? onlineFriends : friends).map(f => (
                    <div key={f.id} className={styles.friendItem}>
                      <div className={styles.friendAvatar} style={f.avatarUrl ? { backgroundImage: `url(${f.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}} onClick={() => openDirectMessage(f)}>
                        {!f.avatarUrl && f.username.charAt(0).toUpperCase()}
                        <div className={styles.statusDot} style={{ background: isUserOnline(f.id) ? 'var(--green)' : 'var(--text-muted)' }} />
                      </div>
                      <div className={styles.friendInfo} onClick={() => openDirectMessage(f)}>
                        <div className={styles.friendName}>{f.displayName || f.username}</div>
                        <div className={styles.friendStatusText}>{isUserOnline(f.id) ? 'Online' : 'Offline'} · @{f.username}</div>
                      </div>
                      <div className={styles.friendActions}>
                        <button className={styles.friendActionBtn} onClick={() => openDirectMessage(f)} title="Message" aria-label="Message"><MessageSquare size={16} /></button>
                        <button className={styles.friendActionBtn} onClick={() => startCall(f, 'voice')} title="Voice call" aria-label="Voice call"><Phone size={16} /></button>
                        <button className={styles.friendActionBtn} onClick={() => startCall(f, 'video')} title="Video call" aria-label="Video call"><Video size={16} /></button>
                        <button className={styles.friendActionBtn} onClick={() => removeFriend(f, 'remove')} title="Remove friend" aria-label="Remove friend"><UserMinus size={16} /></button>
                      </div>
                    </div>
                  ))}
                  {(friendsTab === 'online' ? onlineFriends : friends).length === 0 && (
                    <div className={styles.emptyState}>
                      <Users size={48} className={styles.emptyStateIcon} />
                      <h3>{friends.length === 0 ? 'No friends yet' : 'No one is online'}</h3>
                      <p>{friends.length === 0 ? 'Add someone by their username to start talking.' : 'Your friends will show here when they come online.'}</p>
                      {friends.length === 0 && <button className="btn-primary" style={{ marginTop: 12 }} onClick={() => setFriendsTab('add')}><UserPlus size={15} /> Add Friend</button>}
                      {servers.length === 0 && (
                        <div className={styles.realmPrompt}>
                          <p>You are not in any realm yet.</p>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                            <button className="btn-primary" onClick={() => { setAddServerTab('create'); setShowCreateServer(true); }}><Plus size={15} /> Create a realm</button>
                            <button className="btn-secondary" onClick={() => { setAddServerTab('join'); setShowCreateServer(true); }}><Compass size={15} /> Join with invite</button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      ) : (
        /* Server Channel Area */
        <div className={styles.chatArea}>
          {activeChannel ? (
            <>
              <div className={styles.chatHeader}>
                <button className={styles.mobileMenuBtn} onClick={() => setMobileNavOpen(true)} title="Menu"><Menu size={20} /></button>
                <div className={styles.chatHeaderLeft}>
                  {activeChannel.type === 'TEXT' ? <Hash size={20} className={styles.chatHeaderHash} /> : <Volume2 size={20} className={styles.chatHeaderHash} />}
                  <span className={styles.chatHeaderName}>{activeChannel.name}</span>
                  {activeChannel.topic && <span className={chatStyles.topic} title={activeChannel.topic}>{activeChannel.topic}</span>}
                </div>
                <div className={styles.chatHeaderActions}>
                  {realmAccess?.canManageChannels && (
                    <button className={styles.chatHeaderBtn} onClick={() => openChannelEdit(activeChannel)} title="Edit channel" aria-label="Edit channel"><Settings size={18} /></button>
                  )}
                  {activeChannel.type === 'TEXT' && (
                    <>
                      <button className={`${styles.chatHeaderBtn} ${showPins ? styles.chatHeaderBtnActive : ''}`} onClick={openPins} title="Pinned Messages"><Pin size={18} /></button>
                      <form className={styles.searchBox} onSubmit={e => { e.preventDefault(); runSearch(); }}>
                        <input value={searchQuery} onChange={e => { setSearchQuery(e.target.value); if (!e.target.value) setSearchResults(null); }} placeholder={`Search #${activeChannel.name}`} aria-label="Search messages" />
                        <Search size={14} />
                      </form>
                    </>
                  )}
                  <button className={`${styles.chatHeaderBtn} ${showMembers ? styles.chatHeaderBtnActive : ''}`} onClick={() => setShowMembers(!showMembers)} title="Members"><Users size={18} /></button>
                </div>
                {(showPins || searchResults) && (
                  <div className={styles.chatPopover}>
                    <div className={styles.chatPopoverHeader}>
                      <span>{showPins ? 'Pinned Messages' : `${searchResults?.length ?? 0} result${searchResults?.length === 1 ? '' : 's'}`}</span>
                      <button onClick={() => { setShowPins(false); setSearchResults(null); }} aria-label="Close"><X size={16} /></button>
                    </div>
                    <div className={styles.chatPopoverBody}>
                      {(showPins ? pins : searchResults || []).length === 0 && (
                        <div className={styles.chatPopoverEmpty}>{showPins ? 'No pinned messages in this channel yet. Right-click a message to pin it.' : 'No messages match your search.'}</div>
                      )}
                      {(showPins ? pins : searchResults || []).map(m => (
                        <div key={m.id} className={styles.chatPopoverItem}>
                          <div className={styles.chatPopoverMeta}>
                            <strong style={classNameColor(m.user.className) ? { color: classNameColor(m.user.className) } : undefined}>{m.user.username}</strong>
                            <span>{fmtDate(m.createdAt)} at {fmt(m.createdAt)}</span>
                          </div>
                          <div className={styles.chatPopoverText}><MessageContent text={m.content.startsWith('data:image') ? '[image]' : m.content} me={user.username} /></div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {chatError && <div className={styles.chatErrorToast} role="alert">{chatError}</div>}
              </div>
              <div className={styles.chatContent}>
                <div className={styles.messagesWrapper}>
                  {activeChannel.type === 'TEXT' ? (
                    <>
                      <div className={styles.messagesContainer}>
                        <div className={styles.welcomeMessage}>
                          <div className={styles.welcomeHash}><Hash size={32} /></div>
                          <h2 className={styles.welcomeTitle}>Welcome to #{activeChannel.name}!</h2>
                          <p className={styles.welcomeDesc}>This is the start of the #{activeChannel.name} channel.</p>
                        </div>
                        {msgLoadError === activeChannel.id && (
                          <div className={chatStyles.loadFailed} role="alert">
                            <span>Messages did not load. Check your connection.</span>
                            <button type="button" onClick={reloadActiveChannel}>Retry</button>
                          </div>
                        )}
                        {messages.map((msg, i) => <MessageRow key={msg.id} msg={msg} prev={messages[i - 1]} isOwn={msg.user.id === user.id} reactions={reactions[msg.id]} editText={editingMsgId === msg.id ? editSeed : null} meId={user.id} meName={user.username} channel actions={rowActionsRef} />)}
                        <div ref={messagesEndRef} />
                      </div>
                      {renderMessageInput(false)}
                    </>
                  ) : (
                    lkActive && lk.channelId === activeChannel.id ? (
                      <LiveVoiceRoom voice={lk} channelName={activeChannel.name} onLeave={() => { void leaveVoiceChannel(); }} onError={showChatError} />
                    ) : (
                      renderVoiceChannel(activeChannel)
                    )
                  )}
                </div>
                {openThreadId && activeChannel.type === 'TEXT' && token && (
                  <ThreadPanel
                    key={openThreadId}
                    channelId={activeChannel.id}
                    parentId={openThreadId}
                    token={token}
                    socket={socket}
                    me={{ id: user.id, username: user.username }}
                    onClose={() => setOpenThreadId(null)}
                    onCount={(pid, count) => setMessages(prev => prev.map(m => m.id === pid && m.threadCount !== count ? { ...m, threadCount: count } : m))}
                  />
                )}
                {/* Members sidebar */}
                {showMembers && !openThreadId && activeChannel.type === 'TEXT' && (
                  <div className={`${styles.memberList} ${mobileMembersOpen ? styles.mobileMembersDrawerOpen : ''}`}>
                    <div className={styles.memberCategory}>Online — {serverMembers.filter(m => isUserOnline(m.id)).length}</div>
                    {serverMembers.filter(m => isUserOnline(m.id)).map(m => (
                      <div key={m.id} className={styles.memberItem} onClick={() => setSelectedUserForProfile(m)}>
                        <div className={styles.memberAvatar} style={m.avatarUrl ? { backgroundImage: `url(${m.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}>
                          {!m.avatarUrl && m.username.charAt(0).toUpperCase()}
                          <div className={`${styles.memberStatus} ${styles.memberOnline}`} />
                        </div>
                        <div className={styles.memberInfo}><div className={styles.memberName} style={classNameColor(m.className) ? { color: classNameColor(m.className) } : undefined}>{m.displayName || m.username}<ClassTag className={m.className} xp={m.xp} compact /></div></div>
                      </div>
                    ))}
                    <div className={styles.memberCategory} style={{ marginTop: 12 }}>Offline — {serverMembers.filter(m => !isUserOnline(m.id)).length}</div>
                    {serverMembers.filter(m => !isUserOnline(m.id)).map(m => (
                      <div key={m.id} className={styles.memberItem} style={{ opacity: 0.5 }} onClick={() => setSelectedUserForProfile(m)}>
                        <div className={styles.memberAvatar} style={m.avatarUrl ? { backgroundImage: `url(${m.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}>
                          {!m.avatarUrl && m.username.charAt(0).toUpperCase()}
                          <div className={`${styles.memberStatus} ${styles.memberOffline}`} />
                        </div>
                        <div className={styles.memberInfo}><div className={styles.memberName} style={classNameColor(m.className) ? { color: classNameColor(m.className) } : undefined}>{m.displayName || m.username}<ClassTag className={m.className} xp={m.xp} compact /></div></div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className={styles.emptyState}>
              <MessageSquare size={64} className={styles.emptyStateIcon} />
              <h3 className={styles.emptyStateTitle}>Select a Channel</h3>
              <p>Pick a text or voice channel</p>
            </div>
          )}
        </div>
      )}

      {/* ── INCOMING CALL TOAST ── */}
      <AnimatePresence>
        {incomingCall && (
          <motion.div className={styles.incomingCallToast} initial={{ x: 400, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 400, opacity: 0 }}>
            <div className={styles.incomingCallIcon}><PhoneCall size={24} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700 }}>{incomingCall.fromUsername}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Incoming {incomingCall.type} call...</div>
            </div>
            <button className={styles.callAnswerBtn} onClick={answerCall} title="Answer"><Phone size={18} /></button>
            <button className={styles.callRejectBtn} onClick={rejectCall} title="Decline"><PhoneOff size={18} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── ACTIVE CALL OVERLAY ── */}
      <AnimatePresence>
        {activeCall && (
          <motion.div className={styles.callOverlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <audio ref={callRemoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />

            {/* Background animated gradient */}
            <div className={styles.callBgGlow} />

            {activeCall.type === 'video' ? (
              <>
                <div className={styles.videoGrid}>
                  <video ref={remoteVideoRef} autoPlay playsInline className={styles.remoteVideo} />
                  <video ref={localVideoRef} autoPlay playsInline muted className={styles.localVideo} />
                </div>
                <div className={styles.callStatusBar}>
                  <div className={`${styles.callStatusDot} ${styles[`callStatusDot_${callStatus}`]}`} />
                  <span className={styles.callStatusText}>
                    {callStatus === 'calling' && 'Calling...'}
                    {callStatus === 'ringing' && 'Connecting...'}
                    {callStatus === 'connected' && formatCallDuration(callDuration)}
                    {callStatus === 'reconnecting' && 'Reconnecting...'}
                    {callStatus === 'failed' && 'Connection Lost'}
                  </span>
                </div>
              </>
            ) : (
              <div className={styles.callContent}>
                {/* Remote user - main focus */}
                <div className={styles.callMainUser}>
                  <div className={styles.callAvatarWrapper}>
                    {/* Audio level ring */}
                    <div
                      className={styles.callAudioRing}
                      style={{
                        transform: `scale(${1 + callAudioLevel * 0.25})`,
                        opacity: callStatus === 'connected' ? 0.3 + callAudioLevel * 0.7 : 0,
                        borderColor: callAudioLevel > 0.1 ? '#43b581' : 'rgba(67, 181, 129, 0.3)',
                      }}
                    />
                    {/* Pulsing ring when calling/ringing */}
                    {(callStatus === 'calling' || callStatus === 'ringing') && (
                      <div className={styles.callPulseRing} />
                    )}
                    <div
                      className={styles.callAvatarLarge}
                      style={activeCall.targetUser.avatarUrl ? { backgroundImage: `url(${activeCall.targetUser.avatarUrl})`, backgroundSize: 'cover' } : {}}
                    >
                      {!activeCall.targetUser.avatarUrl && activeCall.targetUser.username.charAt(0).toUpperCase()}
                    </div>
                  </div>
                  <div className={styles.callUserName}>{activeCall.targetUser.username}</div>

                  {/* Status badge */}
                  <div className={`${styles.callStatusBadge} ${styles[`callStatus_${callStatus}`]}`}>
                    <div className={`${styles.callStatusDot} ${styles[`callStatusDot_${callStatus}`]}`} />
                    {callStatus === 'calling' && 'Calling...'}
                    {callStatus === 'ringing' && 'Connecting...'}
                    {callStatus === 'connected' && `Connected • ${formatCallDuration(callDuration)}`}
                    {callStatus === 'reconnecting' && 'Reconnecting...'}
                    {callStatus === 'failed' && 'Connection Failed'}
                  </div>

                  {/* Audio indicator */}
                  {callStatus === 'connected' && (
                    <div className={styles.callAudioBars}>
                      {[0, 1, 2, 3, 4].map(i => (
                        <div
                          key={i}
                          className={styles.callAudioBar}
                          style={{
                            height: `${Math.max(4, callAudioLevel * 24 * (1 + Math.sin(Date.now() / 200 + i) * 0.3))}px`,
                            backgroundColor: callAudioLevel > 0.05 ? '#43b581' : 'rgba(255,255,255,0.2)',
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Your mic status - small pill at top */}
                <div className={styles.callSelfPill}>
                  <div className={styles.callSelfAvatar} style={user.avatarUrl ? { backgroundImage: `url(${user.avatarUrl})`, backgroundSize: 'cover' } : {}}>
                    {!user.avatarUrl && user.username.charAt(0).toUpperCase()}
                  </div>
                  <span>{user.username}</span>
                  {callMicMuted ? <MicOff size={14} style={{ color: '#ed4245' }} /> : <Mic size={14} style={{ color: '#43b581' }} />}
                </div>
              </div>
            )}

            {/* Controls */}
            <div className={styles.callControls}>
              <button
                className={`${styles.callBtn} ${callMicMuted ? styles.callBtnMuted : ''}`}
                onClick={() => { setCallMicMuted(!callMicMuted); callLocalStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = callMicMuted; }); }}
                title={callMicMuted ? 'Unmute' : 'Mute'}
              >
                {callMicMuted ? <MicOff size={22} /> : <Mic size={22} />}
              </button>
              {activeCall.type === 'video' && (
                <button
                  className={`${styles.callBtn} ${callCamOff ? styles.callBtnMuted : ''}`}
                  onClick={() => { setCallCamOff(!callCamOff); callLocalStreamRef.current?.getVideoTracks().forEach(t => { t.enabled = callCamOff; }); }}
                  title={callCamOff ? 'Turn on camera' : 'Turn off camera'}
                >
                  <Camera size={22} />
                </button>
              )}
              <button
                className={`${styles.callBtn} ${styles.callBtnEnd}`}
                onClick={() => { if (socket && activeCall.peerSocketId) socket.emit('dm-call-end', { toSocketId: activeCall.peerSocketId }); endCall(); }}
                title="End Call"
              >
                <PhoneOff size={22} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── SETTINGS ── */}
      {showSettings && (
        <SettingsShell
          active={settingsTab}
          onSelect={setSettingsTab}
          onClose={closeSettings}
          wide={settingsTab === 'profile' || settingsTab === 'shop'}
          startOnPage={settingsDirect}
          sections={[
            { label: 'You', items: [
              { id: 'account', label: 'My Account', icon: <UserCheck size={16} /> },
              { id: 'profile', label: 'Profile', icon: <Pencil size={16} /> },
              { id: 'shop', label: 'Shop', icon: <ShoppingBag size={16} /> },
              { id: 'ascend', label: 'Ascend', icon: <Gem size={16} /> },
            ] },
            { label: 'App', items: [
              { id: 'appearance', label: 'Appearance', icon: <Palette size={16} /> },
              { id: 'voice', label: 'Voice & Video', icon: <Mic size={16} /> },
              { id: 'sounds', label: 'Sounds', icon: <Volume2 size={16} /> },
              { id: 'notifications', label: 'Notifications', icon: <Bell size={16} /> },
            ] },
            { label: 'Bimzi', items: [
              { id: 'download', label: 'Get the app', icon: <Download size={16} />, onClick: () => window.open('/download', '_blank') },
              { id: 'logout', label: 'Log out', icon: <LogOut size={16} />, danger: true, onClick: handleLogout },
            ] },
          ]}
        >
              {settingsTab === 'account' && (
                <AccountPanel user={user} token={token} onToken={t => { setToken(t); localStorage.setItem('token', t); }} onEditProfile={() => setSettingsTab('profile')} />
              )}

              {settingsTab === 'profile' && (
                <>
                  <ProfileEditor profile={user} token={token} onSaved={updated => applySavedProfile(updated as User)} />
                </>
              )}

              {(settingsTab === 'shop' || settingsTab === 'ascend') && (
                <ShopPanel key={settingsTab} mode={settingsTab} user={user} token={token} onProfile={updated => applySavedProfile(updated as User)} onAscend={() => setSettingsTab('ascend')} />
              )}
              {settingsTab === 'appearance' && <AppearancePanel />}
              {settingsTab === 'sounds' && <SoundsPanel />}

              {settingsTab === 'voice' && (
                <>
                  <h2 className={styles.settingsTitle}>Voice & Video Settings</h2>
                  
                  {/* Input Device Selection */}
                  <div className={styles.settingsSection}>
                    <div className={styles.settingsSectionTitle}>INPUT DEVICE (MICROPHONE)</div>
                    <select
                      className={styles.modalInput}
                      style={{ marginTop: 6, background: 'var(--bg-tertiary)', color: '#fff', cursor: 'pointer' }}
                      value={selectedInputDevice}
                      onChange={e => setSelectedInputDevice(e.target.value)}
                    >
                      <option value="">Default Microphone</option>
                      {audioInputDevices.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>
                      ))}
                    </select>
                  </div>

                  {/* Output Device Selection */}
                  <div className={styles.settingsSection} style={{ marginTop: 14 }}>
                    <div className={styles.settingsSectionTitle}>OUTPUT DEVICE (HEADPHONES / SPEAKERS)</div>
                    <select
                      className={styles.modalInput}
                      style={{ marginTop: 6, background: 'var(--bg-tertiary)', color: '#fff', cursor: 'pointer' }}
                      value={selectedOutputDevice}
                      onChange={e => setSelectedOutputDevice(e.target.value)}
                    >
                      <option value="">Default Output Device</option>
                      {audioOutputDevices.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Headphones / Speaker ${i + 1}`}</option>
                      ))}
                    </select>
                  </div>

                  {/* Mic Test Visualizer */}
                  <div className={styles.settingsSection} style={{ marginTop: 16 }}>
                    <div className={styles.settingsSectionTitle}>MIC TEST</div>
                    <div style={{ background: 'var(--bg-tertiary)', padding: 16, borderRadius: 10 }}>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                        Speak into your mic to test if audio is being picked up correctly.
                      </p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <button
                          className={micTestState === 'recording' ? 'btn-danger' : micTestState === 'playing' ? 'btn-primary' : 'btn-primary'}
                          style={{
                            padding: '8px 16px', fontSize: '0.85rem', whiteSpace: 'nowrap',
                            background: micTestState === 'recording' ? '#ed4245' : micTestState === 'playing' ? '#57f287' : undefined,
                            color: micTestState === 'playing' ? '#000' : '#fff', fontWeight: 700
                          }}
                          disabled={micTestState !== 'idle'}
                          onClick={async () => {
                            if (micTestState !== 'idle') return;
                            try {
                              const stream = await navigator.mediaDevices.getUserMedia({
                                audio: {
                                  echoCancellation: true,
                                  noiseSuppression: true,
                                  autoGainControl: true,
                                  sampleRate: { ideal: 48000 },
                                  deviceId: selectedInputDevice ? { exact: selectedInputDevice } : undefined,
                                },
                              });

                              setMicTestState('recording');
                              setMicTestVolume(0);

                              const mediaRecorder = new MediaRecorder(stream);
                              const chunks: Blob[] = [];
                              mediaRecorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };

                              const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
                              const audioCtx = new AudioCtxClass();
                              const analyser = audioCtx.createAnalyser();
                              analyser.fftSize = 256;
                              const source = audioCtx.createMediaStreamSource(stream);
                              source.connect(analyser);

                              const data = new Uint8Array(analyser.frequencyBinCount);
                              let recordingActive = true;

                              const checkVolume = () => {
                                if (!recordingActive) return;
                                analyser.getByteFrequencyData(data);
                                const avg = data.reduce((a, b) => a + b, 0) / data.length;
                                setMicTestVolume(Math.min(Math.round((avg / 50) * 100), 100));
                                requestAnimationFrame(checkVolume);
                              };
                              checkVolume();

                              mediaRecorder.start();

                              setTimeout(() => {
                                recordingActive = false;
                                try { mediaRecorder.stop(); } catch {}
                                stream.getTracks().forEach(t => t.stop());
                                audioCtx.close();

                                mediaRecorder.onstop = () => {
                                  setMicTestState('playing');
                                  const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
                                  const audioUrl = URL.createObjectURL(blob);
                                  const playbackAudio = new Audio(audioUrl);
                                  playbackAudio.volume = 1.0;
                                  
                                  if (selectedOutputDevice && (playbackAudio as any).setSinkId) {
                                    (playbackAudio as any).setSinkId(selectedOutputDevice).catch(() => {});
                                  }

                                  playbackAudio.play().catch(() => {});
                                  playbackAudio.onended = () => {
                                    setMicTestState('idle');
                                    setMicTestVolume(0);
                                    URL.revokeObjectURL(audioUrl);
                                  };
                                };
                              }, 2500);
                            } catch {
                              alert('Unable to access microphone for test.');
                              setMicTestState('idle');
                              setMicTestVolume(0);
                            }
                          }}
                        >
                          {micTestState === 'recording' ? '🎙️ Recording...' : micTestState === 'playing' ? '🔊 Playing Back...' : 'Test Mic 🎙️'}
                        </button>

                        <div style={{ flex: 1, height: 12, background: 'rgba(255,255,255,0.08)', borderRadius: 6, overflow: 'hidden', position: 'relative' }}>
                          <div
                            style={{
                              height: '100%',
                              width: `${micTestVolume}%`,
                              background: 'linear-gradient(90deg, #57f287 0%, #fee75c 70%, #ed4245 100%)',
                              borderRadius: 6,
                              transition: 'width 0.05s ease-out',
                              boxShadow: '0 0 10px rgba(87,242,135,0.5)',
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: micTestVolume > 0 ? '#57f287' : 'var(--text-muted)', minWidth: 35 }}>
                          {micTestVolume}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Processing Toggles */}
                  <div className={styles.settingsSection} style={{ marginTop: 16 }}>
                    <div className={styles.settingsSectionTitle}>VOICE PROCESSING</div>
                    <div className={styles.settingsToggleRow}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Echo Cancellation</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Prevents audio feedback in voice channels</div>
                      </div>
                      <div style={{ width: 44, height: 24, background: 'var(--accent)', borderRadius: 12, position: 'relative', cursor: 'pointer' }}>
                        <div style={{ width: 18, height: 18, background: '#fff', borderRadius: '50%', position: 'absolute', top: 3, right: 3 }} />
                      </div>
                    </div>
                  </div>
                  <div className={styles.settingsSection} style={{ marginTop: 16 }}>
                    <div className={styles.settingsSectionTitle}>TURN/ICE Configuration</div>
                    <div style={{ padding: 12, background: 'var(--bg-tertiary)', borderRadius: 8, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      ✅ Dynamic TURN relay active — cross-region voice calls supported (India ↔ Pakistan, etc.)
                    </div>
                  </div>
                </>
              )}

              {settingsTab === 'notifications' && (
                <>
                  <h2 className={styles.settingsTitle}>Notifications</h2>
                  <div className={styles.settingsSection}>
                    <div className={styles.settingsSectionTitle}>Desktop Notifications</div>
                    <div className={styles.settingsToggleRow}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Enable Notifications</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Get notified for new messages</div>
                      </div>
                      <button style={{ padding: '6px 14px', borderRadius: 6, background: 'var(--accent)', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }} onClick={() => {
                        if ('Notification' in window) {
                          Notification.requestPermission().then(p => showToast(p === 'granted' ? 'Desktop notifications are on' : 'Notifications are blocked. Allow them in your browser settings.', p !== 'granted'));
                        }
                      }}>Enable</button>
                    </div>
                  </div>
                </>
              )}
        </SettingsShell>
      )}

      {/* ── SERVER SETTINGS MODAL ── */}
      <AnimatePresence>
        {showServerSettings && activeServer && (
          <motion.div className={styles.modalOverlay} onClick={() => setShowServerSettings(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className={`${styles.modal} ${styles.realmModal}`} data-settings-modal="open" onClick={e => e.stopPropagation()} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <button className={styles.modalCloseX} onClick={() => setShowServerSettings(false)} aria-label="Close"><X size={18} /></button>
              <h2 className={styles.modalTitle}>Realm settings</h2>

              <label className={styles.settingsLabel} htmlFor="realm-name">Realm name</label>
              <form style={{ display: 'flex', gap: 8 }} onSubmit={async e => { e.preventDefault(); if (await patchServer({ name: renameServerInput })) showToast('Realm renamed'); }}>
                <input id="realm-name" className={styles.modalInput} value={renameServerInput} onChange={e => setRenameServerInput(e.target.value)} maxLength={48} style={{ flex: 1, marginBottom: 0 }} />
                <button type="submit" className="btn-primary" disabled={renameServerInput.trim() === activeServer.name || renameServerInput.trim().length < 2}>Save</button>
              </form>

              <label className={styles.settingsLabel} style={{ marginTop: 18 }}>Invite link</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input className={styles.modalInput} value={activeServer.inviteCode ? inviteLink(activeServer) : 'No invite link'} readOnly style={{ flex: '1 1 220px', marginBottom: 0 }} onFocus={e => e.currentTarget.select()} />
                <button className="btn-primary" onClick={() => copyInvite(activeServer)}><Copy size={14} /> Copy</button>
                <button className="btn-secondary" onClick={async () => { if (window.confirm('Make a new invite link? The old link stops working.') && await patchServer({ resetInvite: true })) showToast('New invite link made'); }}>New link</button>
              </div>

              <label className={styles.settingsLabel} style={{ marginTop: 18 }}>Channels</label>
              <div className={styles.realmChannelList}>
                {channels.map(ch => (
                  <div key={ch.id} className={styles.realmChannelRow}>
                    {ch.type === 'TEXT' ? <Hash size={15} /> : <Volume2 size={15} />}
                    <span>{ch.name}</span>
                    <button onClick={() => { setShowServerSettings(false); openChannelEdit(ch); }} title={`Edit ${ch.name}`} aria-label={`Edit ${ch.name}`}><Pencil size={14} /></button>
                    <button onClick={() => deleteChannel(ch)} title={`Delete ${ch.name}`} aria-label={`Delete ${ch.name}`} disabled={channels.length <= 1}><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
              <button className="btn-secondary" style={{ marginTop: 8 }} onClick={() => { setShowServerSettings(false); setNewChannelType('TEXT'); setCreateChannelError(''); setShowCreateChannel(true); }}><Plus size={14} /> Create channel</button>

              {serverActionError && <div className={styles.formError} role="alert">{serverActionError}</div>}

              {realmAccess?.canModerate && token && (
                <RealmModeration serverId={activeServer.id} token={token} onDone={text => showToast(text)} />
              )}

              <div className={styles.dangerZone}>
                <div>
                  <strong>Delete this realm</strong>
                  <p>Removes every channel and message for everyone.</p>
                </div>
                <button className={styles.dangerBtn} onClick={leaveOrDeleteServer}><Trash2 size={14} /> Delete realm</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── CHANNEL SETTINGS MODAL ── */}
      <AnimatePresence>
        {channelEdit && (
          <motion.div className={styles.modalOverlay} onClick={() => setChannelEdit(null)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.form className={styles.modal} onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); void saveChannelEdit(); }}
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <button type="button" className={styles.modalCloseX} onClick={() => setChannelEdit(null)} aria-label="Close"><X size={18} /></button>
              <h2 className={styles.modalTitle}>Edit {channelEdit.channel.type === 'TEXT' ? '#' : ''}{channelEdit.channel.name}</h2>
              <label className={styles.settingsLabel} htmlFor="ch-name">Channel name</label>
              <input id="ch-name" className={styles.modalInput} value={channelEdit.name} maxLength={40} onChange={e => setChannelEdit(c => c && { ...c, name: e.target.value })} />
              {channelEdit.channel.type === 'TEXT' && (
                <>
                  <label className={styles.settingsLabel} htmlFor="ch-topic">Topic</label>
                  <textarea id="ch-topic" className={styles.modalInput} rows={3} maxLength={1024} placeholder="Tell people what this channel is for"
                    value={channelEdit.topic} onChange={e => setChannelEdit(c => c && { ...c, topic: e.target.value })} style={{ resize: 'vertical', fontFamily: 'inherit' }} />
                  <label className={styles.settingsLabel} htmlFor="ch-slow">Slow mode</label>
                  <select id="ch-slow" className={styles.modalInput} value={channelEdit.slowmodeSec} onChange={e => setChannelEdit(c => c && { ...c, slowmodeSec: Number(e.target.value) })}>
                    {SLOWMODE_STEPS.map(sec => <option key={sec} value={sec}>{sec === 0 ? 'Off' : shortWait(sec)}</option>)}
                  </select>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '-4px 0 12px' }}>Members wait this long between messages. Moderators are not limited.</p>
                </>
              )}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn-secondary" onClick={() => setChannelEdit(null)}>Cancel</button>
                <button type="submit" className="btn-primary">Save changes</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── USER PROFILE POPUP ── */}
      <AnimatePresence>
        {selectedUserForProfile && (
          <motion.div className={styles.modalOverlay} onClick={() => setSelectedUserForProfile(null)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className={styles.profilePopupShell} onClick={e => e.stopPropagation()} initial={{ opacity: 0, scale: 0.94, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }}>
              <button className={styles.profileCloseBtn} onClick={() => setSelectedUserForProfile(null)} title="Close"><X size={16} /></button>
              <ProfileCard profile={selectedUserForProfile} online={isUserOnline(selectedUserForProfile.id)}>
                {selectedUserForProfile.id === user?.id && (
                  <button className="btn-secondary" style={{ width: '100%', padding: '8px 0', fontSize: '0.85rem' }} onClick={() => { setSelectedUserForProfile(null); setSettingsTab('profile'); setSettingsDirect(true); setShowSettings(true); }}>
                    <Pencil size={14} /> Edit profile
                  </button>
                )}
                {selectedUserForProfile.id !== user?.id && (
                  <div className={styles.profileActions} style={{ marginTop: 12, display: 'flex', gap: 8, flexDirection: 'column' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn-primary" style={{ padding: '8px 16px', fontSize: '0.85rem', flex: 1 }} onClick={() => { const target = selectedUserForProfile; setSelectedUserForProfile(null); openDirectMessage(target); }}>
                        <MessageSquare size={14} /> Send Message
                      </button>
                      <button className="btn-secondary" style={{ padding: '8px 12px', fontSize: '0.85rem' }} onClick={() => { const target = selectedUserForProfile; setSelectedUserForProfile(null); startCall(target, 'voice'); }}>
                        <Phone size={14} /> Call
                      </button>
                    </div>

                    {/* Friend Status Button */}
                    {friends.some(f => f.id === selectedUserForProfile.id) ? (
                      <button className="btn-secondary" style={{ width: '100%', padding: '8px 0', fontSize: '0.82rem', color: '#57f287', background: 'rgba(87,242,135,0.1)', border: '1px solid rgba(87,242,135,0.3)', cursor: 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                        <UserCheck size={14} /> Friends
                      </button>
                    ) : pendingSent.some(p => p.receiverId === selectedUserForProfile.id) ? (
                      <button className="btn-secondary" style={{ width: '100%', padding: '8px 0', fontSize: '0.82rem', color: '#a78bfa', background: 'rgba(167,139,250,0.1)', border: '1px solid rgba(167,139,250,0.3)', cursor: 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                        <UserPlus size={14} /> Friend Request Sent
                      </button>
                    ) : pendingReceived.some(p => p.senderId === selectedUserForProfile.id) ? (
                      <button className="btn-primary" style={{ width: '100%', padding: '8px 0', fontSize: '0.82rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={() => {
                        const req = pendingReceived.find(p => p.senderId === selectedUserForProfile.id);
                        if (req) handleFriendRequestAction(req.id, 'ACCEPT');
                      }}>
                        <Check size={14} /> Accept friend request
                      </button>
                    ) : (
                      <button className="btn-primary" style={{ width: '100%', padding: '8px 0', fontSize: '0.82rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={async () => {
                        const r = await requestFriend({ userId: selectedUserForProfile.id });
                        if (r) showToast('error' in r ? r.error : r.text, 'error' in r);
                      }}>
                        <UserPlus size={14} /> Add Friend
                      </button>
                    )}
                    {!isHome && activeServer && realmAccess?.canModerate && token && selectedUserForProfile.id !== activeServer.ownerId
                      && serverMembers.some(m => m.id === selectedUserForProfile.id) && (
                      <ModerationTools
                        serverId={activeServer.id}
                        serverName={activeServer.name}
                        target={selectedUserForProfile}
                        token={token}
                        socket={socket}
                        onDone={text => {
                          showToast(text);
                          if (/kicked|banned/.test(text)) {
                            const goneId = selectedUserForProfile.id;
                            setServerMembers(prev => prev.filter(m => m.id !== goneId));
                            setSelectedUserForProfile(null);
                          }
                        }}
                      />
                    )}
                  </div>
                )}
              </ProfileCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── CREATE / JOIN SERVER MODAL ── */}
      <AnimatePresence>
        {showCreateServer && (
          <motion.div className={styles.modalOverlay} onClick={() => setShowCreateServer(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className={styles.modal} onClick={e => e.stopPropagation()} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <button
                  className={addServerTab === 'create' ? 'btn-primary' : 'btn-secondary'}
                  style={{ flex: 1 }}
                  onClick={() => setAddServerTab('create')}
                >
                  <Plus size={14} /> Create
                </button>
                <button
                  className={addServerTab === 'join' ? 'btn-primary' : 'btn-secondary'}
                  style={{ flex: 1 }}
                  onClick={() => setAddServerTab('join')}
                >
                  <Link size={14} /> Join
                </button>
              </div>

              {addServerTab === 'create' ? (
                <>
                  <h2 className={styles.modalTitle}>Create a realm</h2>
                  <p className={styles.modalSubtitle}>A realm is your own place for friends: text channels, voice and streams.</p>
                  <input
                    className={styles.modalInput}
                    placeholder={`${user.displayName || user.username}'s realm`}
                    maxLength={48}
                    value={newServerName}
                    onChange={e => { setNewServerName(e.target.value); setCreateServerError(''); }}
                    onKeyDown={e => e.key === 'Enter' && createServer()}
                    autoFocus
                  />
                  {createServerError && <div className={styles.formError} role="alert">{createServerError}</div>}
                  <div className={styles.modalActions}>
                    <button className="btn-secondary" onClick={() => setShowCreateServer(false)}>Cancel</button>
                    <button className="btn-primary" onClick={createServer} disabled={newServerName.trim().length < 2}>Create realm</button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className={styles.modalTitle}>Join a realm</h2>
                  <p className={styles.modalSubtitle}>Paste the invite link or code a friend sent you.</p>
                  <input
                    className={styles.modalInput}
                    placeholder="abc12345 or a full invite link"
                    value={joinInviteInput}
                    onChange={e => { setJoinInviteInput(e.target.value); setJoinServerError(''); }}
                    onKeyDown={e => e.key === 'Enter' && joinServerByCode(joinInviteInput)}
                    autoFocus
                  />
                  {joinServerError && <div style={{ color: '#ed4245', fontSize: '0.85rem', marginTop: 6, fontWeight: 600 }}>{joinServerError}</div>}
                  <div className={styles.modalActions}>
                    <button className="btn-secondary" onClick={() => setShowCreateServer(false)}>Cancel</button>
                    <button className="btn-primary" onClick={() => joinServerByCode(joinInviteInput)} disabled={!joinInviteInput.trim()}>Join realm</button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>


      {/* ── CREATE CHANNEL MODAL ── */}
      <AnimatePresence>
        {showCreateChannel && (
          <motion.div className={styles.modalOverlay} onClick={() => setShowCreateChannel(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className={styles.modal} onClick={e => e.stopPropagation()} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              <h2 className={styles.modalTitle}>Create channel</h2>
              <p className={styles.modalSubtitle}>in {activeServer?.name}</p>
              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <button className={newChannelType === 'TEXT' ? 'btn-primary' : 'btn-secondary'} style={{ flex: 1 }} onClick={() => setNewChannelType('TEXT')}><Hash size={14} /> Text</button>
                <button className={newChannelType === 'VOICE' ? 'btn-primary' : 'btn-secondary'} style={{ flex: 1 }} onClick={() => setNewChannelType('VOICE')}><Volume2 size={14} /> Voice</button>
              </div>
              <input className={styles.modalInput} placeholder={newChannelType === 'TEXT' ? 'new-channel' : 'Voice room'} maxLength={40} value={newChannelName} onChange={e => { setNewChannelName(newChannelType === 'TEXT' ? e.target.value.toLowerCase().replace(/\s/g, '-') : e.target.value); setCreateChannelError(''); }} onKeyDown={e => e.key === 'Enter' && createChannel()} autoFocus />
              {createChannelError && <div className={styles.formError} role="alert">{createChannelError}</div>}
              <div className={styles.modalActions}>
                <button className="btn-secondary" onClick={() => setShowCreateChannel(false)}>Cancel</button>
                <button className="btn-primary" onClick={createChannel} disabled={!newChannelName.trim()}>Create channel</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {lkCall && (
        <CallStage
          call={lkCall}
          voice={lk}
          minimized={callMinimized}
          onMinimize={setCallMinimized}
          onAccept={acceptLkCall}
          onDecline={hangupLkCall}
          onHangup={hangupLkCall}
          onError={msg => showToast(msg, true)}
        />
      )}

      <AnimatePresence>
        {appToast && (
          <motion.div className={`${styles.appToast} ${appToast.error ? styles.appToastError : ''}`} role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} onClick={() => setAppToast(null)}>
            {appToast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden global audio element for DM Calls */}
      <audio ref={callRemoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
    </div>
    </>
  );
}

