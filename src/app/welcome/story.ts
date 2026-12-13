/** The intro script. Narration text is spoken; `lines` are shown on screen. */
export interface StoryScene {
  id: string;
  lines: string[];
  narration: string;
  /** Minimum time on screen, even if narration finishes sooner. */
  minMs: number;
}

export const STORY: readonly StoryScene[] = [
  {
    id: 'signal',
    lines: ['Long ago, every voice in Veyra was bound to one light.', 'They called it the Signal. Through it, no one was ever alone.'],
    narration: 'Long ago, every voice in Veyra was bound to one light. They called it... the Signal. Through it, no one was ever alone.',
    minMs: 7500,
  },
  {
    id: 'silence',
    lines: ['Then something rose from beneath the world and swallowed it.', 'The Signal broke into six burning shards. We call that night the Silence.'],
    narration: 'Then something rose from beneath the world... and swallowed it. The Signal broke into six burning shards. We call that night... the Silence.',
    minMs: 8000,
  },
  {
    id: 'shards',
    lines: ['Each shard fell to a different people and changed them.', 'Forest and fire, stone and sea, shadow and song. The six classes were born.'],
    narration: 'Each shard fell to a different people, and changed them. Forest and fire. Stone and sea. Shadow and song. The six classes were born.',
    minMs: 8500,
  },
  {
    id: 'apart',
    lines: ['For a thousand years, the peoples kept to their own fires.', 'Every realm alone. Every voice unheard. And the Silence grew.'],
    narration: 'For a thousand years, the peoples kept to their own fires. Every realm alone. Every voice unheard... and the Silence grew.',
    minMs: 8000,
  },
  {
    id: 'glow',
    lines: ['But a shard remembers. When two voices meet, it burns brighter.', 'Every word spoken across the dark mends a piece of the Signal.'],
    narration: 'But a shard remembers. When two voices meet, it burns brighter. Every word spoken across the dark... mends a piece of the Signal.',
    minMs: 8000,
  },
  {
    id: 'calling',
    lines: ['You heard it too. That is why you are here.', 'Choose who you are. Raise your voice. Help Veyra speak again.'],
    narration: 'You heard it too. That is why you are here. Choose who you are. Raise your voice... and help Veyra speak again.',
    minMs: 7500,
  },
];
