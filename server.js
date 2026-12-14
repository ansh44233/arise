const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');
const { Server } = require('socket.io');
const lkProxy = require('./livekit-proxy');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');

// Small Prisma client for socket-side checks (created on first use).
let prismaClient = null;
const db = () => { if (!prismaClient) { const { PrismaClient } = require('@prisma/client'); prismaClient = new PrismaClient(); } return prismaClient; };
async function canCall(a, b) {
  try {
    const friend = await db().friendship.findFirst({ where: { status: 'ACCEPTED', OR: [{ senderId: a, receiverId: b }, { senderId: b, receiverId: a }] }, select: { id: true } });
    if (friend) return true;
    const dm = await db().directConversation.findFirst({ where: { OR: [{ userOneId: a, userTwoId: b }, { userOneId: b, userTwoId: a }] }, select: { id: true } });
    return Boolean(dm);
  } catch (e) { console.error('canCall failed', e.message); return false; }
}

const JWT_SECRET = process.env.JWT_SECRET || 'arise-secret-fresh-reset-2026';

const dev = process.env.NODE_ENV !== 'production';
const hostname = '0.0.0.0';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const useLkProxy = lkProxy.enabled();
  const server = createServer((req, res) => {
    if (useLkProxy && lkProxy.matches(req.url)) return lkProxy.proxyHttp(req, res);
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  // WebSocket upgrades: /lk goes to LiveKit, /socket.io is handled by socket.io below.
  server.on('upgrade', (req, socket, head) => {
    if (useLkProxy && lkProxy.matches(req.url)) return lkProxy.proxyUpgrade(req, socket, head);
    if (!dev && !(req.url || '').startsWith('/socket.io')) socket.destroy();
  });

  const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    pingTimeout: 10000,
    pingInterval: 5000,
    transports: ['websocket', 'polling'],
    // Leave other upgrade requests (the /lk voice proxy) alone instead of closing them.
    destroyUpgrade: false,
  });

  // socket.id -> { userId, username, avatarUrl }. One person may have several sockets (PC app, phone, browser tabs).
  const connectedUsers = new Map();
  // userId -> the newest socket.id (used only to answer "is this person online").
  const userSocketMap = new Map();
  const userRoom = (userId) => `user:${userId}`;
  const isOnline = (userId) => { for (const u of connectedUsers.values()) if (u.userId === userId) return true; return false; };

  // Voice presence, per channel id and per person (not per socket), so a page reload or network blip does not
  // make someone vanish from the channel: channelId -> Map<userId, { userId, username, avatarUrl, socketId, sockets:Set, leaveTimer }>
  const voiceChannelUsers = new Map();
  const VOICE_GRACE_MS = 20000;

  function broadcastOnlineUsers() {
    const seen = new Map();
    for (const u of connectedUsers.values()) seen.set(u.userId, u);
    io.emit('online-users-update', Array.from(seen.values()));
  }

  function voiceList(channelId) {
    const usersMap = voiceChannelUsers.get(channelId);
    return usersMap ? Array.from(usersMap.values()).map(u => ({ userId: u.userId, username: u.username, avatarUrl: u.avatarUrl, socketId: u.socketId, channelId })) : [];
  }
  function broadcastVoiceUsers(channelId) {
    io.emit('voice-users-update', { channelId, users: voiceList(channelId) });
  }
  /** Removes a person from a voice channel and tells everyone (mesh peers get voice-peer-left for each socket). */
  function dropVoiceUser(channelId, userId) {
    const map = voiceChannelUsers.get(channelId);
    const entry = map && map.get(userId);
    if (!entry) return;
    if (entry.leaveTimer) clearTimeout(entry.leaveTimer);
    map.delete(userId);
    if (!map.size) voiceChannelUsers.delete(channelId);
    for (const sid of entry.sockets) {
      io.sockets.sockets.get(sid)?.leave(`voice:${channelId}`);
      io.to(`voice:${channelId}`).emit('voice-peer-left', { socketId: sid });
    }
    broadcastVoiceUsers(channelId);
  }

  // Channel rooms carry new messages. Sockets join the rooms of every channel in their realms, after a membership check.
  async function channelIdsFor(userId) {
    try {
      const rows = await db().channel.findMany({
        where: { server: { OR: [{ ownerId: userId }, { members: { some: { userId } } }] } },
        select: { id: true },
      });
      return rows.map(r => r.id);
    } catch (e) { console.error('channel rooms failed', e.message); return []; }
  }
  async function mayJoinChannel(userId, channelId) {
    try {
      const ch = await db().channel.findFirst({
        where: { id: channelId, server: { OR: [{ ownerId: userId }, { members: { some: { userId } } }] } },
        select: { id: true },
      });
      return Boolean(ch);
    } catch { return false; }
  }

  // API routes run in this same process; they push live updates through these helpers instead of trusting the
  // sender's own socket (which may be reconnecting at that moment).
  globalThis.__bimziRealtime = {
    toChannel: (channelId, event, payload) => io.to(channelId).emit(event, payload),
    toUser: (userId, event, payload) => io.to(userRoom(userId)).emit(event, payload),
    isOnline: (userId) => isOnline(userId),
    // Realm membership changed: move all of a person's sockets in or out of those channel rooms.
    joinUserRooms: (userId, channelIds) => { if (channelIds.length) io.in(userRoom(userId)).socketsJoin(channelIds); },
    leaveUserRooms: (userId, channelIds) => { if (channelIds.length) io.in(userRoom(userId)).socketsLeave(channelIds); },
    joinChannel: async (channelId) => {
      // A new channel: every connected member joins its room.
      for (const s of io.sockets.sockets.values()) {
        if (s.data.userId && await mayJoinChannel(s.data.userId, channelId)) s.join(channelId);
      }
    },
  };

  // Sockets prove who they are with the same token as the HTTP API (sent in the handshake).
  io.use((socket, nextFn) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (token) {
      try {
        const payload = jwt.verify(token, JWT_SECRET);
        socket.data.userId = payload.userId;
      } catch { /* treated as signed out */ }
    }
    nextFn();
  });

  // ── 1:1 CALLS (ringing only; media goes through LiveKit) ──
  // callId -> { id, from, to, type, state: 'ringing' | 'live', timer }
  const calls = new Map();
  const RING_MS = 45000;
  const emitToUser = (userId, event, payload) => {
    io.to(userRoom(userId)).emit(event, payload);
    return isOnline(userId);
  };
  const callOf = (userId) => { for (const c of calls.values()) if (c.from === userId || c.to === userId) return c; return null; };
  const finishCall = (call, event, payload) => {
    if (call.timer) clearTimeout(call.timer);
    calls.delete(call.id);
    emitToUser(call.from, event, { callId: call.id, ...payload });
    emitToUser(call.to, event, { callId: call.id, ...payload });
  };

  io.on('connection', (socket) => {
    const me = () => socket.data.userId || null;
    if (me()) {
      socket.join(userRoom(me()));
      channelIdsFor(me()).then(ids => { if (socket.connected && ids.length) socket.join(ids); });
      // Who is in which voice channel right now.
      for (const cId of voiceChannelUsers.keys()) socket.emit('voice-users-update', { channelId: cId, users: voiceList(cId) });
    }

    socket.on('call:invite', async ({ toUserId, type, from } = {}) => {
      const uid = me();
      if (!uid || !toUserId || toUserId === uid) return;
      if (!(await canCall(uid, toUserId))) { socket.emit('call:failed', { reason: 'You can only call friends.' }); return; }
      if (callOf(uid)) { socket.emit('call:failed', { reason: 'You are already in a call.' }); return; }
      if (callOf(toUserId)) { socket.emit('call:failed', { reason: 'They are in another call.' }); return; }
      if (!isOnline(toUserId)) { socket.emit('call:failed', { reason: 'They are offline right now.' }); return; }
      const call = { id: randomUUID(), from: uid, to: toUserId, type: type === 'video' ? 'video' : 'voice', state: 'ringing', timer: null };
      call.timer = setTimeout(() => { if (calls.get(call.id)?.state === 'ringing') finishCall(call, 'call:missed', {}); }, RING_MS);
      calls.set(call.id, call);
      socket.emit('call:ringing', { callId: call.id, toUserId, type: call.type });
      const caller = connectedUsers.get(socket.id) || {};
      emitToUser(toUserId, 'call:incoming', {
        callId: call.id,
        type: call.type,
        from: { id: uid, username: caller.username || (from && from.username) || 'Someone', avatarUrl: caller.avatarUrl || (from && from.avatarUrl) || null },
      });
    });

    socket.on('call:accept', ({ callId } = {}) => {
      const call = calls.get(callId);
      if (!call || call.to !== me() || call.state !== 'ringing') return;
      call.state = 'live';
      if (call.timer) clearTimeout(call.timer);
      call.timer = null;
      emitToUser(call.from, 'call:accepted', { callId });
      // Answered here: the callee's other devices stop ringing.
      socket.to(userRoom(call.to)).emit('call:taken', { callId });
    });

    socket.on('call:decline', ({ callId } = {}) => {
      const call = calls.get(callId);
      if (call && call.to === me()) finishCall(call, 'call:declined', {});
    });

    socket.on('call:end', ({ callId } = {}) => {
      const call = calls.get(callId);
      const uid = me();
      if (call && (call.from === uid || call.to === uid)) finishCall(call, call.state === 'ringing' ? 'call:cancelled' : 'call:ended', { by: uid });
    });

    // ── ONLINE PRESENCE ──────────────────────────────
    socket.on('user-online', (userData) => {
      if (!userData?.userId) return;
      // Only the account this socket signed in as can go online (older clients without a token still work).
      if (socket.data.userId && socket.data.userId !== userData.userId) return;

      // Several devices at once are fine (like Discord): PC app, phone and browser all stay signed in.
      connectedUsers.set(socket.id, { userId: userData.userId, username: userData.username, avatarUrl: userData.avatarUrl, socketId: socket.id });
      userSocketMap.set(userData.userId, socket.id);
      socket.join(userRoom(userData.userId));
      broadcastOnlineUsers();
    });

    // ── TEXT CHANNEL ROOMS ────────────────────────────
    socket.on('join-channel', async (channelId) => {
      if (typeof channelId !== 'string' || socket.rooms.has(channelId)) return;
      const uid = me();
      if (uid && await mayJoinChannel(uid, channelId)) socket.join(channelId);
    });

    socket.on('leave-channel', () => { /* rooms stay joined so unread badges keep working */ });

    // Older clients still send this; new messages are now pushed by the API itself, so it is ignored.
    socket.on('send-message', () => {});

    // Edits, deletes, reactions and pins, relayed to everyone viewing the channel.
    // The change itself was already saved (and permission-checked) by the HTTP API.
    const CHANNEL_EVENTS = new Set(['message-edited', 'message-deleted', 'reactions-updated', 'pin-updated', 'channel-updated']);
    socket.on('channel-event', ({ channelId, type, payload } = {}) => {
      if (typeof channelId !== 'string' || !CHANNEL_EVENTS.has(type) || !socket.rooms.has(channelId)) return;
      socket.to(channelId).emit('channel-event', { channelId, type, payload });
    });

    // ── DIRECT MESSAGES ───────────────────────────────
    // DMs are pushed by the API to both people; kept for older clients only.
    socket.on('send-dm', () => {});

    socket.on('profile-updated', ({ user }) => {
      socket.broadcast.emit('profile-updated', { user });
    });

    // ── VOICE CHANNEL (multi-user WebRTC mesh) ────────
    socket.on('voice-join', ({ channelId, userId, username, avatarUrl, sfu } = {}) => {
      const uid = me() || userId;
      if (!uid || typeof channelId !== 'string' || !channelId) return;
      if (me() && userId && userId !== me()) return;

      // One voice channel per person: leave any other one first.
      for (const [cId, map] of voiceChannelUsers) {
        if (cId !== channelId && map.has(uid)) dropVoiceUser(cId, uid);
      }
      if (!voiceChannelUsers.has(channelId)) voiceChannelUsers.set(channelId, new Map());
      const map = voiceChannelUsers.get(channelId);
      const existing = map.get(uid);
      if (existing) {
        if (existing.leaveTimer) { clearTimeout(existing.leaveTimer); existing.leaveTimer = null; }
        existing.sockets.add(socket.id);
        existing.socketId = socket.id;
        if (username) existing.username = username;
        if (avatarUrl !== undefined) existing.avatarUrl = avatarUrl;
      } else {
        map.set(uid, { userId: uid, username: username || 'Someone', avatarUrl: avatarUrl || null, socketId: socket.id, sockets: new Set([socket.id]), leaveTimer: null });
      }
      socket.join(`voice:${channelId}`);
      socket.data.voiceChannelId = channelId;

      // Old mesh mode only (LiveKit clients send sfu: true and need presence only).
      if (!sfu) {
        map.forEach((peer) => {
          if (peer.userId === uid) return;
          io.sockets.sockets.get(peer.socketId)?.emit('voice-new-peer', { socketId: socket.id, userId: uid, username, avatarUrl });
          socket.emit('voice-existing-peer', { socketId: peer.socketId, userId: peer.userId, username: peer.username, avatarUrl: peer.avatarUrl });
        });
      }
      broadcastVoiceUsers(channelId);
    });

    socket.on('voice-leave', (data) => {
      const channelId = typeof data === 'string' ? data : data?.channelId;
      const uid = me() || connectedUsers.get(socket.id)?.userId;
      if (!uid || !channelId) return;
      socket.data.voiceChannelId = null;
      dropVoiceUser(channelId, uid);
    });

    // ── WebRTC SIGNALING (voice channel & screenshare) ─────
    socket.on('screenshare-start', ({ channelId, username, userId }) => {
      socket.broadcast.emit('screenshare-started', { socketId: socket.id, username, userId, channelId });
    });

    socket.on('screenshare-stop', ({ channelId }) => {
      socket.broadcast.emit('screenshare-stopped', { socketId: socket.id, channelId });
    });

    // Relay offer/answer/ice-candidate between specific sockets
    socket.on('webrtc-signal', ({ to, signal, fromUserId, fromUsername }) => {
      const targetSock = io.sockets.sockets.get(to);
      if (targetSock) {
        targetSock.emit('webrtc-signal', {
          from: socket.id,
          fromUserId,
          fromUsername,
          signal,
        });
      }
    });

    // ── 1-on-1 DM CALL SIGNALING ──────────────────────
    socket.on('dm-call-offer', ({ targetUserId, offer, callerName, callType }) => {
      if (targetUserId) {
        io.to(userRoom(targetUserId)).emit('dm-incoming-call', {
          fromSocketId: socket.id,
          fromUserId: connectedUsers.get(socket.id)?.userId,
          fromUsername: callerName,
          offer,
          callType,
        });
      }
    });

    socket.on('dm-call-answer', ({ toSocketId, toUserId, answer }) => {
      let targetSock = toSocketId ? io.sockets.sockets.get(toSocketId) : null;
      if (!targetSock && toUserId) targetSock = io.to(userRoom(toUserId));
      if (targetSock) {
        targetSock.emit('dm-call-answered', { answer, fromSocketId: socket.id });
      }
    });

    socket.on('dm-call-ice', ({ toSocketId, toUserId, candidate }) => {
      let targetSock = toSocketId ? io.sockets.sockets.get(toSocketId) : null;
      if (!targetSock && toUserId) targetSock = io.to(userRoom(toUserId));
      if (targetSock) {
        targetSock.emit('dm-call-ice', { candidate, fromSocketId: socket.id });
      }
    });

    socket.on('dm-call-reject', ({ toSocketId, toUserId }) => {
      let targetSock = toSocketId ? io.sockets.sockets.get(toSocketId) : null;
      if (!targetSock && toUserId) targetSock = io.to(userRoom(toUserId));
      if (targetSock) targetSock.emit('dm-call-rejected');
    });

    socket.on('dm-call-end', ({ toSocketId, toUserId }) => {
      let targetSock = toSocketId ? io.sockets.sockets.get(toSocketId) : null;
      if (!targetSock && toUserId) targetSock = io.to(userRoom(toUserId));
      if (targetSock) targetSock.emit('dm-call-ended');
    });


    // Tells a kicked, banned or timed-out member to refresh their realm list. The change itself was saved by the API;
    // this only prompts a refetch, so a fake event can do no harm.
    socket.on('realm-moderated', ({ targetUserId, serverId, action } = {}) => {
      if (targetUserId && typeof serverId === 'string') io.to(userRoom(targetUserId)).emit('realm-moderated', { serverId, action: String(action || '') });
    });

    // ── FRIEND REQUEST REAL-TIME EVENTS ─────────────
    socket.on('send-friend-request', ({ targetUserId, friendship }) => {
      if (targetUserId) io.to(userRoom(targetUserId)).emit('friend-request-received', { friendship });
    });

    socket.on('friend-request-action', ({ targetUserId, action }) => {
      if (targetUserId) io.to(userRoom(targetUserId)).emit('friend-request-updated', { action });
    });

    // ── SCREENSHARE ───────────────────────────────────

    socket.on('screenshare-start', ({ channelId }) => {
      socket.to(`voice:${channelId}`).emit('peer-screenshare-start', { socketId: socket.id });
    });

    socket.on('screenshare-stop', ({ channelId }) => {
      socket.to(`voice:${channelId}`).emit('peer-screenshare-stop', { socketId: socket.id });
    });

    // ── TYPING INDICATORS ─────────────────────────────
    socket.on('typing-start', ({ channelId, username }) => {
      socket.to(channelId).emit('user-typing', { username });
    });

    socket.on('typing-stop', ({ channelId }) => {
      socket.to(channelId).emit('user-stop-typing', {});
    });

    // ── DISCONNECT ────────────────────────────────────
    socket.on('disconnect', () => {
      const userData = connectedUsers.get(socket.id);
      connectedUsers.delete(socket.id);
      const uid = (userData && userData.userId) || me();
      if (uid) {
        if (userSocketMap.get(uid) === socket.id) {
          userSocketMap.delete(uid);
          for (const u of connectedUsers.values()) if (u.userId === uid) userSocketMap.set(uid, u.socketId);
        }
        // A short network blip should not hang up: give the person 15 seconds to come back.
        setTimeout(() => {
          const call = callOf(uid);
          if (call && !isOnline(uid)) finishCall(call, call.state === 'ringing' ? 'call:cancelled' : 'call:ended', { by: uid, reason: 'disconnected' });
        }, 15000);
        // Voice: keep the person listed for a short while; a reconnecting app re-announces itself and cancels this.
        for (const [cId, map] of voiceChannelUsers) {
          const entry = map.get(uid);
          if (!entry || !entry.sockets.has(socket.id)) continue;
          entry.sockets.delete(socket.id);
          io.to(`voice:${cId}`).emit('voice-peer-left', { socketId: socket.id });
          if (entry.sockets.size === 0 && !entry.leaveTimer) {
            entry.leaveTimer = setTimeout(() => { entry.leaveTimer = null; if (entry.sockets.size === 0) dropVoiceUser(cId, uid); }, VOICE_GRACE_MS);
          } else if (entry.sockets.size) {
            entry.socketId = [...entry.sockets].pop();
          }
        }
      }
      broadcastOnlineUsers();
    });
  });

  server.listen(port, () => {
    console.log(`🚀 Bimzi running on http://${hostname}:${port}`);
  });
});
