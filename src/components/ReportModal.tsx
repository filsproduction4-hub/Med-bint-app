import { CheckCircle2, Flag, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  createReport,
  REPORT_CONFIRMATION_FR,
  REPORT_REASONS,
} from '../services/moderationService';
import type {
  ReportReasonId,
  ReportTargetType,
  UserProfile,
} from '../types';
import { getReadableErrorMessageFR } from '../utils/errorMessages';

export interface ReportTargetPayload {
  targetType: ReportTargetType;
  targetId: string;
  parentVideoId?: string;
  isSponsoredParent?: boolean;
  contentAuthorId?: string;
  contentAuthorUsername?: string;
  contentPreview?: string;
  contentThumbnailUrl?: string;
}

interface ReportModalProps {
  target: ReportTargetPayload | null;
  reporter: UserProfile | null;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}

function getTargetHeading(type: ReportTargetType): string {
  if (type === 'comment') return 'Signaler ce commentaire';
  if (type === 'user') return 'Signaler cet utilisateur';
  return 'Signaler cette vidéo';
}

export function ReportModal({
  target,
  reporter,
  onClose,
  onSubmitted,
}: ReportModalProps) {
  const [selectedReason, setSelectedReason] = useState<ReportReasonId>('violence');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!target) return;
    setSelectedReason('violence');
    setDetails('');
    setSubmitting(false);
    setError(null);
    setDone(false);
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reporter || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await createReport({
        reporter,
        targetType: target.targetType,
        targetId: target.targetId,
        parentVideoId: target.parentVideoId,
        isSponsoredParent: target.isSponsoredParent,
        contentAuthorId: target.contentAuthorId,
        contentAuthorUsername: target.contentAuthorUsername,
        contentPreview: target.contentPreview,
        contentThumbnailUrl: target.contentThumbnailUrl,
        reason: selectedReason,
        details,
      });
      setDone(true);
      onSubmitted(REPORT_CONFIRMATION_FR);
    } catch (err) {
      setError(
        getReadableErrorMessageFR(
          err,
          'Impossible d’envoyer le signalement. Réessaie.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm md:absolute md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={getTargetHeading(target.targetType)}
      onClick={() => !submitting && onClose()}
    >
      <div
        className="animate-sheet-up flex max-h-[88dvh] w-full flex-col rounded-t-3xl bg-[#111116] text-white ring-1 ring-white/12 md:max-w-[380px] md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/25 md:hidden" />

        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Flag className="h-4 w-4 text-[#FF3D47]" />
            <h2 className="font-display text-base font-semibold">
              {getTargetHeading(target.targetType)}
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/65 hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 no-scrollbar">
          {done ? (
            <div className="flex flex-col items-center py-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <p className="mt-4 font-display text-base font-semibold text-white">
                Signalement envoyé
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-white/70">
                {REPORT_CONFIRMATION_FR}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 h-11 w-full rounded-xl bg-[#FF3D47] text-xs font-semibold text-white"
              >
                Fermer
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {target.contentPreview && (
                <div className="rounded-xl bg-white/[0.04] px-3 py-2 text-xs text-white/70 line-clamp-2">
                  {target.contentAuthorUsername && (
                    <span className="mr-1 font-semibold text-white/90">
                      {target.contentAuthorUsername} :
                    </span>
                  )}
                  {target.contentPreview}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-medium text-white/70">
                  Choisis un motif
                </p>
                {REPORT_REASONS.map((r) => {
                  const active = selectedReason === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedReason(r.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#FF3D47] bg-[#FF3D47]/15 text-white'
                          : 'border-white/10 bg-white/[0.04] text-white/80 hover:bg-white/[0.08]'
                      }`}
                    >
                      <span>{r.label}</span>
                      <span
                        className={`h-4 w-4 rounded-full border-2 ${
                          active
                            ? 'border-[#FF3D47] bg-[#FF3D47]'
                            : 'border-white/30'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="report-details"
                  className="mb-1.5 flex items-center justify-between text-xs text-white/65"
                >
                  <span>Précisions (optionnel)</span>
                  <span className="tabular-nums">{details.length} / 500</span>
                </label>
                <textarea
                  id="report-details"
                  rows={3}
                  maxLength={500}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Explique brièvement le problème si besoin…"
                  className="w-full resize-none rounded-xl bg-white/8 p-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-[#FF3D47]/15 px-3 py-2 text-xs text-[#ff8b91]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white transition-transform hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Envoi…</span>
                  </>
                ) : (
                  <span>Envoyer le signalement</span>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
