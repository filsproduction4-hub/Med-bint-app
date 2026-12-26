import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  Coins,
  Eye,
  Film,
  Lock,
  Rocket,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { unlockWithdrawalsIfEligible } from '../services/interactionService';
import { subscribeUserWithdrawals } from '../services/withdrawalService';
import type {
  UserProfile,
  VideoItem,
  WithdrawalRequest,
  WithdrawalStatus,
} from '../types';
import { formatCountFR } from '../utils/format';
import {
  computeVideoEarningsCfa,
  formatFrancsFR,
  formatHoursFR,
  getNextEarningsMilestone,
  getUnlockMissingTextFR,
  isWithdrawalsEligible,
  UNLOCK_FOLLOWERS_TARGET,
  UNLOCK_WATCH_HOURS_TARGET,
} from '../utils/monetization';
import { WithdrawalModal } from './WithdrawalModal';

interface WalletViewProps {
  profile: UserProfile | null;
  myVideos: VideoItem[];
  onClose: () => void;
  onSelectVideo: (videoId: string) => void;
  onOpenBoost: (videoId?: string) => void;
  onNotify?: (message: string) => void;
}

function formatDateFR(date: Date | null | undefined): string {
  if (!date) return 'À l’instant';
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getStatusMeta(status: WithdrawalStatus): {
  label: string;
  tone: string;
  icon: React.ReactNode;
} {
  if (status === 'paid') {
    return {
      label: 'Payé',
      tone: 'text-emerald-400',
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    };
  }
  if (status === 'rejected') {
    return {
      label: 'Refusé',
      tone: 'text-[#ff7880]',
      icon: <XCircle className="h-3.5 w-3.5" />,
    };
  }
  return {
    label: 'En attente',
    tone: 'text-amber-300',
    icon: <Clock className="h-3.5 w-3.5" />,
  };
}

export function WalletView({
  profile,
  myVideos,
  onClose,
  onSelectVideo,
  onOpenBoost,
  onNotify,
}: WalletViewProps) {
  const unlockAttemptedRef = useRef(false);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [withdrawalsLoading, setWithdrawalsLoading] = useState(true);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);

  const followersCount = Math.max(0, profile?.followersCount ?? 0);
  const watchHours = Math.max(0, profile?.watchHours ?? 0);
  const balanceCfa = Math.max(0, profile?.balanceCfa ?? 0);
  const pointsFils = Math.max(0, profile?.pointsFils ?? 0);
  const eligible = isWithdrawalsEligible(followersCount, watchHours);
  const isUnlocked = Boolean(profile?.withdrawalsUnlocked) || eligible;

  // If both thresholds are already met and the flag is still false, persist permanently
  useEffect(() => {
    if (
      !profile?.uid ||
      profile.withdrawalsUnlocked ||
      !eligible ||
      unlockAttemptedRef.current
    ) {
      return;
    }
    unlockAttemptedRef.current = true;
    void unlockWithdrawalsIfEligible(profile.uid).catch((err) => {
      console.error('Could not unlock withdrawals:', err);
      unlockAttemptedRef.current = false;
    });
  }, [profile?.uid, profile?.withdrawalsUnlocked, eligible]);

  // Live subscription to creator's withdrawal history
  useEffect(() => {
    const uid = profile?.uid;
    if (!uid) {
      setWithdrawals([]);
      setWithdrawalsLoading(false);
      return;
    }
    setWithdrawalsLoading(true);
    const unsub = subscribeUserWithdrawals(
      uid,
      (list) => {
        setWithdrawals(list);
        setWithdrawalsLoading(false);
      },
      () => {
        setWithdrawalsLoading(false);
      }
    );
    return () => unsub();
  }, [profile?.uid]);

  const hasPendingWithdrawal = useMemo(
    () =>
      Boolean(profile?.pendingWithdrawalId) ||
      withdrawals.some((w) => w.status === 'pending'),
    [profile?.pendingWithdrawalId, withdrawals]
  );

  const followersPct = Math.min(
    100,
    Math.max(0, (followersCount / UNLOCK_FOLLOWERS_TARGET) * 100)
  );
  const watchHoursPct = Math.min(
    100,
    Math.max(0, (watchHours / UNLOCK_WATCH_HOURS_TARGET) * 100)
  );
  const missingText = getUnlockMissingTextFR(followersCount, watchHours);

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050507] text-white pt-safe pb-20 md:absolute"
      role="dialog"
      aria-modal="true"
      aria-label="Portefeuille"
    >
      {/* Top header */}
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Retour au profil"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white transition-colors hover:bg-white/14 active:scale-92 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-display text-lg font-semibold tracking-tight text-white">
            Portefeuille
          </h1>
          <p className="text-[11px] text-white/55">
            Gains créateur · Med-bint
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5 no-scrollbar">
        {/* Main balances */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
            <div className="flex items-center gap-1.5 text-xs font-medium text-white/60">
              <Coins className="h-4 w-4 text-[#FF3D47]" />
              <span>Solde disponible</span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-white tabular-nums">
              {formatFrancsFR(balanceCfa)}
            </p>
            {balanceCfa === 0 && (
              <p className="mt-1 text-[11px] text-white/50">
                Aucun gain pour le moment
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
            <div className="flex items-center gap-1.5 text-xs font-medium text-white/60">
              <Sparkles className="h-4 w-4 text-[#FF3D47]" />
              <span>Points Fils</span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-white tabular-nums">
              {pointsFils.toLocaleString('fr-FR')}
            </p>
          </div>
        </div>

        {/* Withdrawal unlock / Retirer action */}
        <section className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isUnlocked
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-[#FF3D47]/15 text-[#FF3D47]'
              }`}
            >
              {isUnlocked ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-sm font-semibold text-white">
                {isUnlocked ? 'Retraits débloqués' : 'Retraits verrouillés'}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-white/65">
                {isUnlocked
                  ? hasPendingWithdrawal
                    ? 'Une demande de retrait est actuellement en attente de traitement.'
                    : 'Tu peux demander un retrait Mobile Money (10 000 F à 50 000 F).'
                  : missingText}
              </p>
            </div>
          </div>

          {isUnlocked ? (
            <button
              type="button"
              disabled={hasPendingWithdrawal}
              onClick={() => setWithdrawModalOpen(true)}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white transition-transform hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Banknote className="h-4 w-4" />
              <span>
                {hasPendingWithdrawal ? 'Demande en attente' : 'Retirer'}
              </span>
            </button>
          ) : (
            <div className="mt-4 space-y-3.5">
              {/* Followers progress bar */}
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white/85">
                    Abonnés : {followersCount.toLocaleString('fr-FR')} /{' '}
                    {UNLOCK_FOLLOWERS_TARGET}
                  </span>
                  <span className="text-white/55 tabular-nums">
                    {Math.round(followersPct)} %
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      followersPct >= 100 ? 'bg-emerald-400' : 'bg-[#FF3D47]'
                    }`}
                    style={{ width: `${followersPct}%` }}
                  />
                </div>
                {followersCount === 0 && (
                  <p className="mt-1 text-[11px] text-white/50">
                    Aucun abonné pour le moment
                  </p>
                )}
              </div>

              {/* Watch hours progress bar */}
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white/85">
                    Visualisation : {formatHoursFR(watchHours)} /{' '}
                    {UNLOCK_WATCH_HOURS_TARGET} h
                  </span>
                  <span className="text-white/55 tabular-nums">
                    {Math.round(watchHoursPct)} %
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      watchHoursPct >= 100 ? 'bg-emerald-400' : 'bg-[#FF3D47]'
                    }`}
                    style={{ width: `${watchHoursPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Withdrawal history */}
        <section>
          <h2 className="mb-3 font-display text-sm font-semibold text-white">
            Historique des retraits ({withdrawals.length})
          </h2>
          {withdrawalsLoading ? (
            <div className="rounded-2xl bg-[#111116] p-5 text-center text-xs text-white/55 ring-1 ring-white/10">
              Chargement de l’historique…
            </div>
          ) : withdrawals.length === 0 ? (
            <div className="rounded-2xl bg-[#111116] p-5 text-center text-xs text-white/55 ring-1 ring-white/10">
              Aucune demande de retrait pour le moment.
            </div>
          ) : (
            <div className="space-y-2.5">
              {withdrawals.map((w) => {
                const meta = getStatusMeta(w.status);
                return (
                  <div
                    key={w.id}
                    className="rounded-2xl bg-[#111116] p-3.5 ring-1 ring-white/10"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-white tabular-nums">
                        {formatFrancsFR(w.amountCfa)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${meta.tone}`}
                      >
                        {meta.icon}
                        <span>{meta.label}</span>
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/55 tabular-nums">
                      <span>{formatDateFR(w.createdAt)}</span>
                      <span>·</span>
                      <span>{w.operator}</span>
                      <span>·</span>
                      <span>{w.phoneNumber}</span>
                    </div>
                    {w.status === 'paid' && w.transferReference && (
                      <p className="mt-1.5 text-[11px] text-emerald-300/90">
                        Référence : {w.transferReference}
                      </p>
                    )}
                    {w.status === 'rejected' && w.rejectionReason && (
                      <p className="mt-1.5 rounded-lg bg-[#FF3D47]/12 px-2.5 py-1.5 text-[11px] text-[#ff9da2]">
                        Motif : {w.rejectionReason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Boost a video section */}
        <section className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF3D47]/15 text-[#FF3D47]">
              <Rocket className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-sm font-semibold text-white">
                Booster une vidéo
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-white/60">
                Mets ta vidéo en priorité dans le fil dès 500 F pour 24 h.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={myVideos.length === 0}
            onClick={() => onOpenBoost(myVideos[0]?.id)}
            className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white transition-transform hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
          >
            <Rocket className="h-4 w-4" />
            <span>
              {myVideos.length === 0
                ? 'Publie une vidéo pour la booster'
                : 'Choisir une vidéo à booster'}
            </span>
          </button>
        </section>

        {/* Per-video earnings list */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">
              Tes vidéos ({myVideos.length})
            </h2>
            <span className="text-[11px] text-white/50">
              Paliers : 100 / 1 000 / 10 000 vues
            </span>
          </div>

          {myVideos.length === 0 ? (
            <div className="rounded-2xl bg-[#111116] px-5 py-10 text-center ring-1 ring-white/10">
              <Film className="mx-auto h-7 w-7 text-white/40" />
              <p className="mt-3 text-sm font-medium text-white/85">
                Aucune vidéo publiée
              </p>
              <p className="mt-1 text-xs leading-relaxed text-white/55">
                Publie ta première vidéo pour commencer à cumuler des vues, des
                secondes de visualisation et des gains en francs.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {myVideos.map((video) => {
                const views = Math.max(0, Math.floor(video.viewsCount ?? 0));
                const earnings = Math.max(
                  video.earningsCfa ?? 0,
                  computeVideoEarningsCfa(views)
                );
                const milestone = getNextEarningsMilestone(views);

                return (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => onSelectVideo(video.id)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-[#111116] p-3 text-left ring-1 ring-white/10 transition-colors hover:bg-[#17171f] active:scale-[0.99]"
                  >
                    <img
                      src={video.posterUrl}
                      alt={video.caption || 'Vidéo'}
                      referrerPolicy="no-referrer"
                      className="h-20 w-14 shrink-0 rounded-xl bg-white/5 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-white">
                        {video.caption || 'Vidéo sans légende'}
                      </p>

                      <div className="mt-1.5 flex items-center gap-3 text-xs tabular-nums">
                        <span className="flex items-center gap-1 text-white/75">
                          <Eye className="h-3.5 w-3.5 text-white/55" />
                          {formatCountFR(views)}{' '}
                          {views > 1 ? 'vues' : 'vue'}
                        </span>
                        <span className="font-semibold text-[#FF3D47]">
                          {formatFrancsFR(earnings)}
                        </span>
                      </div>

                      <p className="mt-2 text-[11px] text-white/55 truncate">
                        {milestone.label}
                      </p>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            milestone.targetViews === null
                              ? 'bg-emerald-400'
                              : 'bg-[#FF3D47]'
                          }`}
                          style={{ width: `${milestone.progressPct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <WithdrawalModal
        isOpen={withdrawModalOpen}
        profile={profile}
        hasPendingWithdrawal={hasPendingWithdrawal}
        onClose={() => setWithdrawModalOpen(false)}
        onCreated={() => {
          setWithdrawModalOpen(false);
          onNotify?.('Demande de retrait envoyée');
        }}
      />
    </div>
  );
}
