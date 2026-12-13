# Voice and Go Live

Voice channels use LiveKit (an SFU) when these are set in `.env`, and fall back to the built-in peer-to-peer mesh when they are not:

```
LIVEKIT_URL=wss://lk.example.com      # what browsers connect to (must be wss:// on an https site)
LIVEKIT_API_KEY=...                   # same key/secret as in livekit.yaml
LIVEKIT_API_SECRET=...                # at least 32 characters
```

- `GET /api/voice/config` tells the client which provider is active.
- `GET /api/voice/token?channelId=` gives a 6 hour LiveKit token, only to members of the channel's server. Room name is `ch_<channelId>`; identity is the user id; metadata carries avatar and class.
- Socket `voice-join` with `sfu: true` keeps the sidebar presence list without mesh signalling.

Features: high quality Opus with DTX and RED, browser echo cancel / noise suppression / voice isolation, speaking glow in class colour, mute, deafen, per-person volume (right click, 0-200%), camera with simulcast, Go Live screen share at 720p30, 1080p30 or 1080p60 with system audio, stream cards, spotlight and full screen, connection quality bars, auto reconnect.

Microphone, camera and screen share only work on `https://` (or `localhost`).
