import {
  ArrowLeft,
  Ban,
  Check,
  Flag,
  Loader2,
  MessageSquare,
  Play,
  UserPlus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchUserProfile } from '../services/userService';
import type { UserProfile, VideoItem } from '../types';
import { formatCountFR } from '../utils/format';
import { MedBintLogo } from './MedBintLogo';

export interface PublicProfileTarget {
  userId: string;
  username: string;
  displayName: string;
  photoURL?: string;
}

interface PublicProfileModalProps {
  target: PublicProfileTarget | null;
  videos: VideoItem[];
  isBlocked: boolean;
  isSubscribed: boolean;
  onClose: () => void;
  onSelectVideo: (videoId: string) => void;
  onToggleSubscribe: () => void;
  onMessageUser?: (profileInfo: PublicProfileTarget) => void;
  onReportUser: (profileInfo: PublicProfileTarget & { bio?: string }) => void;
  onConfirmBlock: (profileInfo: PublicProfileTarget) => Promise<void>;
  onUnblock: (userId: string) => Promise<void>;
}

export function PublicProfileModal({
  target,
  videos,
  isBlocked,
  isSubscribed,
  onClose,
  onSelectVideo,
  onToggleSubscribe,
  onMessageUser,
  onReportUser,
  onConfirmBlock,
  onUnblock,
}: PublicProfileModalProps) {
  const [loadedProfile, setLoadedProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);

  useEffect(() => {
    if (!target) {
      setLoadedProfile(null);
      setConfirmBlockOpen(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchUserProfile(target.userId)
      .then((p) => {
        if (active) setLoadedProfile(p);
      })
      .catch(() => {
        if (active) setLoadedProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target]);

  useEffect(() => {
    if (!target) return;
    let active = true;
    fetchUserProfile(target.userId)
      .then((p) => {
        if (active && p) setLoadedProfile(p);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [target, isSubscribed]);

  if (!target) return null;

  const displayName = loadedProfile?.displayName || target.displayName || target.username;
  const username = (loadedProfile?.username || target.username).replace(/^@+/, '');
  const photoURL = loadedProfile?.photoURL || target.photoURL || '';
  const bio = loadedProfile?.bio || '';
  const authorVideos = videos.filter(
    (v) => v.isPublished && v.authorId === target.userId
  );

  const handleConfirmBlock = async () => {
    setBlockBusy(true);
    try {
      await onConfirmBlock({
        userId: target.userId,
        username,
        displayName,
        photoURL,
      });
      setConfirmBlockOpen(false);
    } finally {
      setBlockBusy(false);
    }
  };

  const handleUnblock = async () => {
    setBlockBusy(true);
    try {
      await onUnblock(target.userId);
    } finally {
      setBlockBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050507] text-white pt-safe pb-20 md:absolute"
      role="dialog"
      aria-modal="true"
      aria-label={`Profil de @${username}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Retour"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white hover:bg-white/14 active:scale-92"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="font-display text-sm font-semibold text-white truncate px-2">
          @{username}
        </span>
        <button
          type="button"
          onClick={() =>
            onReportUser({
              userId: target.userId,
              username,
              displayName,
              photoURL,
              bio,
            })
          }
          aria-label="Signaler cet utilisateur"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/8 text-white/75 hover:bg-[#FF3D47]/20 hover:text-[#ff8b91]"
        >
          <Flag className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="flex flex-col items-center px-5 pt-5 pb-5 text-center">
          {photoURL ? (
            <img
              src={photoURL}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-full object-cover ring-2 ring-white/20"
            />
          ) : (
            <div
              className="flex h-20 w-20 items-center justify-center rounded-full font-display text-2xl font-bold text-white"
              style={{
                background: 'linear-gradient(135deg, #FF3D47 0%, #8f1a24 100%)',
              }}
            >
              {username.slice(0, 2).toUpperCase()}
            </div>
          )}

          <h1 className="mt-3 font-display text-xl font-semibold text-white">
            {displayName}
          </h1>
          <p className="mt-0.5 text-xs text-white/55">@{username}</p>
          {loading ? (
            <Loader2 className="mt-3 h-4 w-4 animate-spin text-white/45" />
          ) : bio ? (
            <p className="mt-2.5 max-w-[300px] text-xs leading-relaxed text-white/75">
              {bio}
            </p>
          ) : null}

          <div className="mt-5 grid w-full max-w-[300px] grid-cols-3 divide-x divide-white/10">
            <div className="flex flex-col items-center">
              <span className="font-display text-lg font-semibold tabular-nums">
                {formatCountFR(authorVideos.length)}
              </span>
              <span className="text-[11px] text-white/55">Vidéos</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-display text-lg font-semibold tabular-nums">
                {formatCountFR(loadedProfile?.followersCount ?? 0)}
              </span>
              <span className="text-[11px] text-white/55">Abonnés</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-display text-lg font-semibold tabular-nums">
                {formatCountFR(loadedProfile?.likesReceived ?? 0)}
              </span>
              <span className="text-[11px] text-white/55">J’aime</span>
            </div>
          </div>

          {!loading && (loadedProfile?.followersCount ?? 0) === 0 && (
            <p className="mt-2 text-[11px] text-white/50">
              Aucun abonné pour le moment
            </p>
          )}

          <div className="mt-5 flex w-full max-w-[340px] gap-2">
            {!isBlocked && (
              <button
                type="button"
                onClick={onToggleSubscribe}
                className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  isSubscribed
                    ? 'bg-white/14 text-white'
                    : 'bg-[#FF3D47] text-white'
                }`}
              >
                {isSubscribed ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Abonné</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>S’abonner</span>
                  </>
                )}
              </button>
            )}
            {!isBlocked && onMessageUser && (
              <button
                type="button"
                onClick={() =>
                  onMessageUser({
                    userId: target.userId,
                    username,
                    displayName,
                    photoURL,
                  })
                }
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/16 active:scale-[0.98]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Écrire</span>
              </button>
            )}
            <button
              type="button"
              disabled={blockBusy}
              onClick={() =>
                isBlocked ? void handleUnblock() : setConfirmBlockOpen(true)
              }
              aria-label={isBlocked ? 'Débloquer cet utilisateur' : 'Bloquer cet utilisateur'}
              className={`flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors disabled:opacity-45 ${
                isBlocked
                  ? 'flex-1 bg-white/14 text-white'
                  : 'bg-white/[0.08] text-white/80 hover:bg-[#FF3D47]/20 hover:text-[#ff8b91]'
              }`}
            >
              <Ban className="h-3.5 w-3.5" />
              <span>{isBlocked ? 'Débloquer' : 'Bloquer'}</span>
            </button>
          </div>
        </div>

        {/* Author videos grid */}
        <div className="border-t border-white/10 px-4 py-4">
          {isBlocked ? (
            <div className="rounded-2xl bg-[#111116] p-6 text-center text-xs text-white/60 ring-1 ring-white/10">
              Tu as bloqué @{username}. Ses vidéos et commentaires sont masqués
              et il ne peut plus commenter tes vidéos.
            </div>
          ) : authorVideos.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <MedBintLogo size="sm" showSignature={false} />
              <p className="mt-3 text-xs font-medium text-white/60">
                Aucune vidéo publiée
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {authorVideos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVideo(v.id)}
                  className="relative aspect-[9/14] overflow-hidden rounded-xl bg-[#111116]"
                >
                  <img
                    src={v.posterUrl}
                    alt={v.caption}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 text-[10px] font-medium text-white tabular-nums">
                    <Play className="h-2.5 w-2.5 fill-white" />
                    {formatCountFR(v.viewsCount ?? 0)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Block confirmation modal */}
      {confirmBlockOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer le blocage"
          onClick={() => !blockBusy && setConfirmBlockOpen(false)}
        >
          <div
            className="w-full max-w-[320px] rounded-2xl bg-[#16161e] p-5 text-white ring-1 ring-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-semibold">
              Bloquer @{username} ?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              Ses vidéos n’apparaîtront plus dans ton fil ni dans Découvrir, il
              ne pourra plus commenter tes vidéos, et tu ne verras plus ses
              commentaires.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={blockBusy}
                onClick={() => setConfirmBlockOpen(false)}
                className="h-10 flex-1 rounded-xl bg-white/10 text-xs font-semibold text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={blockBusy}
                onClick={() => void handleConfirmBlock()}
                className="h-10 flex-1 rounded-xl bg-[#FF3D47] text-xs font-semibold text-white disabled:opacity-50"
              >
                {blockBusy ? 'Blocage…' : 'Bloquer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
