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
    lines: ['Long ago, the world of Veyra spoke with one voice.', 'We called it the Signal.'],
    narration: 'Long ago, the world of Veyra spoke with one voice. We called it... the Signal.',
    minMs: 6500,
  },
  {
    id: 'silence',
    lines: ['Then came the Silence.', 'The Signal shattered, and every voice was cut off from the rest.'],
    narration: 'Then came the Silence. The Signal shattered... and every voice was cut off from the rest.',
    minMs: 7000,
  },
  {
    id: 'shards',
    lines: ['Each shard fell to a different people.', 'Its power changed them. That is how the classes were born.'],
    narration: 'Each shard fell to a different people. Its power changed them. That is how the classes were born.',
    minMs: 7000,
  },
  {
    id: 'apart',
    lines: ['For an age, the peoples lived apart.', 'Small fires. Quiet realms. No one heard anyone else.'],
    narration: 'For an age, the peoples lived apart. Small fires. Quiet realms. No one heard anyone else.',
    minMs: 7000,
  },
  {
    id: 'glow',
    lines: ['But the shards still remember.', 'When voices meet, they glow again.', 'Every word spoken brings the Signal closer.'],
    narration: 'But the shards still remember. When voices meet, they glow again. Every word spoken brings the Signal closer.',
    minMs: 7500,
  },
  {
    id: 'calling',
    lines: ['The realms are calling.', 'Choose who you are, and help Veyra speak again.'],
    narration: 'The realms are calling. Choose who you are... and help Veyra speak again.',
    minMs: 6000,
  },
];
