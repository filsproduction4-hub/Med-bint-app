import {
  ArrowLeft,
  Check,
  Eye,
  Film,
  Loader2,
  Rocket,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  BOOST_DISCLAIMER_FR,
  BOOST_PLANS,
  computeBoostWindow,
  getBoostPlan,
  isVideoBoostActive,
  purchaseVideoBoostAtomic,
} from '../services/boostService';
import type { BoostPlanId, UserProfile, VideoItem } from '../types';
import {
  getReadableErrorMessageFR,
  OFFLINE_ERROR_FR,
} from '../utils/errorMessages';
import { formatCountFR } from '../utils/format';
import { formatFrancsFR } from '../utils/monetization';

interface BoostModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  myVideos: VideoItem[];
  initialVideoId?: string | null;
  onClose: () => void;
  onBoosted: (videoId: string, boostedUntil: Date) => void;
}

function formatDateTimeFR(date: Date): string {
  return date.toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function BoostModal({
  isOpen,
  profile,
  myVideos,
  initialVideoId,
  onClose,
  onBoosted,
}: BoostModalProps) {
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(
    initialVideoId ?? myVideos[0]?.id ?? null
  );
  const [selectedPlanId, setSelectedPlanId] = useState<BoostPlanId>('24h');
  const [step, setStep] = useState<'select' | 'confirm'>('select');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep('select');
    setError(null);
    setBusy(false);
    setSelectedPlanId('24h');
    if (initialVideoId && myVideos.some((v) => v.id === initialVideoId)) {
      setSelectedVideoId(initialVideoId);
    } else {
      setSelectedVideoId(myVideos[0]?.id ?? null);
    }
  }, [isOpen, initialVideoId, myVideos]);

  const selectedVideo = useMemo(
    () => myVideos.find((v) => v.id === selectedVideoId) ?? myVideos[0] ?? null,
    [myVideos, selectedVideoId]
  );

  const selectedPlan = getBoostPlan(selectedPlanId);

  const windowPreview = useMemo(
    () => computeBoostWindow(selectedVideo?.boostedUntil, selectedPlan),
    [selectedVideo?.boostedUntil, selectedPlan]
  );

  if (!isOpen) return null;

  const handleConfirmPayment = async () => {
    if (!profile || !selectedVideo || busy) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError(OFFLINE_ERROR_FR);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await purchaseVideoBoostAtomic({
        profile,
        video: selectedVideo,
        planId: selectedPlanId,
      });
      onBoosted(selectedVideo.id, result.boostedUntil);
    } catch (err) {
      setError(
        getReadableErrorMessageFR(
          err,
          'Impossible de finaliser le boost. Réessaie dans un instant.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#050507] text-white pt-safe md:absolute"
      role="dialog"
      aria-modal="true"
      aria-label="Booster une vidéo"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-3">
          {step === 'confirm' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep('select');
                setError(null);
              }}
              aria-label="Retour au choix de la formule"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white transition-colors hover:bg-white/14 active:scale-92 disabled:opacity-45"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FF3D47]/15 text-[#FF3D47]">
              <Rocket className="h-5 w-5" />
            </div>
          )}
          <div>
            <h1 className="font-display text-lg font-semibold tracking-tight text-white">
              {step === 'confirm'
                ? 'Confirmer le paiement'
                : 'Booster une vidéo'}
            </h1>
            <p className="text-[11px] text-white/55">
              Visibilité prioritaire · Med-bint
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label="Fermer"
          className="flex h-10 w-10 items-center justify-center rounded-full text-white/65 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-45"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {myVideos.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <Film className="h-10 w-10 text-white/35" />
          <p className="mt-4 font-display text-base font-semibold text-white">
            Aucune vidéo à booster
          </p>
          <p className="mt-1.5 max-w-[280px] text-xs leading-relaxed text-white/60">
            Publie d’abord une vidéo depuis le bouton central + pour pouvoir la
            mettre en avant dans le fil.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 h-11 rounded-xl bg-white px-6 text-xs font-semibold text-[#050507]"
          >
            Fermer
          </button>
        </div>
      ) : step === 'select' ? (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 no-scrollbar">
            {/* Step 1: Video selector */}
            <section>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-white/55">
                1. Choisis ta vidéo
              </h2>
              <div className="space-y-2.5">
                {myVideos.map((v) => {
                  const selected = v.id === selectedVideo?.id;
                  const alreadyBoosted = isVideoBoostActive(v);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVideoId(v.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-all ${
                        selected
                          ? 'bg-[#FF3D47]/14 ring-2 ring-[#FF3D47]'
                          : 'bg-[#111116] ring-1 ring-white/10 hover:bg-[#17171f]'
                      }`}
                    >
                      <img
                        src={v.posterUrl}
                        alt={v.caption || 'Vidéo'}
                        referrerPolicy="no-referrer"
                        className="h-16 w-12 shrink-0 rounded-lg bg-white/5 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-white">
                          {v.caption || 'Vidéo sans légende'}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-white/60 tabular-nums">
                          <span className="flex items-center gap-1">
                            <Eye className="h-3 w-3" />
                            {formatCountFR(v.viewsCount ?? 0)}{' '}
                            {(v.viewsCount ?? 0) > 1 ? 'vues' : 'vue'}
                          </span>
                          {alreadyBoosted && v.boostedUntil && (
                            <span className="font-semibold text-amber-300">
                              Mis en avant jusqu’au {formatDateTimeFR(v.boostedUntil)}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          selected
                            ? 'bg-[#FF3D47] text-white'
                            : 'bg-white/10 text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 2: Plan selector */}
            <section>
              <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-white/55">
                2. Choisis ta formule
              </h2>
              <div className="space-y-2.5">
                {BOOST_PLANS.map((plan) => {
                  const active = plan.id === selectedPlanId;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl p-4 text-left transition-all ${
                        active
                          ? 'bg-[#FF3D47]/14 ring-2 ring-[#FF3D47]'
                          : 'bg-[#111116] ring-1 ring-white/10 hover:bg-[#17171f]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-display text-sm font-semibold text-white">
                          {plan.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-white/60">
                          {plan.tagline}
                        </p>
                      </div>
                      <span className="shrink-0 font-display text-base font-bold text-white tabular-nums">
                        {formatFrancsFR(plan.amountCfa)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Required transparency disclaimer */}
            <p className="rounded-2xl bg-[#111116] p-3.5 text-xs leading-relaxed text-white/75 ring-1 ring-white/10">
              {BOOST_DISCLAIMER_FR}
            </p>
          </div>

          <div
            className="border-t border-white/10 bg-[#050507] px-4 py-3.5"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            <button
              type="button"
              disabled={!selectedVideo}
              onClick={() => {
                setError(null);
                setStep('confirm');
              }}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#FF3D47] text-sm font-semibold text-white shadow-[0_6px_24px_rgba(255,61,71,0.38)] transition-transform hover:brightness-110 active:scale-[0.98] disabled:opacity-45"
            >
              <Smartphone className="h-4 w-4" />
              <span>
                Payer par Mobile Money · {formatFrancsFR(selectedPlan.amountCfa)}
              </span>
            </button>
          </div>
        </>
      ) : (
        /* Step 3: Simulated Mobile Money payment confirmation */
        <div className="flex flex-1 flex-col justify-between px-4 py-5">
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10 space-y-4">
              {selectedVideo && (
                <div className="flex items-center gap-3 border-b border-white/10 pb-3.5">
                  <img
                    src={selectedVideo.posterUrl}
                    alt={selectedVideo.caption || 'Vidéo'}
                    referrerPolicy="no-referrer"
                    className="h-16 w-12 shrink-0 rounded-lg bg-white/5 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-white/55">
                      Vidéo sélectionnée
                    </p>
                    <p className="mt-0.5 truncate text-xs font-semibold text-white">
                      {selectedVideo.caption || 'Vidéo sans légende'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/55 tabular-nums">
                      {formatCountFR(selectedVideo.viewsCount ?? 0)}{' '}
                      {(selectedVideo.viewsCount ?? 0) > 1 ? 'vues' : 'vue'}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Formule</span>
                  <span className="font-semibold text-white">
                    {selectedPlan.label}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Début</span>
                  <span className="font-medium text-white tabular-nums">
                    {formatDateTimeFR(windowPreview.startsAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Fin</span>
                  <span className="font-medium text-white tabular-nums">
                    {formatDateTimeFR(windowPreview.endsAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-sm">
                  <span className="font-medium text-white/80">Total</span>
                  <span className="font-display font-bold text-[#FF3D47] tabular-nums">
                    {formatFrancsFR(selectedPlan.amountCfa)}
                  </span>
                </div>
              </div>

              {windowPreview.isStacked && (
                <p className="rounded-xl bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                  Cette vidéo est déjà boostée : la nouvelle durée s’ajoute à la
                  suite de la fin actuelle.
                </p>
              )}
            </div>

            <p className="text-center text-xs text-white/55">
              Aucun débit réel n’est effectué lors de cette confirmation.
            </p>

            {error && (
              <p className="rounded-xl bg-[#FF3D47]/15 px-3.5 py-2.5 text-xs text-[#ff8b91]">
                {error}
              </p>
            )}
          </div>

          <div
            className="flex flex-col gap-2.5 pt-4"
            style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmPayment()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#FF3D47] text-sm font-semibold text-white shadow-[0_6px_24px_rgba(255,61,71,0.38)] transition-transform hover:brightness-110 active:scale-[0.98] disabled:opacity-55"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Confirmation…</span>
                </>
              ) : (
                <span>Confirmer le paiement</span>
              )}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep('select');
                setError(null);
              }}
              className="h-11 w-full rounded-2xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-45"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
