/** The intro script. Each line is spoken and shown at the same time, word by word. */
export interface StoryScene {
  id: string;
  lines: string[];
  /** Minimum time on screen, even if the voice finishes sooner. */
  minMs: number;
}

export const STORY: readonly StoryScene[] = [
  {
    id: 'signal',
    lines: ['Long ago, every voice in Veyra was bound to one light.', 'They called it the Signal. Through it, no one was ever alone.'],
    minMs: 7500,
  },
  {
    id: 'silence',
    lines: ['Then something rose from beneath the world and swallowed it.', 'The Signal broke into six burning shards. We call that night the Silence.'],
    minMs: 8000,
  },
  {
    id: 'shards',
    lines: ['Each shard fell to a different people and changed them.', 'Forest and fire, stone and sea, shadow and song. The six classes were born.'],
    minMs: 8500,
  },
  {
    id: 'apart',
    lines: ['For a thousand years, the peoples kept to their own fires.', 'Every realm alone. Every voice unheard. And the Silence grew.'],
    minMs: 8000,
  },
  {
    id: 'glow',
    lines: ['But a shard remembers. When two voices meet, it burns brighter.', 'Every word spoken across the dark mends a piece of the Signal.'],
    minMs: 8000,
  },
  {
    id: 'calling',
    lines: ['You heard it too. That is why you are here.', 'Choose who you are. Raise your voice. Help Veyra speak again.'],
    minMs: 7500,
  },
];
