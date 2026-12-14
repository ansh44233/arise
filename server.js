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

  // socket.id -> { userId, username, avatarUrl }
  const connectedUsers = new Map();
  // userId -> socket.id
  const userSocketMap = new Map();

  // channelId -> Map<socket.id, { userId, username, avatarUrl, socketId }>
  const voiceChannelUsers = new Map();

  function broadcastOnlineUsers() {
    const onlineList = Array.from(connectedUsers.values());
    io.emit('online-users-update', onlineList);
  }

  function broadcastVoiceUsers(channelId) {
    const usersMap = voiceChannelUsers.get(channelId);
    const users = usersMap ? Array.from(usersMap.values()) : [];
    io.emit('voice-users-update', { channelId, users });
  }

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
    const sid = userSocketMap.get(userId);
    if (sid) io.to(sid).emit(event, payload);
    return Boolean(sid);
  };
  const callOf = (userId) => { for (const c of calls.values()) if (c.from === userId || c.to === userId) return c; return null; };
  const finishCall = (call, event, payload) => {
    if (call.timer) clearTimeout(call.timer);
    calls.delete(call.id);
    emitToUser(call.from, event, { callId: call.id, ...payload });
    emitToUser(call.to, event, { callId: call.id, ...payload });
  };

  io.on('connection', (socket) => {
    console.log('✅ Connected:', socket.id);
    const me = () => socket.data.userId || null;

    socket.on('call:invite', async ({ toUserId, type, from } = {}) => {
      const uid = me();
      if (!uid || !toUserId || toUserId === uid) return;
      if (!(await canCall(uid, toUserId))) { socket.emit('call:failed', { reason: 'You can only call friends.' }); return; }
      if (callOf(uid)) { socket.emit('call:failed', { reason: 'You are already in a call.' }); return; }
      if (callOf(toUserId)) { socket.emit('call:failed', { reason: 'They are in another call.' }); return; }
      if (!userSocketMap.get(toUserId)) { socket.emit('call:failed', { reason: 'They are offline right now.' }); return; }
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

      // Single-session override: disconnect older session if same user connects in new tab/device
      const existingSocketId = userSocketMap.get(userData.userId);
      if (existingSocketId && existingSocketId !== socket.id) {
        const oldSock = io.sockets.sockets.get(existingSocketId);
        if (oldSock) {
          oldSock.emit('session-override', { message: 'You have been logged in from another tab or device.' });
          oldSock.disconnect(true);
        }
      }

      connectedUsers.set(socket.id, { ...userData, socketId: socket.id });
      userSocketMap.set(userData.userId, socket.id);
      broadcastOnlineUsers();
      // Sync current active voice channels for newly connected user
      voiceChannelUsers.forEach((_, cId) => {
        broadcastVoiceUsers(cId);
      });
    });

    // ── TEXT CHANNEL ROOMS ────────────────────────────
    socket.on('join-channel', (channelId) => {
      socket.join(channelId);
    });

    socket.on('leave-channel', (channelId) => {
      socket.leave(channelId);
    });

    socket.on('send-message', ({ channelId, message }) => {
      if (channelId && message) {
        io.to(channelId).emit('new-message', message);
      }
    });

    // Edits, deletes, reactions and pins, relayed to everyone viewing the channel.
    // The change itself was already saved (and permission-checked) by the HTTP API.
    const CHANNEL_EVENTS = new Set(['message-edited', 'message-deleted', 'reactions-updated', 'pin-updated', 'channel-updated']);
    socket.on('channel-event', ({ channelId, type, payload } = {}) => {
      if (typeof channelId !== 'string' || !CHANNEL_EVENTS.has(type) || !socket.rooms.has(channelId)) return;
      socket.to(channelId).emit('channel-event', { channelId, type, payload });
    });

    // ── DIRECT MESSAGES ───────────────────────────────
    socket.on('send-dm', ({ conversationId, message, targetUserId }) => {
      const targetSocketId = userSocketMap.get(targetUserId);
      // Echo to sender too (so their own tab updates)
      socket.emit('new-dm', { conversationId, message });
      if (targetSocketId && targetSocketId !== socket.id) {
        io.to(targetSocketId).emit('new-dm', { conversationId, message });
      }
    });

    socket.on('profile-updated', ({ user }) => {
      socket.broadcast.emit('profile-updated', { user });
    });

    // ── VOICE CHANNEL (multi-user WebRTC mesh) ────────
    socket.on('voice-join', ({ channelId, channelName, serverName, userId, username, avatarUrl, sfu }) => {
      if (!userId) return;
      const key = (serverName && channelName) ? `${serverName.toLowerCase()}:${channelName.toLowerCase()}` : channelId;
      if (!key) return;

      // Remove from any existing voice channel
      voiceChannelUsers.forEach((map, cId) => {
        if (map.has(socket.id)) {
          map.delete(socket.id);
          broadcastVoiceUsers(cId);
          map.forEach((peer) => {
            const peerSocket = io.sockets.sockets.get(peer.socketId);
            if (peerSocket) peerSocket.emit('voice-peer-left', { socketId: socket.id });
          });
        }
      });

      if (!voiceChannelUsers.has(key)) {
        voiceChannelUsers.set(key, new Map());
      }
      const channelMap = voiceChannelUsers.get(key);

      // Add to channel map FIRST
      channelMap.set(socket.id, { socketId: socket.id, userId, username, avatarUrl, channelId: key });
      socket.join(`voice:${key}`);

      // Tell existing peers about new joiner and vice-versa (mesh only; LiveKit (sfu) clients only need presence)
      channelMap.forEach((peer) => {
        if (!sfu && peer.socketId !== socket.id) {
          const peerSock = io.sockets.sockets.get(peer.socketId);
          if (peerSock) {
            peerSock.emit('voice-new-peer', {
              socketId: socket.id,
              userId,
              username,
              avatarUrl,
            });
            socket.emit('voice-existing-peer', {
              socketId: peer.socketId,
              userId: peer.userId,
              username: peer.username,
              avatarUrl: peer.avatarUrl,
            });
          }
        }
      });

      broadcastVoiceUsers(key);
    });

    socket.on('voice-leave', (data) => {
      const channelId = typeof data === 'string' ? data : data?.channelId;
      const channelName = data?.channelName;
      const serverName = data?.serverName;
      const key = (serverName && channelName) ? `${serverName.toLowerCase()}:${channelName.toLowerCase()}` : channelId;
      if (!key) return;
      const map = voiceChannelUsers.get(key);
      if (map) {
        map.delete(socket.id);
        broadcastVoiceUsers(key);
        map.forEach((peer) => {
          const peerSock = io.sockets.sockets.get(peer.socketId);
          if (peerSock) peerSock.emit('voice-peer-left', { socketId: socket.id });
        });
      }
      socket.leave(`voice:${key}`);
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
      const targetSocketId = userSocketMap.get(targetUserId);
      if (targetSocketId) {
        io.to(targetSocketId).emit('dm-incoming-call', {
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
      if (!targetSock && toUserId) {
        const altSocketId = userSocketMap.get(toUserId);
        if (altSocketId) targetSock = io.sockets.sockets.get(altSocketId);
      }
      if (targetSock) {
        targetSock.emit('dm-call-answered', { answer, fromSocketId: socket.id });
      }
    });

    socket.on('dm-call-ice', ({ toSocketId, toUserId, candidate }) => {
      let targetSock = toSocketId ? io.sockets.sockets.get(toSocketId) : null;
      if (!targetSock && toUserId) {
        const altSocketId = userSocketMap.get(toUserId);
        if (altSocketId) targetSock = io.sockets.sockets.get(altSocketId);
      }
      if (targetSock) {
        targetSock.emit('dm-call-ice', { candidate, fromSocketId: socket.id });
      }
    });

    socket.on('dm-call-reject', ({ toSocketId, toUserId }) => {
      let targetSock = toSocketId ? io.sockets.sockets.get(toSocketId) : null;
      if (!targetSock && toUserId) {
        const altSocketId = userSocketMap.get(toUserId);
        if (altSocketId) targetSock = io.sockets.sockets.get(altSocketId);
      }
      if (targetSock) targetSock.emit('dm-call-rejected');
    });

    socket.on('dm-call-end', ({ toSocketId, toUserId }) => {
      let targetSock = toSocketId ? io.sockets.sockets.get(toSocketId) : null;
      if (!targetSock && toUserId) {
        const altSocketId = userSocketMap.get(toUserId);
        if (altSocketId) targetSock = io.sockets.sockets.get(altSocketId);
      }
      if (targetSock) targetSock.emit('dm-call-ended');
    });


    // Tells a kicked, banned or timed-out member to refresh their realm list. The change itself was saved by the API;
    // this only prompts a refetch, so a fake event can do no harm.
    socket.on('realm-moderated', ({ targetUserId, serverId, action } = {}) => {
      const targetSocketId = userSocketMap.get(targetUserId);
      if (targetSocketId && typeof serverId === 'string') io.to(targetSocketId).emit('realm-moderated', { serverId, action: String(action || '') });
    });

    // ── FRIEND REQUEST REAL-TIME EVENTS ─────────────
    socket.on('send-friend-request', ({ targetUserId, friendship }) => {
      const targetSocketId = userSocketMap.get(targetUserId);
      if (targetSocketId) {
        io.to(targetSocketId).emit('friend-request-received', { friendship });
      }
    });

    socket.on('friend-request-action', ({ targetUserId, action }) => {
      const targetSocketId = userSocketMap.get(targetUserId);
      if (targetSocketId) {
        io.to(targetSocketId).emit('friend-request-updated', { action });
      }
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
      console.log('❌ Disconnected:', socket.id);
      const userData = connectedUsers.get(socket.id);

      if (userData) {
        if (userSocketMap.get(userData.userId) === socket.id) userSocketMap.delete(userData.userId);
        // A short network blip should not hang up: give the socket 15 seconds to come back.
        const uid = userData.userId;
        setTimeout(() => {
          const call = callOf(uid);
          if (call && !userSocketMap.get(uid)) finishCall(call, call.state === 'ringing' ? 'call:cancelled' : 'call:ended', { by: uid, reason: 'disconnected' });
        }, 15000);
      }
      connectedUsers.delete(socket.id);

      // Clean voice channels
      voiceChannelUsers.forEach((map, cId) => {
        if (map.has(socket.id)) {
          map.delete(socket.id);
          broadcastVoiceUsers(cId);
          map.forEach((peer) => {
            const peerSock = io.sockets.sockets.get(peer.socketId);
            if (peerSock) peerSock.emit('voice-peer-left', { socketId: socket.id });
          });
        }
      });

      broadcastOnlineUsers();
    });
  });

  server.listen(port, () => {
    console.log(`🚀 Bimzi running on http://${hostname}:${port}`);
  });
});
