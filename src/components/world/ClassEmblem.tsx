import { Flame, Hammer, Leaf, Moon, Sprout, Waves } from 'lucide-react';
import type { ClassId } from '@/lib/classes';

const ICONS = { elf: Leaf, spriggan: Sprout, dragonkin: Flame, shade: Moon, dwarf: Hammer, siren: Waves } as const;

export default function ClassEmblem({ id, size = 16, color }: { id: ClassId; size?: number; color?: string }) {
  const Icon = ICONS[id];
  return <Icon size={size} color={color} aria-hidden="true" />;
}
