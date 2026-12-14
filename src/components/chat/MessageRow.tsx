'use client';

import { memo, useState, type MutableRefObject } from 'react';
import { CornerUpLeft, MessageSquareText, Pencil, Pin, SmilePlus, Trash2 } from 'lucide-react';
import ClassTag, { classNameColor } from '@/components/world/ClassTag';
import MessageContent from '@/components/chat/MessageContent';
import Attachment from '@/components/chat/Attachment';
import { mentionsUser } from '@/lib/markdown';
import { inviteCodesIn } from '@/lib/invite';
import { InviteEmbed } from '@/components/invite/InviteCard';
import styles from '@/app/app/app.module.css';
import chatStyles from './chat.module.css';

export interface RowUser {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  className?: string | null;
  xp?: number | null;
}

export interface RowMessage {
  id: string;
  content: string;
  fileUrl?: string | null;
  createdAt: string;
  editedAt?: string | null;
  pinned?: boolean;
  replyTo?: { id: string; content: string; fileUrl?: string | null; user: { id: string; username: string; displayName?: string | null } } | null;
  threadParentId?: string | null;
  threadCount?: number;
  user?: RowUser;
  sender?: RowUser;
  /** Shown at once while it is still on its way to the server. */
  pending?: boolean;
  /** The server refused it or the network dropped; the person can resend or discard it. */
  failed?: string | null;
}

/** Everything a row can do. Held in a ref by the page so rows never re-render just because a handler was re-created. */
export interface RowActions {
  addReaction: (msgId: string, emoji: string) => void;
  openReactionPicker: (msgId: string) => void;
  reply: (msg: RowMessage) => void;
  openThread: (msgId: string) => void;
  startEdit: (msg: RowMessage) => void;
  saveEdit: (msgId: string) => void;
  cancelEdit: () => void;
  editDraft: MutableRefObject<string>;
  togglePin: (msgId: string) => void;
  deleteMessage: (msgId: string) => void;
  openProfile: (user: RowUser) => void;
  jumpTo: (msgId: string) => void;
  retrySend: (msgId: string) => void;
  discardFailed: (msgId: string) => void;
  /** Joined a realm from an invite card in chat: open it. */
  realmJoined: (serverId: string) => void;
}

interface Props {
  msg: RowMessage;
  prev?: RowMessage;
  isOwn: boolean;
  /** Reactions of this message only: emoji -> user ids. */
  reactions?: Record<string, string[]>;
  /** Text in the edit box while this message is being edited, otherwise null. */
  editText: string | null;
  meId: string;
  meName: string;
  /** Channel messages can be replied to, pinned and threaded; DMs cannot. */
  channel: boolean;
  actions: MutableRefObject<RowActions>;
}

const QUICK = ['❤️', '😂', '🔥', '😢'];
const QUICK_PICKER = ['😀','😂','🤣','😍','🥰','😎','🤔','😭','😤','🥳','🎉','🔥','💯','❤️','👍','👎','🙏','💪','😊','😴','🤯','👋','🤝','🎮','🎵','🍕','🚀','💀','👀','😏','🥺','😈','💜','💙','💚','💛'];
const time = (d: string) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const day = (d: string) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' });

function MessageRow({ msg, prev, isOwn, reactions, editText, meId, meName, channel, actions }: Props) {
  const [hovered, setHovered] = useState(false);
  const [showInlineEmoji, setShowInlineEmoji] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const a = () => actions.current;
  const editing = editText !== null;
  const local = Boolean(msg.pending || msg.failed);

  const author = (msg.user || msg.sender) as RowUser;
  const prevAuthor = prev ? (prev.user || prev.sender) : null;
  const grouped = Boolean(prev && prevAuthor?.id === author.id && !msg.replyTo
    && Math.abs(new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime()) < 5 * 60 * 1000);
  const legacyReply = msg.content.startsWith('> @');
  const list = reactions || {};
  const closeMenu = () => setMenu(null);
  const color = classNameColor(author.className);

  return (
    <div
      className={`${styles.messageGroup} ${grouped ? styles.messageGrouped : ''} ${!isOwn && mentionsUser(msg.content, meName) ? styles.messageMentioned : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setShowInlineEmoji(false); }}
      onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
      style={{ position: 'relative', opacity: msg.pending ? 0.6 : 1 }}
      aria-busy={msg.pending || undefined}
      id={`msg-${msg.id}`}
    >
      {hovered && !menu && !local && (
        <div className={styles.msgHoverBar}>
          {QUICK.map(e => <button key={e} className={styles.msgHoverEmoji} onClick={() => a().addReaction(msg.id, e)} title={e}>{e}</button>)}
          <div className={styles.msgHoverDivider} />
          <button className={styles.msgHoverBtn} title="Add Reaction" onClick={() => setShowInlineEmoji(v => !v)}><SmilePlus size={16} /></button>
          {channel && <button className={styles.msgHoverBtn} title="Reply" onClick={() => a().reply(msg)}><CornerUpLeft size={16} /></button>}
          {channel && !msg.threadParentId && (
            <button className={styles.msgHoverBtn} title={msg.threadCount ? 'Open thread' : 'Create thread'} onClick={() => a().openThread(msg.id)}><MessageSquareText size={16} /></button>
          )}
          {isOwn && channel && <button className={styles.msgHoverBtn} title="Edit" onClick={() => a().startEdit(msg)}><Pencil size={15} /></button>}
          <button className={styles.msgHoverBtn} title="More" onClick={e => { e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY - 200 }); }}>
            <span style={{ fontSize: '1rem', letterSpacing: '0.1em', lineHeight: 1 }}>···</span>
          </button>
        </div>
      )}

      {showInlineEmoji && (
        <div className={styles.quickEmojiPicker}>
          {QUICK_PICKER.map(e => (
            <button key={e} className={styles.quickEmojiBtn} onClick={() => { a().addReaction(msg.id, e); setShowInlineEmoji(false); }}>{e}</button>
          ))}
        </div>
      )}

      {menu && !local && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 999 }} onClick={closeMenu} />
          <div
            className={styles.contextMenu}
            style={{ position: 'fixed', left: Math.min(menu.x, window.innerWidth - 240), top: Math.max(8, Math.min(menu.y, window.innerHeight - 420)), zIndex: 1000 }}
            onClick={e => e.stopPropagation()}
          >
            <div className={styles.ctxReactionRow}>
              {QUICK.map(e => <button key={e} className={styles.ctxReactionBtn} onClick={() => { a().addReaction(msg.id, e); closeMenu(); }}>{e}</button>)}
              <button className={styles.ctxMoreReactionBtn} onClick={() => { a().openReactionPicker(msg.id); closeMenu(); }}><SmilePlus size={14} /></button>
            </div>
            <div className={styles.ctxDivider} />
            {channel && <button className={styles.ctxItem} onClick={() => { a().reply(msg); closeMenu(); }}><CornerUpLeft size={15} /> Reply</button>}
            {channel && !msg.threadParentId && (
              <button className={styles.ctxItem} onClick={() => { a().openThread(msg.id); closeMenu(); }}>
                <MessageSquareText size={15} /> {msg.threadCount ? 'Open Thread' : 'Create Thread'}
              </button>
            )}
            {isOwn && channel && <button className={styles.ctxItem} onClick={() => { a().startEdit(msg); closeMenu(); }}><Pencil size={15} /> Edit Message</button>}
            {channel && (
              <button className={styles.ctxItem} onClick={() => { a().togglePin(msg.id); closeMenu(); }}>
                <Pin size={15} /> {msg.pinned ? 'Unpin Message' : 'Pin Message'}
              </button>
            )}
            <button className={styles.ctxItem} onClick={() => { void navigator.clipboard?.writeText(msg.content); closeMenu(); }}><span>📋</span> Copy Text</button>
            {isOwn && channel && <button className={styles.ctxItem} onClick={() => { a().deleteMessage(msg.id); closeMenu(); }}><Trash2 size={15} /> Delete Message</button>}
            <div className={styles.ctxDivider} />
            <button className={styles.ctxItem} onClick={() => { void navigator.clipboard?.writeText(msg.id); closeMenu(); }}><span>🔗</span> Copy Message ID</button>
          </div>
        </>
      )}

      <div className={styles.messageAvatarCol}>
        {grouped ? (
          <span className={styles.messageCompactTime}>{hovered ? time(msg.createdAt) : ''}</span>
        ) : (
          <div
            className={styles.messageAvatar}
            style={author.avatarUrl ? { backgroundImage: `url(${author.avatarUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}}
            onClick={() => a().openProfile(author)}
          >
            {!author.avatarUrl && author.username.charAt(0).toUpperCase()}
          </div>
        )}
      </div>

      <div className={styles.messageBody}>
        {!grouped && (
          <div className={styles.messageHeader}>
            <span className={`${styles.messageAuthor} ${isOwn ? styles.messageAuthorSelf : ''}`} style={color ? { color } : undefined} onClick={() => a().openProfile(author)}>
              {author.displayName || author.username}
            </span>
            <ClassTag className={author.className} xp={author.xp} />
            <span className={styles.messageTimestamp}>{day(msg.createdAt)} at {time(msg.createdAt)}</span>
          </div>
        )}
        {msg.replyTo && (
          <button type="button" className={chatStyles.quote} onClick={() => a().jumpTo(msg.replyTo!.id)} title="Jump to the original message">
            <CornerUpLeft size={12} aria-hidden />
            <strong>@{msg.replyTo.user.displayName || msg.replyTo.user.username}</strong>
            <span>{msg.replyTo.content && msg.replyTo.content !== '📎' ? msg.replyTo.content.split('\n')[0].slice(0, 120) : 'Attachment'}</span>
          </button>
        )}
        {legacyReply && (
          <div className={styles.replyPreview}>
            <CornerUpLeft size={10} style={{ flexShrink: 0 }} />
            <span className={styles.replyPreviewContent}>{msg.content.split('\n')[0].replace('> @', '').slice(0, 100)}</span>
          </div>
        )}
        {msg.fileUrl && msg.fileUrl.startsWith('data:') ? (
          <Attachment url={msg.fileUrl} />
        ) : !msg.fileUrl && msg.content.includes('data:image') ? (
          <Attachment url={msg.content.substring(msg.content.indexOf('data:image'))} />
        ) : null}

        {editing ? (
          <div className={styles.editBox}>
            <textarea
              className={styles.editInput}
              defaultValue={editText ?? ''}
              autoFocus
              rows={Math.min(8, Math.max(1, (editText ?? '').split('\n').length))}
              onChange={e => { a().editDraft.current = e.target.value; }}
              onKeyDown={e => {
                if (e.key === 'Escape') a().cancelEdit();
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); a().saveEdit(msg.id); }
              }}
            />
            <div className={styles.editHint}>escape to <button onClick={() => a().cancelEdit()}>cancel</button> • enter to <button onClick={() => a().saveEdit(msg.id)}>save</button></div>
          </div>
        ) : !msg.content.startsWith('data:image') && !(msg.fileUrl && msg.content === '📎') && (
          <p className={styles.messageText}>
            <MessageContent
              me={meName}
              text={legacyReply ? msg.content.split('\n').slice(1).join('\n') : (msg.content.includes('data:image') ? msg.content.substring(0, msg.content.indexOf('data:image')) : msg.content)}
            />
            {msg.editedAt && <span className={styles.editedTag} title={new Date(msg.editedAt).toLocaleString()}> (edited)</span>}
            {msg.pinned && <Pin size={11} className={styles.pinnedTag} aria-label="Pinned" />}
          </p>
        )}
        {msg.fileUrl && !msg.fileUrl.startsWith('data:') && <Attachment url={msg.fileUrl} />}
        {!editing && inviteCodesIn(msg.content).map(code => <InviteEmbed key={code} code={code} onJoined={id => a().realmJoined(id)} />)}
        {msg.failed && (
          <div className={chatStyles.sendFailed} role="alert">
            <span>{msg.failed}</span>
            <button type="button" onClick={() => a().retrySend(msg.id)}>Resend</button>
            <button type="button" onClick={() => a().discardFailed(msg.id)}>Discard</button>
          </div>
        )}
        {(msg.threadCount || 0) > 0 && (
          <button type="button" className={chatStyles.threadLink} onClick={() => a().openThread(msg.id)}>
            <MessageSquareText size={13} aria-hidden /> {msg.threadCount === 1 ? '1 reply' : `${msg.threadCount} replies`}
          </button>
        )}
        {Object.keys(list).length > 0 && (
          <div className={styles.reactionsRow}>
            {Object.entries(list).map(([emoji, users]) => (
              <button key={emoji} className={`${styles.reactionBadge} ${users.includes(meId) ? styles.reactionBadgeActive : ''}`} onClick={() => a().addReaction(msg.id, emoji)}>
                {emoji} <span>{users.length}</span>
              </button>
            ))}
            <button className={styles.reactionBadge} onClick={() => a().openReactionPicker(msg.id)} title="Add reaction"><SmilePlus size={12} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

/** One chat message. Memoised: typing, voice activity and other page updates do not rebuild the message list. */
export default memo(MessageRow);
