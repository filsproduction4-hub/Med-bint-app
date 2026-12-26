import {
  Bookmark,
  ChevronRight,
  Coins,
  Film,
  Heart,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  Play,
  Rocket,
  Search,
  Settings,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { UserProfile, VideoItem } from '../types';
import { formatCountFR } from '../utils/format';
import { formatFrancsFR } from '../utils/monetization';
import { MedBintLogo } from './MedBintLogo';
import { PWAInstallPrompt } from './PWAInstallPrompt';

interface DiscoverViewProps {
  videos: VideoItem[];
  onSelectVideo: (videoId: string) => void;
}

export function DiscoverView({ videos, onSelectVideo }: DiscoverViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@+/, '');
    const realVideos = videos.filter((v) => v.isPublished && !v.isSponsored);
    const matching = q
      ? realVideos.filter(
          (v) =>
            v.caption.toLowerCase().includes(q) ||
            v.username.toLowerCase().includes(q) ||
            v.displayName.toLowerCase().includes(q) ||
            v.tags.toLowerCase().includes(q)
        )
      : realVideos;
    return [...matching].sort((a, b) => {
      const viewsDiff = (b.viewsCount ?? 0) - (a.viewsCount ?? 0);
      if (viewsDiff !== 0) return viewsDiff;
      return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);
    });
  }, [videos, query]);

  return (
    <div className="absolute inset-0 z-[35] flex flex-col bg-[#050507] pt-safe pb-20">
      <div className="px-4 pt-2 pb-3">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
          Découvrir
        </h1>
        <p className="mt-0.5 text-xs text-white/55">
          Les vidéos les plus vues sur Med-bint
        </p>

        {/* Search input */}
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un utilisateur ou une légende…"
            className="h-11 w-full rounded-2xl bg-white/8 pr-9 pl-10 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#FF3D47]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Effacer la recherche"
              className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Vertical 2-column grid sorted by most viewed */}
      <div className="flex-1 overflow-y-auto px-4 pb-6 no-scrollbar">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <MedBintLogo size="sm" />
            <p className="mt-4 text-sm font-medium text-white/85">
              {query.trim()
                ? 'Aucune vidéo trouvée pour cette recherche'
                : 'Aucune vidéo publiée pour le moment'}
            </p>
            <p className="mt-1 max-w-[250px] text-xs text-white/50">
              {query.trim()
                ? 'Essaie un autre nom d’utilisateur ou un autre mot-clé.'
                : 'Reviens très vite ou publie la première vidéo.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {filtered.map((video) => {
              const views = Math.max(0, video.viewsCount ?? 0);
              return (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => onSelectVideo(video.id)}
                  className="group relative aspect-[9/14] w-full overflow-hidden rounded-2xl bg-[#111116] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47] active:scale-[0.98] transition-transform"
                >
                  <img
                    src={video.posterUrl}
                    alt={video.caption || video.username}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/15 to-transparent" />
                  <div className="absolute inset-x-3 bottom-3">
                    <p className="text-xs font-semibold text-white truncate">
                      {video.username}
                    </p>
                    {video.caption && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/80">
                        {video.caption}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-white/75 tabular-nums">
                      <Play className="h-3 w-3 fill-white text-white" />
                      <span>
                        {formatCountFR(views)} {views > 1 ? 'vues' : 'vue'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function GoogleButtonGlyph() {
  return (
    <svg aria-hidden="true" className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

interface ProfileViewProps {
  isAuthenticated: boolean;
  profile: UserProfile | null;
  profileLoading: boolean;
  videos: VideoItem[];
  likedIds: Set<string>;
  bookmarkedIds: Set<string>;
  onSelectVideo: (videoId: string) => void;
  onGoogleLogin: () => Promise<void>;
  onOpenEmailAuth: () => void;
  onEditProfile: () => void;
  onOpenWallet: () => void;
  onBoostVideo?: (videoId: string) => void;
  onOpenSettings?: () => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
  onSignOut: () => Promise<void>;
}

export function ProfileView({
  isAuthenticated,
  profile,
  profileLoading,
  videos,
  likedIds,
  bookmarkedIds,
  onSelectVideo,
  onGoogleLogin,
  onOpenEmailAuth,
  onEditProfile,
  onOpenWallet,
  onBoostVideo,
  onOpenSettings,
  isAdmin = false,
  onOpenAdmin,
  onSignOut,
}: ProfileViewProps) {
  const [subTab, setSubTab] = useState<'videos' | 'liked' | 'bookmarks'>(
    'videos'
  );
  const [googleBusy, setGoogleBusy] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);

  const myVideos = useMemo(() => {
    if (!profile?.uid) return [];
    return videos.filter((v) => v.isPublished && v.authorId === profile.uid);
  }, [videos, profile?.uid]);
  const likedVideos = videos.filter((v) => likedIds.has(v.id));
  const savedVideos = videos.filter((v) => bookmarkedIds.has(v.id));
  const displayed =
    subTab === 'videos'
      ? myVideos
      : subTab === 'liked'
        ? likedVideos
        : savedVideos;

  // Signed-out invitation view
  if (!isAuthenticated) {
    const handleGoogle = async () => {
      setGoogleBusy(true);
      try {
        await onGoogleLogin();
      } finally {
        setGoogleBusy(false);
      }
    };

    return (
      <div className="absolute inset-0 z-[35] flex flex-col bg-[#050507] pt-safe pb-20">
        <div className="px-5 pt-3 pb-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Profil
          </h1>
          <p className="mt-0.5 text-xs text-white/55">
            Med-bint · par Filsproduction
          </p>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <MedBintLogo size="lg" />

          <h2 className="mt-6 font-display text-xl font-semibold tracking-tight text-white">
            Connecte-toi à ton compte
          </h2>
          <p className="mt-2 max-w-[290px] text-sm leading-relaxed text-white/62">
            Crée ton profil Med-bint pour aimer, t’abonner, enregistrer tes
            favoris et suivre tes gains et Points Fils.
          </p>

          <div className="mt-7 flex w-full max-w-[320px] flex-col gap-3">
            <button
              type="button"
              disabled={googleBusy}
              onClick={handleGoogle}
              className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl bg-white px-4 text-sm font-semibold text-[#0b0b0f] transition-transform hover:brightness-95 active:scale-[0.98] disabled:opacity-60"
            >
              {googleBusy ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#0b0b0f]" />
              ) : (
                <GoogleButtonGlyph />
              )}
              <span>Continuer avec Google</span>
            </button>

            <button
              type="button"
              disabled={googleBusy}
              onClick={onOpenEmailAuth}
              className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/14 transition-colors hover:bg-white/16 active:scale-[0.98]"
            >
              <Mail className="h-5 w-5" />
              <span>Continuer avec un e-mail</span>
            </button>

            <PWAInstallPrompt />
          </div>
        </div>
      </div>
    );
  }

  const displayInitials = (
    profile?.displayName ||
    profile?.username ||
    'MB'
  )
    .slice(0, 2)
    .toUpperCase();

  const followingTotal = Math.max(0, profile?.followingCount ?? 0);
  const followersTotal = Math.max(0, profile?.followersCount ?? 0);
  const likesReceivedTotal = profile?.likesReceived ?? 0;
  const balanceCfa = profile?.balanceCfa ?? 0;
  const pointsFils = profile?.pointsFils ?? 0;

  return (
    <div className="absolute inset-0 z-[35] flex flex-col bg-[#050507] pt-safe pb-20">
      <div className="relative flex-1 overflow-y-auto no-scrollbar">
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Réglages du compte"
            className="absolute top-3 right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white/85 ring-1 ring-white/10 transition-colors hover:bg-white/14 hover:text-white active:scale-92"
          >
            <Settings className="h-5 w-5" />
          </button>
        )}
        <div className="flex flex-col items-center px-5 pt-5 pb-5 text-center">
          {/* Avatar */}
          {profile?.photoURL && !avatarBroken ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarBroken(true)}
              className="h-20 w-20 rounded-full object-cover ring-2 ring-white/20"
            />
          ) : (
            <div
              className="flex h-20 w-20 items-center justify-center rounded-full font-display text-2xl font-bold text-white shadow-[0_8px_28px_rgba(255,61,71,0.28)]"
              style={{
                background: 'linear-gradient(135deg, #FF3D47 0%, #8f1a24 100%)',
              }}
            >
              {displayInitials}
            </div>
          )}

          {profileLoading && !profile ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-white/60">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Chargement du profil…</span>
            </div>
          ) : (
            <>
              <h1 className="mt-3 font-display text-xl font-semibold tracking-tight text-white">
                {profile?.displayName || 'Membre Med-bint'}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-white/60">
                @{profile?.username || 'membre'}
              </p>

              <p className="mt-2.5 max-w-[300px] text-xs leading-relaxed text-white/75">
                {profile?.bio
                  ? profile.bio
                  : 'Aucune bio pour le moment. Appuie sur Modifier le profil pour te présenter.'}
              </p>
            </>
          )}

          {/* Profile counters: Vidéos / Abonnements / Abonnés / J'aime reçus */}
          <div className="mt-5 grid w-full max-w-[360px] grid-cols-4 divide-x divide-white/10">
            <div className="flex flex-col items-center px-1">
              <span className="font-display text-lg font-semibold text-white tabular-nums">
                {formatCountFR(myVideos.length)}
              </span>
              <span className="mt-0.5 text-[11px] text-white/55 whitespace-nowrap">
                Vidéos
              </span>
            </div>
            <div className="flex flex-col items-center px-1">
              <span className="font-display text-lg font-semibold text-white tabular-nums">
                {formatCountFR(followingTotal)}
              </span>
              <span className="mt-0.5 text-[11px] text-white/55 whitespace-nowrap">
                Abonnements
              </span>
            </div>
            <div className="flex flex-col items-center px-1">
              <span className="font-display text-lg font-semibold text-white tabular-nums">
                {formatCountFR(followersTotal)}
              </span>
              <span className="mt-0.5 text-[11px] text-white/55 whitespace-nowrap">
                Abonnés
              </span>
            </div>
            <div className="flex flex-col items-center px-1">
              <span className="font-display text-lg font-semibold text-white tabular-nums">
                {formatCountFR(likesReceivedTotal)}
              </span>
              <span className="mt-0.5 text-[11px] text-white/55 whitespace-nowrap">
                J’aime
              </span>
            </div>
          </div>

          {followersTotal === 0 && (
            <p className="mt-2.5 text-[11px] text-white/50">
              Aucun abonné pour le moment
            </p>
          )}

          {/* Wallet / Points cards */}
          <div className="mt-5 w-full max-w-[360px] rounded-2xl bg-[#111116] p-3.5 text-left ring-1 ring-white/10">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenWallet}
                aria-label="Ouvrir le portefeuille"
                className="group rounded-xl bg-white/[0.04] px-3.5 py-3 text-left ring-1 ring-white/5 transition-colors hover:bg-white/[0.08] hover:ring-[#FF3D47]/40 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47]"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-white/60">
                  <span className="flex items-center gap-1.5">
                    <Coins className="h-3.5 w-3.5 text-[#FF3D47]" />
                    <span>Gains</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-white/40 transition-transform group-hover:translate-x-0.5 group-hover:text-white/80" />
                </div>
                <p className="mt-1.5 font-display text-lg font-semibold tracking-tight text-white tabular-nums">
                  {formatFrancsFR(balanceCfa)}
                </p>
                {balanceCfa === 0 && (
                  <p className="mt-0.5 text-[10px] text-white/45">
                    Aucun gain pour le moment
                  </p>
                )}
              </button>

              <div className="rounded-xl bg-white/[0.04] px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/60">
                  <Sparkles className="h-3.5 w-3.5 text-[#FF3D47]" />
                  <span>Points Fils</span>
                </div>
                <p className="mt-1.5 font-display text-lg font-semibold tracking-tight text-white tabular-nums">
                  {pointsFils.toLocaleString('fr-FR')}
                </p>
              </div>
            </div>
            <p className="mt-2.5 text-center text-[11px] text-white/55">
              Bientôt utilisables dans l’application Filsproduction
            </p>
          </div>

          {/* Actions: Modifier le profil & Se déconnecter */}
          <div className="mt-4 flex w-full max-w-[360px] gap-2.5">
            <button
              type="button"
              onClick={onEditProfile}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white ring-1 ring-white/12 transition-colors hover:bg-white/16 active:scale-[0.98]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Modifier le profil</span>
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-4 text-xs font-semibold text-white/75 ring-1 ring-white/10 transition-colors hover:bg-[#FF3D47]/15 hover:text-[#ff8b91] active:scale-[0.98]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Se déconnecter</span>
            </button>
          </div>

          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mt-2.5 flex h-11 w-full max-w-[360px] items-center justify-center gap-2 rounded-xl bg-[#FF3D47]/16 px-4 text-xs font-semibold text-[#ff9399] ring-1 ring-[#FF3D47]/40 transition-colors hover:bg-[#FF3D47]/25 hover:text-white active:scale-[0.98]"
            >
              <Shield className="h-4 w-4" />
              <span>Admin</span>
            </button>
          )}

          <div className="mt-2.5 w-full max-w-[360px]">
            <PWAInstallPrompt />
          </div>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 border-y border-white/10">
          <button
            type="button"
            onClick={() => setSubTab('videos')}
            className={`relative flex h-12 items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
              subTab === 'videos'
                ? 'text-white'
                : 'text-white/55 hover:text-white/85'
            }`}
          >
            <Film className="h-4 w-4" />
            <span>Vidéos</span>
            {subTab === 'videos' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-4 bottom-0 h-[2.5px] rounded-full bg-brand-gradient"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('liked')}
            className={`relative flex h-12 items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
              subTab === 'liked'
                ? 'text-white'
                : 'text-white/55 hover:text-white/85'
            }`}
          >
            <Heart className="h-4 w-4" />
            <span>J’aime</span>
            {subTab === 'liked' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-4 bottom-0 h-[2.5px] rounded-full bg-brand-gradient"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bookmarks')}
            className={`relative flex h-12 items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
              subTab === 'bookmarks'
                ? 'text-white'
                : 'text-white/55 hover:text-white/85'
            }`}
          >
            <Bookmark className="h-4 w-4" />
            <span>Favoris</span>
            {subTab === 'bookmarks' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-4 bottom-0 h-[2.5px] rounded-full bg-brand-gradient"
              />
            )}
          </button>
        </div>

        {/* Saved / published grid */}
        <div className="px-4 py-4">
          {displayed.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <MedBintLogo size="sm" showSignature={false} />
              <p className="mt-3 text-sm font-medium text-white/85">
                {subTab === 'videos'
                  ? 'Aucune vidéo publiée'
                  : subTab === 'liked'
                    ? 'Aucune vidéo aimée pour le moment'
                    : 'Aucun favori pour le moment'}
              </p>
              <p className="mx-auto mt-1.5 max-w-[260px] text-xs leading-relaxed text-white/55">
                {subTab === 'videos'
                  ? 'Appuie sur le bouton + en bas pour publier ta première vidéo (30 secondes max).'
                  : subTab === 'liked'
                    ? 'Double-tappe sur une vidéo du fil ou ouvre le cercle d’actions.'
                    : 'Ouvre le cercle d’actions d’une vidéo pour l’ajouter à tes favoris.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {displayed.map((v) => {
                const isOwnPublishedTile =
                  subTab === 'videos' && v.isPublished && Boolean(onBoostVideo);
                const isBoosted = Boolean(
                  v.boostedUntil && v.boostedUntil.getTime() > Date.now()
                );
                return (
                  <div
                    key={v.id}
                    className="relative aspect-[9/14] overflow-hidden rounded-xl bg-[#111116]"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectVideo(v.id)}
                      className="block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47]"
                    >
                      <img
                        src={v.posterUrl}
                        alt={v.caption}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <span
                        className={`absolute left-1.5 flex items-center gap-1 text-[10px] font-medium text-white tabular-nums ${
                          isOwnPublishedTile ? 'bottom-8' : 'bottom-1.5'
                        }`}
                      >
                        <Play className="h-2.5 w-2.5 fill-white" />
                        {subTab === 'videos'
                          ? formatCountFR(v.viewsCount ?? 0)
                          : formatCountFR(v.likes)}
                      </span>
                    </button>

                    {isBoosted && (
                      <span className="pointer-events-none absolute top-1.5 left-1.5 rounded bg-[#FF3D47]/90 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                        Boosté
                      </span>
                    )}

                    {isOwnPublishedTile && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onBoostVideo?.(v.id);
                        }}
                        className="absolute inset-x-1.5 bottom-1.5 flex h-6 items-center justify-center gap-1 rounded-lg bg-brand-gradient text-[10px] font-semibold text-white shadow-md transition-transform hover:brightness-110 active:scale-95"
                      >
                        <Rocket className="h-2.5 w-2.5" />
                        <span>Booster</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <p className="pb-6 pt-2 text-center text-[11px] font-medium text-white/35">
          Med-bint · par Filsproduction
        </p>
      </div>
    </div>
  );
}
