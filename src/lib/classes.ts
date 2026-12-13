/** The six playable classes. Shared by client and server; no imports so it stays tree-shakable. */
export type ClassId = 'elf' | 'spriggan' | 'dragonkin' | 'shade' | 'dwarf' | 'siren';

export interface WorldClass {
  id: ClassId;
  name: string;
  shard: string;
  tagline: string;
  description: string;
  suits: string;
  power: { name: string; description: string };
  color: string;
  glow: string;
  gradient: string;
  /** Spoken when the class is picked on the choose screen. */
  voiceLine: string;
}

export const CLASSES: readonly WorldClass[] = [
  {
    id: 'elf',
    name: 'Elf',
    shard: 'Shard of Clarity',
    tagline: 'They hear what others miss.',
    description: 'The Elves took the Shard of Clarity into the old forests. Their voices carry clean and far, even through storms.',
    suits: 'People who talk a lot in voice',
    power: { name: 'Clear Voice', description: 'Stronger noise cancel and higher voice quality in calls.' },
    color: '#7ee0a1',
    glow: 'rgba(126, 224, 161, 0.55)',
    gradient: 'linear-gradient(160deg, #0f2a1d 0%, #1d5a3c 55%, #7ee0a1 140%)',
    voiceLine: 'The Elves hear what others miss. Your voice will carry clean and far.',
  },
  {
    id: 'spriggan',
    name: 'Spriggan',
    shard: 'Shard of Growth',
    tagline: 'Where they walk, realms grow.',
    description: 'The Spriggans planted their shard deep in the earth. Every realm they tend grows roots and branches.',
    suits: 'People who build and run servers',
    power: { name: 'Rootgrowth', description: 'Extra channel, emoji and role slots in realms you own.' },
    color: '#c9a36b',
    glow: 'rgba(201, 163, 107, 0.55)',
    gradient: 'linear-gradient(160deg, #22170c 0%, #5a3f1f 55%, #c9a36b 140%)',
    voiceLine: 'Where Spriggans walk, realms grow. Build something that lasts.',
  },
  {
    id: 'dragonkin',
    name: 'Dragonkin',
    shard: 'Shard of Flame',
    tagline: 'Born to be seen.',
    description: 'The Dragonkin swallowed their shard whole. Fire still lives in them, and every eye turns when they light up.',
    suits: 'People who stream and screen share',
    power: { name: 'Blaze Stream', description: 'Higher screen-share quality and a flame frame around your stream.' },
    color: '#ff8a3d',
    glow: 'rgba(255, 138, 61, 0.55)',
    gradient: 'linear-gradient(160deg, #2a0f06 0%, #7a2a0e 55%, #ff8a3d 140%)',
    voiceLine: 'The Dragonkin were born to be seen. Let the realms watch you burn bright.',
  },
  {
    id: 'shade',
    name: 'Shade',
    shard: 'Shard of Shadow',
    tagline: 'Present, but never seen.',
    description: 'The Shades hid their shard in the dark between stars. They move unseen and keep every secret.',
    suits: 'People who care about privacy',
    power: { name: 'Veil', description: 'Disappearing DMs, hidden typing, and a lurk status that looks offline.' },
    color: '#a78bfa',
    glow: 'rgba(167, 139, 250, 0.55)',
    gradient: 'linear-gradient(160deg, #110b22 0%, #2e1f5c 55%, #a78bfa 140%)',
    voiceLine: 'Shades are present, but never seen. Your secrets stay yours.',
  },
  {
    id: 'dwarf',
    name: 'Dwarf',
    shard: 'Shard of Craft',
    tagline: 'If it does not exist, forge it.',
    description: 'The Dwarves carried their shard into the mountain forges. Whatever the realms need, they make.',
    suits: 'People who make emojis, stickers and bots',
    power: { name: 'Forge', description: 'Bigger uploads and a personal sticker and emoji forge for every realm.' },
    color: '#f5c542',
    glow: 'rgba(245, 197, 66, 0.55)',
    gradient: 'linear-gradient(160deg, #221a06 0%, #5e4710 55%, #f5c542 140%)',
    voiceLine: 'If it does not exist, a Dwarf will forge it. Make your mark.',
  },
  {
    id: 'siren',
    name: 'Siren',
    shard: 'Shard of Song',
    tagline: 'One call, and everyone comes.',
    description: 'The Sirens sank their shard beneath the sea. When they sing, every realm hears and gathers.',
    suits: 'People who host events and stages',
    power: { name: 'Call of the Deep', description: 'Create events, more speakers on stages, and a daily call that pings your realm.' },
    color: '#4fc3f7',
    glow: 'rgba(79, 195, 247, 0.55)',
    gradient: 'linear-gradient(160deg, #061a24 0%, #0f4a66 55%, #4fc3f7 140%)',
    voiceLine: 'When a Siren sings, everyone comes. Gather your people.',
  },
];

const BY_ID = new Map<string, WorldClass>(CLASSES.map(c => [c.id, c]));

export function getClass(id: string | null | undefined): WorldClass | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function isClassId(id: unknown): id is ClassId {
  return typeof id === 'string' && BY_ID.has(id);
}
