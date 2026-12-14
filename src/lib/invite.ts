/** Invite links look like https://bimzi.live/invite/<code>; codes are short letters and digits. */
const CODE = /^[A-Za-z0-9_-]{4,40}$/;

/** The invite code inside a pasted link or bare code, or null. */
export function inviteCodeFrom(text: string): string | null {
  const raw = (text || '').trim();
  const fromUrl = /\/invite\/([A-Za-z0-9_-]{4,40})(?:[/?#]|$)/.exec(raw)?.[1];
  const code = fromUrl || raw;
  return CODE.test(code) ? code : null;
}

/** Invite codes linked in a chat message, first three only, without repeats. */
export function inviteCodesIn(content: string): string[] {
  const out: string[] = [];
  const re = /https?:\/\/[^\s/]+\/invite\/([A-Za-z0-9_-]{4,40})(?=[\s/?#)]|$)/g;
  for (let m = re.exec(content || ''); m && out.length < 3; m = re.exec(content || '')) {
    if (!out.includes(m[1])) out.push(m[1]);
  }
  return out;
}
