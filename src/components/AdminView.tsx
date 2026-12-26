import {
  ArrowLeft,
  Banknote,
  BarChart3,
  CheckCircle2,
  Clock,
  Coins,
  ExternalLink,
  Eye,
  Film,
  Flag,
  Link2,
  Loader2,
  Megaphone,
  Power,
  Rocket,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { isAdminEmail, sanitizeDestinationUrl } from '../config/admin';
import {
  createSponsoredCampaign,
  deleteSponsoredCampaign,
  deleteVideoForModeration,
  fetchAllUsersForAdmin,
  isCampaignCurrentlyActive,
  toggleCampaignActive,
} from '../services/adService';
import { fetchAllBoostsForAdmin } from '../services/boostService';
import {
  MAX_CAPTION_LENGTH,
  MAX_VIDEO_DURATION_SEC,
  MAX_VIDEO_FILE_SIZE_BYTES,
  readVideoDuration,
  uploadVideoToCloudinary,
} from '../services/videoService';
import {
  markWithdrawalPaidAtomic,
  rejectWithdrawalAtomic,
  subscribeAllWithdrawalsForAdmin,
} from '../services/withdrawalService';
import {
  deleteReportedContentAndResolve,
  resolveReport,
  subscribeReportsForAdmin,
} from '../services/moderationService';
import type {
  BoostPurchase,
  ReportItem,
  SponsoredCampaign,
  UserProfile,
  VideoItem,
  WithdrawalRequest,
} from '../types';
import {
  getReadableErrorMessageFR,
  OFFLINE_ERROR_FR,
  VIDEO_TOO_LARGE_FR,
} from '../utils/errorMessages';
import { formatCountFR } from '../utils/format';
import { formatFrancsFR } from '../utils/monetization';

type AdminTab =
  | 'overview'
  | 'videos'
  | 'users'
  | 'ads'
  | 'boosts'
  | 'withdrawals'
  | 'reports';

interface AdminViewProps {
  adminUid: string;
  userEmail: string | null | undefined;
  publishedVideos: VideoItem[];
  campaigns: SponsoredCampaign[];
  onClose: () => void;
  onUnauthorized: () => void;
  onNotify: (message: string) => void;
}

function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateFR(date: Date | null | undefined): string {
  if (!date) return '—';
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getCampaignStatus(c: SponsoredCampaign): {
  label: string;
  tone: string;
} {
  const now = new Date();
  if (!c.active) {
    return { label: 'Désactivée', tone: 'text-white/50' };
  }
  if (now.getTime() < c.startDate.getTime()) {
    return { label: 'Planifiée', tone: 'text-amber-300' };
  }
  if (now.getTime() > c.endDate.getTime()) {
    return { label: 'Terminée', tone: 'text-white/45' };
  }
  return { label: 'Active', tone: 'text-emerald-400' };
}

export function AdminView({
  adminUid,
  userEmail,
  publishedVideos,
  campaigns,
  onClose,
  onUnauthorized,
  onNotify,
}: AdminViewProps) {
  const allowed = isAdminEmail(userEmail);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);

  const [boosts, setBoosts] = useState<BoostPurchase[]>([]);
  const [boostsLoading, setBoostsLoading] = useState(true);
  const [boostsError, setBoostsError] = useState<string | null>(null);

  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [withdrawalsLoading, setWithdrawalsLoading] = useState(true);
  const [withdrawalsError, setWithdrawalsError] = useState<string | null>(null);
  const [payTarget, setPayTarget] = useState<WithdrawalRequest | null>(null);
  const [payReference, setPayReference] = useState('');
  const [rejectTarget, setRejectTarget] = useState<WithdrawalRequest | null>(
    null
  );
  const [rejectReason, setRejectReason] = useState('');
  const [withdrawalActionBusy, setWithdrawalActionBusy] = useState(false);
  const [withdrawalModalError, setWithdrawalModalError] = useState<
    string | null
  >(null);

  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [confirmRemoveReport, setConfirmRemoveReport] =
    useState<ReportItem | null>(null);

  const [confirmDeleteVideo, setConfirmDeleteVideo] =
    useState<VideoItem | null>(null);
  const [deletingVideoId, setDeletingVideoId] = useState<string | null>(null);

  const [confirmDeleteCampaign, setConfirmDeleteCampaign] =
    useState<SponsoredCampaign | null>(null);
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);

  // Create sponsored ad campaign form state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [adFile, setAdFile] = useState<File | null>(null);
  const [adPreviewUrl, setAdPreviewUrl] = useState<string | null>(null);
  const [adDuration, setAdDuration] = useState<number>(0);
  const [adError, setAdError] = useState<string | null>(null);
  const [advertiserName, setAdvertiserName] = useState('');
  const [adCaption, setAdCaption] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [startDateStr, setStartDateStr] = useState(() =>
    toDateInputValue(new Date())
  );
  const [endDateStr, setEndDateStr] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toDateInputValue(d);
  });
  const [adActive, setAdActive] = useState(true);
  const [uploadingAd, setUploadingAd] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Guard: non-admin is redirected back to the feed
  useEffect(() => {
    if (!allowed) {
      onUnauthorized();
    }
  }, [allowed, onUnauthorized]);

  // Load users list for overview & Users section
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    setUsersLoading(true);
    setUsersError(null);
    fetchAllUsersForAdmin(200)
      .then((list) => {
        if (!active) return;
        list.sort(
          (a, b) =>
            (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
        );
        setUsers(list);
      })
      .catch(() => {
        if (!active) return;
        setUsersError('Impossible de charger la liste des utilisateurs.');
      })
      .finally(() => {
        if (active) setUsersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [allowed]);

  // Load boost purchases for overview & Boosts section
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    setBoostsLoading(true);
    setBoostsError(null);
    fetchAllBoostsForAdmin(200)
      .then((list) => {
        if (!active) return;
        setBoosts(list);
      })
      .catch(() => {
        if (!active) return;
        setBoostsError('Impossible de charger la liste des boosts.');
      })
      .finally(() => {
        if (active) setBoostsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [allowed]);

  // Live subscription to withdrawal requests for Retraits section
  useEffect(() => {
    if (!allowed) return;
    setWithdrawalsLoading(true);
    setWithdrawalsError(null);
    const unsub = subscribeAllWithdrawalsForAdmin(
      (list) => {
        setWithdrawals(list);
        setWithdrawalsLoading(false);
      },
      () => {
        setWithdrawalsError('Impossible de charger les demandes de retrait.');
        setWithdrawalsLoading(false);
      }
    );
    return () => unsub();
  }, [allowed]);

  // Live subscription to moderation reports for Signalements section
  useEffect(() => {
    if (!allowed) return;
    setReportsLoading(true);
    setReportsError(null);
    const unsub = subscribeReportsForAdmin(
      (list) => {
        setReports(list);
        setReportsLoading(false);
      },
      () => {
        setReportsError('Impossible de charger les signalements.');
        setReportsLoading(false);
      }
    );
    return () => unsub();
  }, [allowed]);

  // Clean up object URL for ad preview
  useEffect(() => {
    return () => {
      if (adPreviewUrl) {
        URL.revokeObjectURL(adPreviewUrl);
      }
    };
  }, [adPreviewUrl]);

  const usersById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const metrics = useMemo(() => {
    const totalViews = publishedVideos.reduce(
      (sum, v) => sum + Math.max(0, Math.floor(v.viewsCount ?? 0)),
      0
    );
    const totalEarningsToPay = users.reduce(
      (sum, u) => sum + Math.max(0, u.balanceCfa),
      0
    );
    const totalPointsFils = users.reduce(
      (sum, u) => sum + Math.max(0, u.pointsFils),
      0
    );
    const totalAdViews = campaigns.reduce(
      (sum, c) => sum + Math.max(0, c.viewsCount),
      0
    );
    const activeCampaignsCount = campaigns.filter((c) =>
      isCampaignCurrentlyActive(c)
    ).length;
    const totalBoostRevenue = boosts.reduce(
      (sum, b) => sum + Math.max(0, b.amountCfa),
      0
    );
    const totalPendingWithdrawals = withdrawals
      .filter((w) => w.status === 'pending')
      .reduce((sum, w) => sum + Math.max(0, w.amountCfa), 0);
    const pendingWithdrawalsCount = withdrawals.filter(
      (w) => w.status === 'pending'
    ).length;
    const totalPaidWithdrawals = withdrawals
      .filter((w) => w.status === 'paid')
      .reduce((sum, w) => sum + Math.max(0, w.amountCfa), 0);
    const pendingReportsCount = reports.filter(
      (r) => r.status === 'pending'
    ).length;

    return {
      totalUsers: users.length,
      totalVideos: publishedVideos.length,
      totalViews,
      totalEarningsToPay,
      totalPointsFils,
      totalAdViews,
      activeCampaignsCount,
      totalBoostRevenue,
      totalPendingWithdrawals,
      pendingWithdrawalsCount,
      totalPaidWithdrawals,
      pendingReportsCount,
    };
  }, [users, publishedVideos, campaigns, boosts, withdrawals, reports]);

  if (!allowed) return null;

  const handleChooseAdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAdError(null);
    if (!file.type.startsWith('video/')) {
      setAdError('Sélectionne un fichier vidéo valide.');
      return;
    }
    if (file.size > MAX_VIDEO_FILE_SIZE_BYTES) {
      setAdError(VIDEO_TOO_LARGE_FR);
      return;
    }

    try {
      const duration = await readVideoDuration(file);
      if (duration > MAX_VIDEO_DURATION_SEC + 0.05) {
        if (adPreviewUrl) URL.revokeObjectURL(adPreviewUrl);
        setAdFile(null);
        setAdPreviewUrl(null);
        setAdDuration(0);
        setAdError('Vidéo trop longue : 30 secondes maximum.');
        return;
      }

      if (adPreviewUrl) URL.revokeObjectURL(adPreviewUrl);
      setAdFile(file);
      setAdPreviewUrl(URL.createObjectURL(file));
      setAdDuration(duration);
    } catch (err) {
      setAdError(
        getReadableErrorMessageFR(err, 'Impossible de lire cette vidéo.')
      );
    }
  };

  const resetAdForm = () => {
    if (adPreviewUrl) URL.revokeObjectURL(adPreviewUrl);
    setAdFile(null);
    setAdPreviewUrl(null);
    setAdDuration(0);
    setAdvertiserName('');
    setAdCaption('');
    setDestinationUrl('');
    setAdActive(true);
    setAdError(null);
    setUploadPct(0);
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingAd) return;

    setAdError(null);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setAdError(OFFLINE_ERROR_FR);
      return;
    }
    if (!adFile) {
      setAdError('Choisis une vidéo publicitaire (30 s max).');
      return;
    }
    const cleanName = advertiserName.trim();
    if (!cleanName) {
      setAdError('Indique le nom de l’annonceur.');
      return;
    }
    if (destinationUrl.trim() && !sanitizeDestinationUrl(destinationUrl)) {
      setAdError('Lien invalide : saisis une adresse complète (ex. https://monsite.com).');
      return;
    }
    const start = new Date(`${startDateStr}T00:00:00`);
    const end = new Date(`${endDateStr}T23:59:59`);
    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end.getTime() < start.getTime()
    ) {
      setAdError('Vérifie les dates de début et de fin.');
      return;
    }

    setUploadingAd(true);
    setUploadPct(0);
    try {
      const uploaded = await uploadVideoToCloudinary(adFile, (pct) => {
        setUploadPct(pct);
      });
      await createSponsoredCampaign({
        adminUid,
        advertiserName: cleanName,
        caption: adCaption,
        videoUrl: uploaded.videoUrl,
        thumbnailUrl: uploaded.thumbnailUrl,
        duration: adDuration || uploaded.duration || 15,
        destinationUrl,
        startDate: start,
        endDate: end,
        active: adActive,
      });
      resetAdForm();
      onNotify('Campagne sponsorisée créée');
    } catch (err) {
      setAdError(
        getReadableErrorMessageFR(err, 'Impossible de créer la campagne.')
      );
    } finally {
      setUploadingAd(false);
    }
  };

  const handleConfirmDeleteVideo = async () => {
    if (!confirmDeleteVideo) return;
    const target = confirmDeleteVideo;
    setDeletingVideoId(target.id);
    try {
      await deleteVideoForModeration(target.id);
      setConfirmDeleteVideo(null);
      onNotify('Vidéo supprimée');
    } catch (err) {
      onNotify(
        getReadableErrorMessageFR(err, 'Impossible de supprimer cette vidéo.')
      );
    } finally {
      setDeletingVideoId(null);
    }
  };

  const handleToggleCampaign = async (c: SponsoredCampaign) => {
    setBusyCampaignId(c.id);
    try {
      await toggleCampaignActive(c.id, !c.active);
      onNotify(c.active ? 'Campagne désactivée' : 'Campagne activée');
    } catch (err) {
      onNotify(
        getReadableErrorMessageFR(err, 'Impossible de modifier cette campagne.')
      );
    } finally {
      setBusyCampaignId(null);
    }
  };

  const handleConfirmDeleteCampaign = async () => {
    if (!confirmDeleteCampaign) return;
    const target = confirmDeleteCampaign;
    setBusyCampaignId(target.id);
    try {
      await deleteSponsoredCampaign(target.id);
      setConfirmDeleteCampaign(null);
      onNotify('Campagne supprimée');
    } catch (err) {
      onNotify(
        getReadableErrorMessageFR(err, 'Impossible de supprimer cette campagne.')
      );
    } finally {
      setBusyCampaignId(null);
    }
  };

  const handleConfirmPayWithdrawal = async () => {
    if (!payTarget || withdrawalActionBusy) return;
    const ref = payReference.trim();
    if (!ref) {
      setWithdrawalModalError('Indique la référence du transfert.');
      return;
    }
    setWithdrawalActionBusy(true);
    setWithdrawalModalError(null);
    try {
      await markWithdrawalPaidAtomic({
        withdrawalId: payTarget.id,
        adminUid,
        transferReference: ref,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === payTarget.userId
            ? { ...u, pendingWithdrawalId: null }
            : u
        )
      );
      setPayTarget(null);
      setPayReference('');
      onNotify('Retrait marqué comme payé');
    } catch (err) {
      setWithdrawalModalError(
        getReadableErrorMessageFR(err, 'Impossible de valider ce paiement.')
      );
    } finally {
      setWithdrawalActionBusy(false);
    }
  };

  const handleConfirmRejectWithdrawal = async () => {
    if (!rejectTarget || withdrawalActionBusy) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setWithdrawalModalError('Le motif du refus est obligatoire.');
      return;
    }
    setWithdrawalActionBusy(true);
    setWithdrawalModalError(null);
    try {
      const res = await rejectWithdrawalAtomic({
        withdrawalId: rejectTarget.id,
        adminUid,
        rejectionReason: reason,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === res.userId
            ? {
                ...u,
                balanceCfa: u.balanceCfa + res.refundedAmount,
                pendingWithdrawalId: null,
              }
            : u
        )
      );
      setRejectTarget(null);
      setRejectReason('');
      onNotify('Retrait refusé et montant restitué');
    } catch (err) {
      setWithdrawalModalError(
        getReadableErrorMessageFR(err, 'Impossible de refuser ce retrait.')
      );
    } finally {
      setWithdrawalActionBusy(false);
    }
  };

  const handleIgnoreReport = async (report: ReportItem) => {
    if (busyReportId) return;
    setBusyReportId(report.id);
    try {
      await resolveReport(report.id, adminUid, 'ignored');
      onNotify('Signalement ignoré');
    } catch (err) {
      onNotify(
        getReadableErrorMessageFR(err, 'Impossible de traiter ce signalement.')
      );
    } finally {
      setBusyReportId(null);
    }
  };

  const handleConfirmRemoveReportedContent = async () => {
    if (!confirmRemoveReport || busyReportId) return;
    setBusyReportId(confirmRemoveReport.id);
    try {
      await deleteReportedContentAndResolve(confirmRemoveReport, adminUid);
      setConfirmRemoveReport(null);
      onNotify('Contenu supprimé et signalement clôturé');
    } catch (err) {
      onNotify(
        getReadableErrorMessageFR(err, 'Impossible de supprimer ce contenu.')
      );
    } finally {
      setBusyReportId(null);
    }
  };

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Aperçu', icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { id: 'videos', label: 'Vidéos', icon: <Film className="h-3.5 w-3.5" /> },
    { id: 'users', label: 'Comptes', icon: <Users className="h-3.5 w-3.5" /> },
    { id: 'ads', label: 'Pubs', icon: <Megaphone className="h-3.5 w-3.5" /> },
    { id: 'boosts', label: 'Boosts', icon: <Rocket className="h-3.5 w-3.5" /> },
    {
      id: 'withdrawals',
      label: 'Retraits',
      icon: <Banknote className="h-3.5 w-3.5" />,
      badge: metrics.pendingWithdrawalsCount,
    },
    {
      id: 'reports',
      label: 'Signalements',
      icon: <Flag className="h-3.5 w-3.5" />,
      badge: metrics.pendingReportsCount,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050507] text-white pt-safe pb-20 md:absolute"
      role="dialog"
      aria-modal="true"
      aria-label="Panneau d’administration"
    >
      {/* Top header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Retour au profil"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white transition-colors hover:bg-white/14 active:scale-92"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <div className="flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-[#FF3D47]" />
              <h1 className="font-display text-lg font-semibold tracking-tight text-white">
                Administration
              </h1>
            </div>
            <p className="text-[11px] text-white/55 truncate max-w-[210px]">
              {userEmail}
            </p>
          </div>
        </div>
      </div>

      {/* 7-section scrollable navigation */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar border-b border-white/10 px-3 py-2.5">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#FF3D47] text-white'
                  : 'bg-white/[0.06] text-white/65 hover:bg-white/12 hover:text-white'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {Boolean(item.badge && item.badge > 0) && (
                <span
                  className={`ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white text-[#FF3D47]' : 'bg-[#FF3D47] text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Section body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 no-scrollbar">
        {tab === 'overview' && (
          <div className="space-y-4">
            <h2 className="font-display text-sm font-semibold text-white">
              Vue d’ensemble
            </h2>

            {usersError && (
              <p className="rounded-xl bg-[#FF3D47]/15 px-3.5 py-2.5 text-xs text-[#ff8b91]">
                {usersError}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
                <div className="flex items-center gap-1.5 text-xs text-white/60">
                  <Users className="h-3.5 w-3.5 text-[#FF3D47]" />
                  <span>Utilisateurs</span>
                </div>
                <p className="mt-2 font-display text-2xl font-bold tabular-nums">
                  {usersLoading ? '…' : metrics.totalUsers.toLocaleString('fr-FR')}
                </p>
              </div>

              <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
                <div className="flex items-center gap-1.5 text-xs text-white/60">
                  <Film className="h-3.5 w-3.5 text-[#FF3D47]" />
                  <span>Vidéos publiées</span>
                </div>
                <p className="mt-2 font-display text-2xl font-bold tabular-nums">
                  {metrics.totalVideos.toLocaleString('fr-FR')}
                </p>
              </div>

              <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
                <div className="flex items-center gap-1.5 text-xs text-white/60">
                  <Eye className="h-3.5 w-3.5 text-[#FF3D47]" />
                  <span>Vues totales</span>
                </div>
                <p className="mt-2 font-display text-2xl font-bold tabular-nums">
                  {formatCountFR(metrics.totalViews)}
                </p>
              </div>

              <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
                <div className="flex items-center gap-1.5 text-xs text-white/60">
                  <Sparkles className="h-3.5 w-3.5 text-[#FF3D47]" />
                  <span>Points Fils</span>
                </div>
                <p className="mt-2 font-display text-2xl font-bold tabular-nums">
                  {usersLoading
                    ? '…'
                    : metrics.totalPointsFils.toLocaleString('fr-FR')}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
              <div className="flex items-center gap-1.5 text-xs text-white/60">
                <Coins className="h-4 w-4 text-[#FF3D47]" />
                <span>Gains totaux à payer aux créateurs</span>
              </div>
              <p className="mt-2 font-display text-3xl font-bold tracking-tight tabular-nums">
                {usersLoading ? '…' : formatFrancsFR(metrics.totalEarningsToPay)}
              </p>
            </div>

            <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-white/60">
                  <Megaphone className="h-3.5 w-3.5 text-[#FF3D47]" />
                  <span>Publicités sponsorisées</span>
                </span>
                <span className="text-emerald-400 font-medium tabular-nums">
                  {metrics.activeCampaignsCount} active
                  {metrics.activeCampaignsCount > 1 ? 's' : ''}
                </span>
              </div>
              <p className="mt-2 text-sm text-white/85 tabular-nums">
                {formatCountFR(metrics.totalAdViews)} vues publicitaires (séparées
                des gains)
              </p>
            </div>

            <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-white/60">
                  <Rocket className="h-3.5 w-3.5 text-[#FF3D47]" />
                  <span>Boosts encaissés</span>
                </span>
                <span className="text-white/55 tabular-nums">
                  {boostsLoading ? '…' : `${boosts.length} achat${boosts.length > 1 ? 's' : ''}`}
                </span>
              </div>
              <p className="mt-2 font-display text-2xl font-bold tracking-tight text-white tabular-nums">
                {boostsLoading ? '…' : formatFrancsFR(metrics.totalBoostRevenue)}
              </p>
            </div>
          </div>
        )}

        {tab === 'videos' && (
          <div className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Vidéos publiées ({publishedVideos.length})
            </h2>

            {publishedVideos.length === 0 ? (
              <div className="rounded-2xl bg-[#111116] p-8 text-center text-xs text-white/55 ring-1 ring-white/10">
                Aucune vidéo publiée pour le moment.
              </div>
            ) : (
              publishedVideos.map((video) => (
                <div
                  key={video.id}
                  className="flex items-center gap-3 rounded-2xl bg-[#111116] p-3 ring-1 ring-white/10"
                >
                  <img
                    src={video.posterUrl}
                    alt={video.caption || 'Vidéo'}
                    referrerPolicy="no-referrer"
                    className="h-16 w-12 shrink-0 rounded-lg bg-white/5 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {video.username}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-white/65">
                      {video.caption || 'Sans légende'}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-white/55 tabular-nums">
                      <span>{formatCountFR(video.viewsCount ?? 0)} vues</span>
                      <span>·</span>
                      <span className="text-[#FF3D47] font-medium">
                        {formatFrancsFR(video.earningsCfa ?? 0)}
                      </span>
                      <span>·</span>
                      <span>{formatDateFR(video.createdAt)}</span>
                    </div>
                    {video.linkUrl && video.linkUrl.startsWith('https://') && (
                      <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2 py-1 text-[11px] ring-1 ring-white/10">
                        <Link2 className="h-3 w-3 shrink-0 text-[#e24a98]" />
                        <a
                          href={video.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 flex-1 truncate text-[#f08bc0] underline hover:text-white"
                        >
                          {video.linkUrl}
                        </a>
                        <span className="shrink-0 text-white/50 tabular-nums">
                          {formatCountFR(video.linkClicks ?? 0)} clic
                          {(video.linkClicks ?? 0) > 1 ? 's' : ''}
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={deletingVideoId === video.id}
                    onClick={() => setConfirmDeleteVideo(video)}
                    aria-label="Supprimer cette vidéo"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white/65 transition-colors hover:bg-[#FF3D47]/20 hover:text-[#ff7880] disabled:opacity-40"
                  >
                    {deletingVideoId === video.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'users' && (
          <div className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Utilisateurs ({users.length})
            </h2>

            {usersLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-white/60">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Chargement des comptes…</span>
              </div>
            ) : users.length === 0 ? (
              <div className="rounded-2xl bg-[#111116] p-8 text-center text-xs text-white/55 ring-1 ring-white/10">
                Aucun utilisateur enregistré.
              </div>
            ) : (
              users.map((u) => (
                <div
                  key={u.uid}
                  className="rounded-2xl bg-[#111116] p-3.5 ring-1 ring-white/10"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        @{u.username}
                      </p>
                      <p className="truncate text-[11px] text-white/55">
                        {u.displayName}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-semibold ${
                        u.withdrawalsUnlocked
                          ? 'text-emerald-400'
                          : 'text-white/50'
                      }`}
                    >
                      Retraits : {u.withdrawalsUnlocked ? 'Oui' : 'Non'}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-white/8 pt-2.5 text-[11px] tabular-nums">
                    <div>
                      <span className="text-white/45">Abonnés</span>
                      <p className="mt-0.5 font-semibold text-white">
                        {u.followersCount.toLocaleString('fr-FR')}
                      </p>
                    </div>
                    <div>
                      <span className="text-white/45">Solde</span>
                      <p className="mt-0.5 font-semibold text-[#FF3D47]">
                        {formatFrancsFR(u.balanceCfa)}
                      </p>
                    </div>
                    <div>
                      <span className="text-white/45">Points Fils</span>
                      <p className="mt-0.5 font-semibold text-white">
                        {u.pointsFils.toLocaleString('fr-FR')}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'ads' && (
          <div className="space-y-5">
            {/* Create sponsored campaign form */}
            <form
              onSubmit={handleCreateCampaign}
              className="space-y-3.5 rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10"
            >
              <h2 className="font-display text-sm font-semibold text-white">
                Nouvelle campagne sponsorisée
              </h2>

              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handleChooseAdFile}
                className="hidden"
              />

              {adPreviewUrl ? (
                <div className="relative overflow-hidden rounded-xl bg-black">
                  <video
                    src={adPreviewUrl}
                    controls
                    playsInline
                    muted
                    className="max-h-56 w-full object-contain"
                  />
                  <div className="flex items-center justify-between bg-white/5 px-3 py-2 text-[11px] text-white/75">
                    <span className="tabular-nums">
                      Durée : {adDuration.toFixed(1)} s / 30 s
                    </span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="font-semibold text-[#FF3D47]"
                    >
                      Changer
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.03] text-xs font-medium text-white/75 transition-colors hover:border-[#FF3D47]/60 hover:bg-white/[0.06]"
                >
                  <Upload className="h-5 w-5 text-[#FF3D47]" />
                  <span>Choisir une vidéo (30 secondes max)</span>
                </button>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-medium text-white/60">
                  Nom de l’annonceur *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={advertiserName}
                  onChange={(e) => setAdvertiserName(e.target.value)}
                  placeholder="Ex. Boutique Étoile"
                  className="h-10 w-full rounded-xl bg-white/8 px-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-white/60">
                  <label>Légende</label>
                  <span className="tabular-nums">
                    {adCaption.length} / {MAX_CAPTION_LENGTH}
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={MAX_CAPTION_LENGTH}
                  value={adCaption}
                  onChange={(e) => setAdCaption(e.target.value)}
                  placeholder="Message court de la publicité…"
                  className="w-full resize-none rounded-xl bg-white/8 p-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-white/60">
                  Lien de destination (optionnel)
                </label>
                <input
                  type="text"
                  value={destinationUrl}
                  onChange={(e) => setDestinationUrl(e.target.value)}
                  placeholder="https://monsite.com"
                  className="h-10 w-full rounded-xl bg-white/8 px-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-white/60">
                    Date de début
                  </label>
                  <input
                    type="date"
                    required
                    value={startDateStr}
                    onChange={(e) => setStartDateStr(e.target.value)}
                    className="h-10 w-full rounded-xl bg-white/8 px-3 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-white/60">
                    Date de fin
                  </label>
                  <input
                    type="date"
                    required
                    value={endDateStr}
                    onChange={(e) => setEndDateStr(e.target.value)}
                    className="h-10 w-full rounded-xl bg-white/8 px-3 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAdActive((a) => !a)}
                className="flex w-full items-center justify-between rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-xs"
              >
                <span className="font-medium text-white/85">
                  Activer dès la création
                </span>
                <span
                  className={`flex items-center gap-1 font-semibold ${
                    adActive ? 'text-emerald-400' : 'text-white/45'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {adActive ? 'Oui' : 'Non'}
                </span>
              </button>

              {adError && (
                <p className="rounded-xl bg-[#FF3D47]/15 px-3 py-2 text-xs text-[#ff8b91]">
                  {adError}
                </p>
              )}

              {uploadingAd && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] text-white/65 tabular-nums">
                    <span>Envoi de la vidéo…</span>
                    <span>{uploadPct} %</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#FF3D47] transition-all duration-150"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={uploadingAd}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white transition-transform hover:brightness-110 active:scale-[0.98] disabled:opacity-55"
              >
                {uploadingAd ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Publication…</span>
                  </>
                ) : (
                  <span>Créer la campagne</span>
                )}
              </button>
            </form>

            {/* Existing campaigns list */}
            <div className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-white">
                Campagnes ({campaigns.length})
              </h2>

              {campaigns.length === 0 ? (
                <div className="rounded-2xl bg-[#111116] p-8 text-center text-xs text-white/55 ring-1 ring-white/10">
                  Aucune campagne publicitaire pour le moment.
                </div>
              ) : (
                campaigns.map((c) => {
                  const status = getCampaignStatus(c);
                  const isBusy = busyCampaignId === c.id;
                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl bg-[#111116] p-3 ring-1 ring-white/10"
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={c.thumbnailUrl}
                          alt={c.advertiserName}
                          referrerPolicy="no-referrer"
                          className="h-18 w-12 shrink-0 rounded-lg bg-white/5 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-semibold text-white">
                              {c.advertiserName}
                            </p>
                            <span className={`shrink-0 text-[11px] font-semibold ${status.tone}`}>
                              {status.label}
                            </span>
                          </div>
                          {c.caption && (
                            <p className="mt-0.5 truncate text-[11px] text-white/65">
                              {c.caption}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-white/50 tabular-nums">
                            {formatDateFR(c.startDate)} → {formatDateFR(c.endDate)}
                          </p>
                          <div className="mt-1.5 flex items-center gap-3 text-[11px] tabular-nums">
                            <span className="flex items-center gap-1 font-medium text-white/85">
                              <Eye className="h-3.5 w-3.5 text-[#FF3D47]" />
                              {formatCountFR(c.viewsCount)} vues
                            </span>
                            {c.destinationUrl && (
                              <a
                                href={c.destinationUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 text-white/60 hover:text-white"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Lien</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-2 border-t border-white/8 pt-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleCampaign(c)}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] text-[11px] font-semibold text-white/85 hover:bg-white/12 disabled:opacity-45"
                        >
                          <Power className="h-3.5 w-3.5" />
                          <span>{c.active ? 'Désactiver' : 'Activer'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteCampaign(c)}
                          aria-label="Supprimer cette campagne"
                          className="flex h-9 w-10 items-center justify-center rounded-xl bg-white/[0.06] text-white/60 hover:bg-[#FF3D47]/20 hover:text-[#ff7880] disabled:opacity-45"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'boosts' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
              <div className="flex items-center gap-1.5 text-xs text-white/60">
                <Rocket className="h-4 w-4 text-[#FF3D47]" />
                <span>Total encaissé</span>
              </div>
              <p className="mt-2 font-display text-3xl font-bold tracking-tight text-white tabular-nums">
                {boostsLoading ? '…' : formatFrancsFR(metrics.totalBoostRevenue)}
              </p>
              <p className="mt-1 text-[11px] text-white/55 tabular-nums">
                {boostsLoading
                  ? 'Chargement…'
                  : `${boosts.length} boost${boosts.length > 1 ? 's' : ''} acheté${boosts.length > 1 ? 's' : ''}`}
              </p>
            </div>

            {boostsError && (
              <p className="rounded-xl bg-[#FF3D47]/15 px-3.5 py-2.5 text-xs text-[#ff8b91]">
                {boostsError}
              </p>
            )}

            <h2 className="font-display text-sm font-semibold text-white">
              Historique des boosts ({boosts.length})
            </h2>

            {boostsLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-white/60">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Chargement des boosts…</span>
              </div>
            ) : boosts.length === 0 ? (
              <div className="rounded-2xl bg-[#111116] p-8 text-center text-xs text-white/55 ring-1 ring-white/10">
                Aucun boost acheté pour le moment.
              </div>
            ) : (
              <div className="space-y-3">
                {boosts.map((b) => {
                  const isCurrentlyActive = b.endsAt.getTime() > Date.now();
                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl bg-[#111116] p-3 ring-1 ring-white/10"
                    >
                      <div className="flex items-start gap-3">
                        {b.videoThumbnailUrl ? (
                          <img
                            src={b.videoThumbnailUrl}
                            alt={b.videoCaption || 'Vidéo boostée'}
                            referrerPolicy="no-referrer"
                            className="h-16 w-12 shrink-0 rounded-lg bg-white/5 object-cover"
                          />
                        ) : (
                          <div className="flex h-16 w-12 shrink-0 items-center justify-center rounded-lg bg-white/8 text-white/45">
                            <Rocket className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-semibold text-white">
                              @{b.username}
                            </p>
                            <span className="shrink-0 text-xs font-bold text-[#FF3D47] tabular-nums">
                              {formatFrancsFR(b.amountCfa)}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-white/70">
                            {b.videoCaption || 'Sans légende'}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/55">
                            <span className="font-medium text-white/80">
                              {b.planLabel}
                            </span>
                            <span>·</span>
                            <span
                              className={
                                isCurrentlyActive
                                  ? 'font-medium text-emerald-400'
                                  : 'text-white/45'
                              }
                            >
                              {isCurrentlyActive ? 'En cours' : 'Terminé'}
                            </span>
                            <span>·</span>
                            <span>Payé</span>
                          </div>
                          <p className="mt-1 text-[10px] text-white/45 tabular-nums">
                            {formatDateFR(b.startsAt)} → {formatDateFR(b.endsAt)}
                            {b.purchasedAt ? ` · Acheté le ${formatDateFR(b.purchasedAt)}` : ''}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'withdrawals' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
                <div className="flex items-center gap-1.5 text-xs text-white/60">
                  <Clock className="h-3.5 w-3.5 text-amber-300" />
                  <span>En attente</span>
                </div>
                <p className="mt-2 font-display text-xl font-bold text-amber-300 tabular-nums">
                  {withdrawalsLoading
                    ? '…'
                    : formatFrancsFR(metrics.totalPendingWithdrawals)}
                </p>
                <p className="mt-0.5 text-[10px] text-white/45 tabular-nums">
                  {metrics.pendingWithdrawalsCount} demande
                  {metrics.pendingWithdrawalsCount > 1 ? 's' : ''}
                </p>
              </div>
              <div className="rounded-2xl bg-[#111116] p-4 ring-1 ring-white/10">
                <div className="flex items-center gap-1.5 text-xs text-white/60">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Déjà payé</span>
                </div>
                <p className="mt-2 font-display text-xl font-bold text-emerald-400 tabular-nums">
                  {withdrawalsLoading
                    ? '…'
                    : formatFrancsFR(metrics.totalPaidWithdrawals)}
                </p>
              </div>
            </div>

            {withdrawalsError && (
              <p className="rounded-xl bg-[#FF3D47]/15 px-3.5 py-2.5 text-xs text-[#ff8b91]">
                {withdrawalsError}
              </p>
            )}

            <h2 className="font-display text-sm font-semibold text-white">
              Demandes de retrait ({withdrawals.length})
            </h2>

            {withdrawalsLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-white/60">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Chargement des retraits…</span>
              </div>
            ) : withdrawals.length === 0 ? (
              <div className="rounded-2xl bg-[#111116] p-8 text-center text-xs text-white/55 ring-1 ring-white/10">
                Aucune demande de retrait pour le moment.
              </div>
            ) : (
              <div className="space-y-3">
                {withdrawals.map((w) => {
                  const u = usersById.get(w.userId);
                  return (
                    <div
                      key={w.id}
                      className="rounded-2xl bg-[#111116] p-3.5 ring-1 ring-white/10"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            @{w.username}
                          </p>
                          <p className="mt-0.5 text-[11px] text-white/50 tabular-nums">
                            {formatDateFR(w.createdAt)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-display text-base font-bold text-[#FF3D47] tabular-nums">
                            {formatFrancsFR(w.amountCfa)}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                              w.status === 'paid'
                                ? 'text-emerald-400'
                                : w.status === 'rejected'
                                  ? 'text-[#ff7880]'
                                  : 'text-amber-300'
                            }`}
                          >
                            {w.status === 'paid' ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                Payé
                              </>
                            ) : w.status === 'rejected' ? (
                              <>
                                <XCircle className="h-3 w-3" />
                                Refusé
                              </>
                            ) : (
                              <>
                                <Clock className="h-3 w-3" />
                                En attente
                              </>
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl bg-white/[0.04] p-2.5 text-[11px]">
                        <div>
                          <span className="text-white/45">Opérateur & numéro</span>
                          <p className="mt-0.5 font-semibold text-white tabular-nums">
                            {w.operator} · {w.phoneNumber}
                          </p>
                        </div>
                        <div>
                          <span className="text-white/45">Titulaire</span>
                          <p className="mt-0.5 truncate font-semibold text-white">
                            {w.accountHolderName}
                          </p>
                        </div>
                        <div>
                          <span className="text-white/45">Solde actuel</span>
                          <p className="mt-0.5 font-semibold text-white tabular-nums">
                            {u ? formatFrancsFR(u.balanceCfa) : '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-white/45">Abonnés</span>
                          <p className="mt-0.5 font-semibold text-white tabular-nums">
                            {u ? u.followersCount.toLocaleString('fr-FR') : '—'}
                          </p>
                        </div>
                      </div>

                      {w.status === 'paid' && w.transferReference && (
                        <p className="mt-2 text-[11px] text-emerald-300">
                          Référence : {w.transferReference}
                        </p>
                      )}
                      {w.status === 'rejected' && w.rejectionReason && (
                        <p className="mt-2 rounded-lg bg-[#FF3D47]/12 px-2.5 py-1.5 text-[11px] text-[#ff9da2]">
                          Motif : {w.rejectionReason}
                        </p>
                      )}

                      {w.status === 'pending' && (
                        <div className="mt-3 flex gap-2 border-t border-white/8 pt-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(w);
                              setPayReference('');
                              setWithdrawalModalError(null);
                            }}
                            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 text-[11px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/30"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Marquer payé</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(w);
                              setRejectReason('');
                              setWithdrawalModalError(null);
                            }}
                            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FF3D47]/20 text-[11px] font-semibold text-[#ff8b91] transition-colors hover:bg-[#FF3D47]/30"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Refuser</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 7. SIGNALEMENTS */}
        {tab === 'reports' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#111116] p-3.5 ring-1 ring-white/8">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  <span>À traiter</span>
                </div>
                <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-white">
                  {formatCountFR(metrics.pendingReportsCount)}
                </p>
              </div>
              <div className="rounded-2xl bg-[#111116] p-3.5 ring-1 ring-white/8">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/60">
                  <Flag className="h-3.5 w-3.5" />
                  <span>Total signalements</span>
                </div>
                <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-white">
                  {formatCountFR(reports.length)}
                </p>
              </div>
            </div>

            {reportsLoading ? (
              <div className="flex items-center justify-center py-12 text-white/60">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : reportsError ? (
              <p className="rounded-xl bg-[#FF3D47]/15 p-3 text-xs text-[#ff8b91]">
                {reportsError}
              </p>
            ) : reports.length === 0 ? (
              <div className="rounded-2xl bg-[#111116] px-4 py-10 text-center ring-1 ring-white/8">
                <Flag className="mx-auto h-6 w-6 text-white/30" />
                <p className="mt-2 text-xs text-white/60">
                  Aucun signalement pour le moment.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((report) => {
                  const typeLabel =
                    report.targetType === 'comment'
                      ? 'Commentaire'
                      : report.targetType === 'user'
                        ? 'Utilisateur'
                        : 'Vidéo';
                  const statusMeta =
                    report.status === 'removed'
                      ? { label: 'Traité - contenu supprimé', cls: 'bg-[#FF3D47]/18 text-[#ff8b91]' }
                      : report.status === 'ignored'
                        ? { label: 'Ignoré', cls: 'bg-white/10 text-white/60' }
                        : { label: 'À traiter', cls: 'bg-amber-500/18 text-amber-300' };
                  const isBusy = busyReportId === report.id;

                  return (
                    <div
                      key={report.id}
                      className={`rounded-2xl bg-[#111116] p-3.5 ring-1 ${
                        report.status === 'pending'
                          ? 'ring-amber-400/35'
                          : 'ring-white/8 opacity-80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/85">
                            {typeLabel}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${statusMeta.cls}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10px] text-white/45">
                          {formatDateFR(report.createdAt)}
                        </span>
                      </div>

                      <div className="mt-3 flex gap-3">
                        {report.contentThumbnailUrl ? (
                          <img
                            src={report.contentThumbnailUrl}
                            alt="Aperçu du contenu signalé"
                            className="h-16 w-12 shrink-0 rounded-lg bg-black object-cover ring-1 ring-white/10"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/6 text-white/35 ring-1 ring-white/10">
                            <Flag className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-semibold text-white">
                            Motif : {report.reasonLabel}
                          </p>
                          {report.contentAuthorUsername && (
                            <p className="text-[11px] text-white/65 truncate">
                              Auteur :{' '}
                              <span className="font-medium text-white">
                                @{report.contentAuthorUsername}
                              </span>
                            </p>
                          )}
                          {report.contentPreview && (
                            <p className="line-clamp-2 rounded-lg bg-white/5 px-2 py-1 text-[11px] text-white/75">
                              {report.contentPreview}
                            </p>
                          )}
                          {report.details && (
                            <p className="text-[11px] italic text-white/55">
                              « {report.details} »
                            </p>
                          )}
                          <p className="text-[10px] text-white/45">
                            Signalé par @{report.reporterUsername || 'inconnu'}
                          </p>
                        </div>
                      </div>

                      {report.status === 'pending' && (
                        <div className="mt-3 flex gap-2 border-t border-white/8 pt-2.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRemoveReport(report)}
                            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FF3D47]/20 text-[11px] font-semibold text-[#ff8b91] transition-colors hover:bg-[#FF3D47]/30 disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Supprimer le contenu</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleIgnoreReport(report)}
                            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/10 text-[11px] font-semibold text-white/85 transition-colors hover:bg-white/16 disabled:opacity-45"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>{isBusy ? 'Traitement…' : 'Ignorer'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* In-app delete video confirmation dialog */}
      {confirmDeleteVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer la suppression"
          onClick={() => setConfirmDeleteVideo(null)}
        >
          <div
            className="w-full max-w-[320px] rounded-2xl bg-[#16161e] p-5 text-white ring-1 ring-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-base font-semibold">
                Supprimer cette vidéo ?
              </h3>
              <button
                type="button"
                onClick={() => setConfirmDeleteVideo(null)}
                aria-label="Annuler"
                className="text-white/55 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              Elle sera immédiatement retirée du fil Accueil et du profil de{' '}
              <span className="font-semibold text-white">
                {confirmDeleteVideo.username}
              </span>
              .
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteVideo(null)}
                className="h-10 flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={Boolean(deletingVideoId)}
                onClick={() => void handleConfirmDeleteVideo()}
                className="h-10 flex-1 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white disabled:opacity-50"
              >
                {deletingVideoId ? 'Suppression…' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app delete campaign confirmation dialog */}
      {confirmDeleteCampaign && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer la suppression de la campagne"
          onClick={() => setConfirmDeleteCampaign(null)}
        >
          <div
            className="w-full max-w-[320px] rounded-2xl bg-[#16161e] p-5 text-white ring-1 ring-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-semibold">
              Supprimer cette campagne ?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              La publicité de{' '}
              <span className="font-semibold text-white">
                {confirmDeleteCampaign.advertiserName}
              </span>{' '}
              ne sera plus diffusée dans le fil.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteCampaign(null)}
                className="h-10 flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={Boolean(busyCampaignId)}
                onClick={() => void handleConfirmDeleteCampaign()}
                className="h-10 flex-1 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white disabled:opacity-50"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app Mark Withdrawal Paid confirmation modal */}
      {payTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer le paiement du retrait"
          onClick={() => !withdrawalActionBusy && setPayTarget(null)}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl bg-[#16161e] p-5 text-white ring-1 ring-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-semibold">
              Marquer ce retrait comme payé
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/65">
              Transfert de{' '}
              <span className="font-semibold text-white tabular-nums">
                {formatFrancsFR(payTarget.amountCfa)}
              </span>{' '}
              à <span className="font-semibold text-white">@{payTarget.username}</span>{' '}
              ({payTarget.operator} · {payTarget.phoneNumber}).
            </p>
            <label
              htmlFor="admin-pay-ref"
              className="mt-4 block text-[11px] font-medium text-white/70"
            >
              Référence du transfert *
            </label>
            <input
              id="admin-pay-ref"
              type="text"
              maxLength={100}
              value={payReference}
              onChange={(e) => {
                setPayReference(e.target.value);
                setWithdrawalModalError(null);
              }}
              placeholder="Ex. MTN-20261226-98431"
              className="mt-1 h-10 w-full rounded-xl bg-white/8 px-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
            {withdrawalModalError && (
              <p className="mt-2 text-xs text-[#ff8b91]">
                {withdrawalModalError}
              </p>
            )}
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                disabled={withdrawalActionBusy}
                onClick={() => setPayTarget(null)}
                className="h-10 flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white disabled:opacity-40"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={withdrawalActionBusy}
                onClick={() => void handleConfirmPayWithdrawal()}
                className="h-10 flex-1 rounded-xl bg-emerald-500 text-xs font-semibold text-white disabled:opacity-50"
              >
                {withdrawalActionBusy ? 'Validation…' : 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app Reject Withdrawal confirmation modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Refuser la demande de retrait"
          onClick={() => !withdrawalActionBusy && setRejectTarget(null)}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl bg-[#16161e] p-5 text-white ring-1 ring-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-semibold">
              Refuser ce retrait
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/65">
              Le montant réservé de{' '}
              <span className="font-semibold text-white tabular-nums">
                {formatFrancsFR(rejectTarget.amountCfa)}
              </span>{' '}
              sera automatiquement restitué au solde de{' '}
              <span className="font-semibold text-white">
                @{rejectTarget.username}
              </span>
              .
            </p>
            <label
              htmlFor="admin-reject-reason"
              className="mt-4 block text-[11px] font-medium text-white/70"
            >
              Motif du refus *
            </label>
            <textarea
              id="admin-reject-reason"
              rows={3}
              maxLength={300}
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                setWithdrawalModalError(null);
              }}
              placeholder="Ex. Numéro Mobile Money incorrect ou nom ne correspondant pas"
              className="mt-1 w-full resize-none rounded-xl bg-white/8 p-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
            />
            {withdrawalModalError && (
              <p className="mt-2 text-xs text-[#ff8b91]">
                {withdrawalModalError}
              </p>
            )}
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                disabled={withdrawalActionBusy}
                onClick={() => setRejectTarget(null)}
                className="h-10 flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white disabled:opacity-40"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={withdrawalActionBusy}
                onClick={() => void handleConfirmRejectWithdrawal()}
                className="h-10 flex-1 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white disabled:opacity-50"
              >
                {withdrawalActionBusy ? 'Envoi…' : 'Refuser'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app delete reported content confirmation modal */}
      {confirmRemoveReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer la suppression du contenu signalé"
          onClick={() => !busyReportId && setConfirmRemoveReport(null)}
        >
          <div
            className="w-full max-w-[330px] rounded-2xl bg-[#16161e] p-5 text-white ring-1 ring-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-semibold">
              Supprimer ce contenu ?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              {confirmRemoveReport.targetType === 'user'
                ? `Toutes les vidéos publiées par @${confirmRemoveReport.contentAuthorUsername || 'cet utilisateur'} seront retirées du fil et le signalement sera marqué comme traité.`
                : confirmRemoveReport.targetType === 'comment'
                  ? 'Ce commentaire sera définitivement supprimé et le signalement sera clôturé.'
                  : 'Cette vidéo sera définitivement retirée du fil et du profil de son auteur, et le signalement sera clôturé.'}
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={Boolean(busyReportId)}
                onClick={() => setConfirmRemoveReport(null)}
                className="h-10 flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white disabled:opacity-40"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={Boolean(busyReportId)}
                onClick={() => void handleConfirmRemoveReportedContent()}
                className="h-10 flex-1 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white disabled:opacity-50"
              >
                {busyReportId ? 'Suppression…' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
