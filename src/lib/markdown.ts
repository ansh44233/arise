/**
 * Discord-style message formatting, parsed into a small tree (no HTML strings, so no XSS).
 * Supports ```code blocks```, `inline code`, **bold**, *italic* / _italic_, __underline__,
 * ~~strike~~, ||spoiler||, http(s) links and @mentions.
 */
export type Node =
  | { t: 'text'; v: string }
  | { t: 'codeblock'; v: string; lang?: string }
  | { t: 'code'; v: string }
  | { t: 'link'; href: string }
  | { t: 'mention'; name: string }
  | { t: 'bold' | 'italic' | 'underline' | 'strike' | 'spoiler'; c: Node[] };

const INLINE: { re: RegExp; t: 'bold' | 'underline' | 'strike' | 'spoiler' | 'italic' }[] = [
  { re: /\*\*([\s\S]+?)\*\*/, t: 'bold' },
  { re: /__([\s\S]+?)__/, t: 'underline' },
  { re: /~~([\s\S]+?)~~/, t: 'strike' },
  { re: /\|\|([\s\S]+?)\|\|/, t: 'spoiler' },
  { re: /\*([^*\s][^*]*?)\*/, t: 'italic' },
  { re: /(?<![\w])_([^_\s][^_]*?)_(?![\w])/, t: 'italic' },
];
const LINK = /https?:\/\/[^\s<>()]+[^\s<>().,!?;:'"]/;
const MENTION = /(?<![\w@])@([A-Za-z0-9_.-]{2,32})/;

export function parseMessage(src: string): Node[] {
  const out: Node[] = [];
  const parts = src.split(/```/);
  parts.forEach((part, i) => {
    if (i % 2 === 1 && i < parts.length - 1) {
      const m = part.match(/^([a-zA-Z0-9+#-]{1,20})\n/);
      out.push({ t: 'codeblock', v: m ? part.slice(m[0].length) : part.replace(/^\n/, ''), lang: m?.[1] });
    } else {
      // An unclosed ``` is shown as text.
      out.push(...parseInlineCode(i % 2 === 1 ? '```' + part : part));
    }
  });
  return merge(out);
}

function parseInlineCode(src: string): Node[] {
  const out: Node[] = [];
  const re = /`([^`\n]+)`/g;
  let last = 0;
  for (const m of src.matchAll(re)) {
    out.push(...parseInline(src.slice(last, m.index)));
    out.push({ t: 'code', v: m[1] });
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(...parseInline(src.slice(last)));
  return out;
}

function parseInline(src: string, depth = 0): Node[] {
  if (!src) return [];
  if (depth > 6) return [{ t: 'text', v: src }];
  // Find the earliest match among all inline rules, links and mentions.
  let best: { index: number; len: number; node: Node } | null = null;
  for (const rule of INLINE) {
    const m = rule.re.exec(src);
    if (m && (best === null || m.index < best.index)) {
      best = { index: m.index, len: m[0].length, node: { t: rule.t, c: parseInline(m[1], depth + 1) } };
    }
  }
  const l = LINK.exec(src);
  if (l && (best === null || l.index <= best.index)) best = { index: l.index, len: l[0].length, node: { t: 'link', href: l[0] } };
  const at = MENTION.exec(src);
  if (at && (best === null || at.index < best.index)) best = { index: at.index, len: at[0].length, node: { t: 'mention', name: at[1] } };
  if (!best) return [{ t: 'text', v: src }];
  return [
    ...(best.index > 0 ? [{ t: 'text', v: src.slice(0, best.index) } as Node] : []),
    best.node,
    ...parseInline(src.slice(best.index + best.len), depth),
  ];
}

function merge(nodes: Node[]): Node[] {
  const out: Node[] = [];
  for (const n of nodes) {
    const prev = out[out.length - 1];
    if (n.t === 'text' && prev?.t === 'text') prev.v += n.v;
    else if (!(n.t === 'text' && n.v === '')) out.push(n);
  }
  return out;
}

/** True if the message mentions `username` (case-insensitive) or @everyone / @here. */
export function mentionsUser(content: string, username: string): boolean {
  const lower = content.toLowerCase();
  const u = username.toLowerCase();
  return new RegExp(`(?<![\\w@])@(${u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|everyone|here)(?![\\w.-])`).test(lower);
}
