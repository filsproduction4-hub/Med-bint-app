import { Flag, Heart, Loader2, Send, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { CommentItem } from '../types';
import { formatCountFR } from '../utils/format';
import { MedBintLogo } from './MedBintLogo';

interface CommentsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  comments: CommentItem[];
  totalCount?: number;
  loading?: boolean;
  isPublishedVideo?: boolean;
  currentUserId?: string | null;
  videoAuthorId?: string | null;
  onAddComment: (text: string) => void | Promise<void>;
  onDeleteComment?: (commentId: string) => void | Promise<void>;
  onReportComment?: (comment: CommentItem) => void;
  onToggleCommentLike: (commentId: string) => void;
}

export function CommentsSheet({
  isOpen,
  onClose,
  comments,
  totalCount,
  loading = false,
  isPublishedVideo = false,
  currentUserId,
  videoAuthorId,
  onAddComment,
  onDeleteComment,
  onReportComment,
  onToggleCommentLike,
}: CommentsSheetProps) {
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const displayCount =
    typeof totalCount === 'number' ? totalCount : comments.length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || submitting) return;
    setSubmitting(true);
    try {
      await onAddComment(cleaned);
      setDraft('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:absolute"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Commentaires"
    >
      <div
        className="animate-sheet-up flex max-h-[72dvh] w-full flex-col rounded-t-3xl bg-[#111116]/96 text-white backdrop-blur-2xl ring-1 ring-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/25" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <h2 className="font-display text-base font-semibold tracking-tight tabular-nums">
            {formatCountFR(displayCount)}{' '}
            {displayCount > 1 ? 'commentaires' : 'commentaire'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les commentaires"
            className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Comments list */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 no-scrollbar">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-white/60">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Chargement des commentaires…</span>
            </div>
          ) : comments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <MedBintLogo size="sm" showWordmark={false} showSignature={false} />
              <p className="mt-3 text-sm font-medium text-white/75">
                Aucun commentaire pour le moment
              </p>
              <p className="mt-1 text-xs text-white/50">
                Sois le premier à donner ton avis.
              </p>
            </div>
          ) : (
            comments.map((c) => {
              const canDelete =
                isPublishedVideo &&
                Boolean(onDeleteComment) &&
                Boolean(currentUserId) &&
                (c.authorId === currentUserId || videoAuthorId === currentUserId);

              return (
                <div key={c.id} className="flex items-start gap-3">
                  {c.avatarUrl ? (
                    <img
                      src={c.avatarUrl}
                      alt={c.author}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                    />
                  ) : (
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: c.avatarColor }}
                    >
                      {c.avatarInitials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-white/55">
                      <span className="font-semibold text-white/90 truncate">
                        {c.author}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">{c.timeAgo}</span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-white/92 break-words">
                      {c.text}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    {onReportComment && c.authorId !== currentUserId && (
                      <button
                        type="button"
                        onClick={() => onReportComment(c)}
                        aria-label="Signaler ce commentaire"
                        className="flex h-8 w-8 items-center justify-center rounded-full text-white/40 hover:bg-[#FF3D47]/15 hover:text-[#ff7880] transition-colors active:scale-90"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {canDelete ? (
                      <button
                        type="button"
                        onClick={() => void onDeleteComment?.(c.id)}
                        aria-label="Supprimer ce commentaire"
                        className="flex h-8 w-8 items-center justify-center rounded-full text-white/45 hover:bg-[#FF3D47]/15 hover:text-[#ff7880] transition-colors active:scale-90"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : !isPublishedVideo ? (
                      <button
                        type="button"
                        onClick={() => onToggleCommentLike(c.id)}
                        aria-label="Aimer ce commentaire"
                        className="flex min-w-[36px] flex-col items-center gap-0.5 pt-1 text-white/55 hover:text-white transition-colors active:scale-90"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            c.likedByMe ? 'fill-[#FF3D47] text-[#FF3D47]' : ''
                          }`}
                        />
                        <span className="text-[11px] tabular-nums">{c.likes}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2.5 border-t border-white/10 bg-[#0b0b0f]/95 px-4 py-3"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={300}
            placeholder="Ajouter un commentaire…"
            className="h-11 flex-1 rounded-full bg-white/8 px-4 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || submitting}
            aria-label="Envoyer le commentaire"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FF3D47] text-white transition-all disabled:opacity-35 disabled:cursor-not-allowed active:scale-92"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
