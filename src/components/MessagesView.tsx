import { ArrowLeft, Ban, Loader2, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  getConversationId,
  markConversationRead,
  MAX_MESSAGE_LENGTH,
  sendDirectMessage,
  subscribeMessages,
  type MessageRecipientInput,
} from '../services/messageService';
import { isUserBlockedByAuthor } from '../services/moderationService';
import type {
  ConversationItem,
  DirectMessageItem,
  UserProfile,
} from '../types';
import {
  getReadableErrorMessageFR,
  OFFLINE_ERROR_FR,
} from '../utils/errorMessages';
import { MedBintLogo } from './MedBintLogo';

interface MessagesViewProps {
  currentUserId: string;
  profile: UserProfile | null;
  conversations: ConversationItem[];
  conversationsLoading: boolean;
  blockedUserIds: Set<string>;
  activeRecipient: MessageRecipientInput | null;
  onSelectRecipient: (recipient: MessageRecipientInput | null) => void;
  onOpenPublicProfile: (recipient: MessageRecipientInput) => void;
  onOpenFeed: () => void;
  onNotify: (msg: string) => void;
}

function formatMessageTimeFR(date: Date | null): string {
  if (!date) return 'À l’instant';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'À l’instant';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return date.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Hier';
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

function getOtherParticipant(
  conv: ConversationItem,
  currentUserId: string
): MessageRecipientInput | null {
  const otherId = conv.participants.find((p) => p !== currentUserId);
  if (!otherId) return null;
  const info = conv.participantInfo[otherId];
  return {
    userId: otherId,
    username: info?.username || 'membre',
    displayName: info?.displayName || info?.username || 'Membre',
    photoURL: info?.photoURL || '',
  };
}

export function MessagesView({
  currentUserId,
  profile,
  conversations,
  conversationsLoading,
  blockedUserIds,
  activeRecipient,
  onSelectRecipient,
  onOpenPublicProfile,
  onOpenFeed,
  onNotify,
}: MessagesViewProps) {
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [blockedByOther, setBlockedByOther] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeConvId = activeRecipient
    ? getConversationId(currentUserId, activeRecipient.userId)
    : null;
  const activeConversation = activeConvId
    ? conversations.find((c) => c.id === activeConvId) ?? null
    : null;
  const iBlockedOther = activeRecipient
    ? blockedUserIds.has(activeRecipient.userId)
    : false;
  const messagingBlocked = iBlockedOther || blockedByOther;

  // Check if the other user has blocked the current user
  useEffect(() => {
    if (!activeRecipient) {
      setBlockedByOther(false);
      return;
    }
    let active = true;
    isUserBlockedByAuthor(activeRecipient.userId, currentUserId)
      .then((blocked) => {
        if (active) setBlockedByOther(blocked);
      })
      .catch(() => {
        if (active) setBlockedByOther(false);
      });
    return () => {
      active = false;
    };
  }, [activeRecipient, currentUserId]);

  // Subscribe to real-time messages when a conversation is open
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      setMessagesLoading(false);
      return;
    }
    if (!activeConversation) {
      setMessages([]);
      setMessagesLoading(false);
      return;
    }
    setMessagesLoading(true);
    const unsub = subscribeMessages(activeConvId, (list) => {
      setMessages(list);
      setMessagesLoading(false);
    });
    return () => unsub();
  }, [activeConvId, Boolean(activeConversation)]);

  // Mark open conversation as read when unread count > 0
  useEffect(() => {
    if (!activeConversation) return;
    if ((activeConversation.unreadCountByUser[currentUserId] ?? 0) > 0) {
      void markConversationRead(
        activeConversation.id,
        currentUserId,
        activeConversation.unreadCountByUser
      ).catch(() => {});
    }
  }, [activeConversation, currentUserId]);

  // Auto-scroll to newest message
  useEffect(() => {
    if (!activeRecipient) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeRecipient]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecipient || sending || messagingBlocked) return;
    const text = draft.trim();
    if (!text) return;
    if (!profile) {
      onNotify('Profil en cours de chargement, réessaie dans un instant.');
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      onNotify(OFFLINE_ERROR_FR);
      return;
    }

    setSending(true);
    try {
      await sendDirectMessage({
        sender: profile,
        recipient: activeRecipient,
        text,
      });
      setDraft('');
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'BLOCKED_BY_RECIPIENT') {
        setBlockedByOther(true);
        onNotify('Impossible d’envoyer un message : cet utilisateur t’a bloqué.');
      } else if (code === 'BLOCKED_BY_SENDER') {
        onNotify('Débloque cet utilisateur pour lui écrire.');
      } else {
        onNotify(
          getReadableErrorMessageFR(err, 'Impossible d’envoyer le message.')
        );
      }
    } finally {
      setSending(false);
    }
  };

  // Active thread view
  if (activeRecipient) {
    return (
      <div className="absolute inset-0 z-[36] flex flex-col bg-[#050507] text-white pt-safe pb-20">
        {/* Thread header */}
        <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5">
          <button
            type="button"
            onClick={() => {
              onSelectRecipient(null);
              setDraft('');
            }}
            aria-label="Retour aux conversations"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/8 text-white hover:bg-white/14 active:scale-92"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenPublicProfile(activeRecipient)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            {activeRecipient.photoURL ? (
              <img
                src={activeRecipient.photoURL}
                alt={activeRecipient.displayName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/15"
              />
            ) : (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{
                  background: 'linear-gradient(135deg, #FF3D47 0%, #8f1a24 100%)',
                }}
              >
                {activeRecipient.username.slice(0, 2).toUpperCase() || 'MB'}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {activeRecipient.displayName}
              </p>
              <p className="truncate text-[11px] text-white/55">
                @{activeRecipient.username}
              </p>
            </div>
          </button>
        </div>

        {/* Messages list */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5 no-scrollbar">
          {messagesLoading ? (
            <div className="flex items-center justify-center py-14 text-white/55">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <MedBintLogo size="sm" showSignature={false} />
              <p className="mt-3 text-sm font-medium text-white/85">
                Démarre la conversation avec @{activeRecipient.username}
              </p>
              <p className="mt-1 max-w-[240px] text-xs text-white/50">
                Tes messages sont transmis en temps réel.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderId === currentUserId;
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-snug break-words ${
                      isMine
                        ? 'rounded-br-md bg-brand-gradient text-white'
                        : 'rounded-bl-md bg-[#181820] text-white/95 ring-1 ring-white/8'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <p
                      className={`mt-1 text-[10px] tabular-nums ${
                        isMine ? 'text-white/75 text-right' : 'text-white/45'
                      }`}
                    >
                      {formatMessageTimeFR(msg.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer or blocked notice */}
        {messagingBlocked ? (
          <div className="flex items-center justify-center gap-2 border-t border-white/10 bg-[#111116] px-4 py-3.5 text-xs text-white/65">
            <Ban className="h-4 w-4 shrink-0 text-[#FF3D47]" />
            <span>
              {iBlockedOther
                ? 'Tu as bloqué cet utilisateur. Débloque-le pour lui écrire.'
                : 'Impossible d’envoyer des messages à cet utilisateur.'}
            </span>
          </div>
        ) : (
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2.5 border-t border-white/10 bg-[#0b0b0f]/95 px-4 py-3"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder={`Écrire à @${activeRecipient.username}…`}
              className="h-11 flex-1 rounded-full bg-white/8 px-4 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Envoyer le message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow transition-all disabled:opacity-35 disabled:cursor-not-allowed active:scale-92"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        )}
      </div>
    );
  }

  // Conversation list view
  return (
    <div className="absolute inset-0 z-[35] flex flex-col bg-[#050507] pt-safe pb-20">
      <div className="px-4 pt-2 pb-4 border-b border-white/10">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
          Messages
        </h1>
        <p className="mt-0.5 text-xs text-white/55">
          Discussions directes en temps réel
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 no-scrollbar">
        {conversationsLoading ? (
          <div className="flex items-center justify-center py-16 text-white/55">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <MedBintLogo size="md" />
            <p className="mt-5 text-sm font-semibold text-white">
              Aucun message ni notification pour le moment
            </p>
            <p className="mt-1.5 max-w-[270px] text-xs leading-relaxed text-white/55">
              Tu n’as reçu aucune notification ni aucun message. Ouvre le profil
              d’un créateur depuis le fil et appuie sur « Écrire » pour lancer une
              conversation.
            </p>
            <button
              type="button"
              onClick={onOpenFeed}
              className="mt-5 h-10 rounded-xl bg-white px-5 text-xs font-semibold text-[#050507] transition-transform active:scale-95"
            >
              Retour au fil vidéo
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {conversations.map((conv) => {
              const other = getOtherParticipant(conv, currentUserId);
              if (!other) return null;
              const unread = Math.max(
                0,
                conv.unreadCountByUser[currentUserId] ?? 0
              );
              const isBlocked = blockedUserIds.has(other.userId);
              const sentByMe = conv.lastSenderId === currentUserId;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectRecipient(other)}
                  className="flex min-h-[72px] w-full items-center gap-3.5 py-3 text-left transition-colors hover:bg-white/[0.03] active:bg-white/[0.06] rounded-xl px-1"
                >
                  {other.photoURL ? (
                    <img
                      src={other.photoURL}
                      alt={other.displayName}
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-sm font-semibold text-white">
                      {other.username.slice(0, 2).toUpperCase() || 'MB'}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white truncate">
                        {other.displayName}
                      </p>
                      <span className="text-[11px] text-white/45 whitespace-nowrap">
                        {formatMessageTimeFR(conv.lastMessageAt)}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 text-xs truncate ${
                        unread > 0
                          ? 'font-medium text-white'
                          : 'text-white/60'
                      }`}
                    >
                      {isBlocked
                        ? 'Utilisateur bloqué'
                        : conv.lastMessage
                          ? `${sentByMe ? 'Toi : ' : ''}${conv.lastMessage}`
                          : `@${other.username}`}
                    </p>
                  </div>
                  {unread > 0 && (
                    <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-gradient px-1.5 text-[11px] font-semibold text-white tabular-nums">
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
