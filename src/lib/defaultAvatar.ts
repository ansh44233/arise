// Palette of accent colors for auto-avatars (Discord-style)
const AVATAR_COLORS = [
  '5865F2', // Discord Blurple
  '57F287', // Green
  'FEE75C', // Yellow
  'EB459E', // Fuchsia
  'ED4245', // Red
  '3BA55C', // Dark Green
  'F47FFF', // Pink
  '00B0F4', // Sky Blue
  'FF7043', // Deep Orange
  '9C27B0', // Purple
];

export function getDefaultAvatar(username: string): string {
  // Hash username to pick a consistent color
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  const color = AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  // DiceBear 9.x Bottts-Neutral: cute robot avatar, unique per username
  return `https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${encodeURIComponent(username)}&backgroundColor=${color}`;
}

