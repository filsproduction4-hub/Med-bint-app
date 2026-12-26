import { Link2, Music2, Pause, Play } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import type { VideoItem } from '../types';
import { formatCountFR } from '../utils/format';
import { ActionOrb } from './ActionOrb';
import { HeartBurstLayer, type HeartBurst } from './HeartBurstLayer';
import { RealVideoSurface } from './RealVideoSurface';

interface VideoSlideProps {
  video: VideoItem;
  isActive: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  onTogglePlay: () => void;
  isOrbOpen: boolean;
  onToggleOrb: () => void;
  isLiked: boolean;
  isBookmarked: boolean;
  isSubscribed: boolean;
  isOwnVideo?: boolean;
  onToggleLike: () => void;
  onDoubleTapLike: () => boolean;
  onToggleBookmark: () => void;
  onToggleSubscribe: () => void;
  onOpenComments: () => void;
  onOpenShare: () => void;
  onDownload?: () => void;
  isDownloading?: boolean;
  downloadProgress?: number;
  onReport?: () => void;
  onOpenAuthorProfile?: () => void;
  onLinkClick?: () => void;
  showActionOrb: boolean;
  canTrackWatch?: boolean;
  onWatchProgress?: (addedSeconds: number) => void;
}

export function VideoSlide({
  video,
  isActive,
  isPlaying,
  isMuted,
  onTogglePlay,
  isOrbOpen,
  onToggleOrb,
  isLiked,
  isBookmarked,
  isSubscribed,
  isOwnVideo = false,
  onToggleLike,
  onDoubleTapLike,
  onToggleBookmark,
  onToggleSubscribe,
  onOpenComments,
  onOpenShare,
  onDownload,
  isDownloading = false,
  downloadProgress = 0,
  onReport,
  onOpenAuthorProfile,
  onLinkClick,
  showActionOrb,
  canTrackWatch = false,
  onWatchProgress,
}: VideoSlideProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);

  const [bursts, setBursts] = useState<HeartBurst[]>([]);
  const [likePulseKey, setLikePulseKey] = useState(0);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [statusFlash, setStatusFlash] = useState<{
    id: number;
    kind: 'play' | 'pause';
  } | null>(null);

  const spawnHeart = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const id = Date.now() + Math.random();
    const rotation = (Math.random() - 0.5) * 28;
    setBursts((prev) => [...prev, { id, x, y, rotation }]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 900);
  }, []);

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    const delta = now - lastTapRef.current;
    lastTapRef.current = now;

    if (delta > 0 && delta < 250) {
      // Double tap -> Like with animated heart
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      const allowed = onDoubleTapLike();
      if (allowed) {
        spawnHeart(e.clientX, e.clientY);
        setLikePulseKey((k) => k + 1);
      }
      return;
    }

    // Debounced single tap -> Play / Pause
    singleTapTimerRef.current = window.setTimeout(() => {
      const nextKind = isPlaying ? 'pause' : 'play';
      setStatusFlash({ id: Date.now(), kind: nextKind });
      onTogglePlay();
      singleTapTimerRef.current = null;
    }, 235);
  };

  const handleLikeClick = () => {
    setLikePulseKey((k) => k + 1);
    onToggleLike();
  };

  const displayLikes = Math.max(0, video.likes);
  const displayBookmarks = Math.max(0, video.bookmarks);
  const displayComments = Math.max(0, video.commentsCount ?? video.comments.length);

  return (
    <section
      ref={containerRef}
      data-video-id={video.id}
      aria-label={
        video.isSponsored
          ? `Publicité sponsorisée par ${video.advertiserName || video.username}`
          : `Vidéo de ${video.displayName}`
      }
      onClick={handleSurfaceClick}
      className="relative h-[100dvh] w-full shrink-0 snap-start snap-always overflow-hidden bg-[#050507] cursor-pointer"
    >
      {/* Full-bleed vertical video layer (real Cloudinary video or sponsored ad) */}
      {video.videoUrl ? (
        <RealVideoSurface
          video={video}
          isActive={isActive}
          isPlaying={isPlaying}
          isMuted={isMuted}
          progressBarRef={progressBarRef}
          canTrackWatch={canTrackWatch}
          onWatchProgress={onWatchProgress}
        />
      ) : (
        <div className="absolute inset-0 bg-[#050507]" />
      )}

      {/* Double-tap heart burst layer */}
      <HeartBurstLayer bursts={bursts} />

      {/* Center play/pause flash or persistent paused emblem */}
      {isActive && !isPlaying && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md ring-1 ring-white/15">
            <Play className="ml-0.5 h-8 w-8 fill-white text-white" />
          </div>
        </div>
      )}

      {statusFlash && (
        <div
          key={statusFlash.id}
          aria-hidden="true"
          className="animate-play-flash pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md">
            {statusFlash.kind === 'play' ? (
              <Play className="ml-0.5 h-7 w-7 fill-white text-white" />
            ) : (
              <Pause className="h-7 w-7 fill-white text-white" />
            )}
          </div>
        </div>
      )}

      {/* Bottom-left creator metadata & caption */}
      <div
        className="pointer-events-auto absolute right-[88px] bottom-[88px] left-4 z-20 flex flex-col gap-2"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        {video.isSponsored ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#050507] shadow-sm">
              Sponsorisé
            </span>
          </div>
        ) : video.boostedUntil && video.boostedUntil.getTime() > Date.now() ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-white/20 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white/95 backdrop-blur-md">
              Mis en avant
            </span>
          </div>
        ) : null}

        <button
          type="button"
          disabled={Boolean(video.isSponsored || !onOpenAuthorProfile)}
          onClick={() => onOpenAuthorProfile?.()}
          className={`flex items-center gap-2.5 text-left ${
            !video.isSponsored && onOpenAuthorProfile
              ? 'cursor-pointer active:opacity-80'
              : 'cursor-default'
          }`}
        >
          {video.avatarUrl && !avatarBroken ? (
            <img
              src={video.avatarUrl}
              alt={video.displayName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarBroken(true)}
              className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-white/30"
            />
          ) : (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ring-1 ring-white/30"
              style={{ background: video.avatarBg }}
              aria-hidden="true"
            >
              {video.avatarInitials}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-[15px] font-semibold tracking-tight text-white truncate drop-shadow-sm">
                {video.isSponsored
                  ? video.advertiserName || video.username
                  : video.username}
              </span>
              {!video.isSponsored && (
                <>
                  <span aria-hidden="true" className="text-white/50 text-xs">
                    ·
                  </span>
                  <span className="text-xs text-white/75 whitespace-nowrap tabular-nums">
                    {video.isPublished
                      ? `${formatCountFR(video.viewsCount ?? 0)} ${
                          (video.viewsCount ?? 0) > 1 ? 'vues' : 'vue'
                        }`
                      : video.location}
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px] text-white/65 truncate">
              {video.isSponsored ? 'Contenu sponsorisé' : video.displayName}
            </p>
          </div>
        </button>

        <p className="text-[14px] leading-snug text-white/95 line-clamp-3 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)]">
          {video.caption}
        </p>

        {video.linkUrl && video.linkUrl.startsWith('https://') && (
          <a
            href={video.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              onLinkClick?.();
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-white/16 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md ring-1 ring-white/25 transition-colors hover:bg-white/24 active:scale-95"
          >
            <Link2 className="h-3.5 w-3.5 shrink-0 text-[#e24a98]" />
            <span>Ouvrir le lien</span>
          </a>
        )}

        {video.tags && (
          <p className="text-[12px] font-medium text-white/72 truncate">
            {video.tags}
          </p>
        )}

        <div className="flex items-center gap-1.5 text-[12px] text-white/80">
          <Music2 className="h-3.5 w-3.5 shrink-0 text-white/75" />
          <span className="truncate">{video.audioTitle}</span>
        </div>
      </div>

      {/* Signature floating accent circle button + expanding vertical bar (Home feed only) */}
      {showActionOrb && (
        <>
          <ActionOrb
            isOpen={isOrbOpen}
            onToggle={onToggleOrb}
            isSubscribed={isSubscribed}
            isOwnVideo={isOwnVideo}
            isSponsored={Boolean(video.isSponsored)}
            ctaUrl={video.destinationUrl || undefined}
            onSubscribe={onToggleSubscribe}
            isLiked={isLiked}
            likeCount={displayLikes}
            onLike={handleLikeClick}
            commentCount={displayComments}
            onOpenComments={onOpenComments}
            isBookmarked={isBookmarked}
            bookmarkCount={displayBookmarks}
            onBookmark={onToggleBookmark}
            shareCount={video.shares}
            onShare={onOpenShare}
            onDownload={onDownload}
            isDownloading={isDownloading}
            downloadProgress={downloadProgress}
            onReport={onReport}
            likePulseKey={likePulseKey}
          />

          {/* Ultra-thin playback progress bar just above semi-transparent BottomNav */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[64px] z-30 h-[2px] bg-white/15"
            style={{ bottom: 'calc(64px + env(safe-area-inset-bottom))' }}
          >
            <div
              ref={progressBarRef}
              className="h-full w-full origin-left bg-[#FF3D47]"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
        </>
      )}
    </section>
  );
}
