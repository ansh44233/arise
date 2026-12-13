import { getClass } from '@/lib/classes';
import { levelFromXp } from '@/lib/progression';
import ClassEmblem from './ClassEmblem';

/** Small "class + level" pill shown next to a username. Renders nothing for users without a class. */
export default function ClassTag({ className, xp, compact = false }: { className?: string | null; xp?: number | null; compact?: boolean }) {
  const cls = getClass(className);
  if (!cls) return null;
  const level = levelFromXp(xp ?? 0);
  return (
    <span
      title={`${cls.name}, level ${level}: ${cls.power.name}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        marginLeft: 6,
        padding: compact ? '0 5px' : '1px 7px',
        borderRadius: 999,
        fontSize: compact ? 10 : 11,
        fontWeight: 700,
        lineHeight: compact ? '16px' : '18px',
        letterSpacing: 0.3,
        color: cls.color,
        background: 'rgba(255,255,255,0.04)',
        border: `1px solid ${cls.color}55`,
        boxShadow: `0 0 8px ${cls.glow}`,
        verticalAlign: 'middle',
        whiteSpace: 'nowrap',
      }}
    >
      <ClassEmblem id={cls.id} size={compact ? 10 : 12} />
      {!compact && cls.name}
      <span style={{ opacity: 0.8 }}>Lv {level}</span>
    </span>
  );
}

/** Username colour for a class, or undefined to keep the default. */
export function classNameColor(className?: string | null): string | undefined {
  return getClass(className)?.color;
}
