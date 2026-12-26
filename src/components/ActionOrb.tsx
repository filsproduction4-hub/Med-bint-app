import {
  Bookmark,
  Check,
  Download,
  ExternalLink,
  Flag,
  Heart,
  MessageCircle,
  MoreVertical,
  Share2,
  UserPlus,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { formatCountFR } from '../utils/format';

interface OrbAction {
  key: string;
  label: string;
  ariaLabel?: string;
  active: boolean;
  href?: string;
  onClick: () => void;
  delayMs: number;
  icon: ReactNode;
  activeClass: string;
  progressPercent?: number | null;
}

interface ActionOrbProps {
  isOpen: boolean;
  onToggle: () => void;
  isSubscribed: boolean;
  isOwnVideo?: boolean;
  isSponsored?: boolean;
  ctaUrl?: string;
  onSubscribe: () => void;
  isLiked: boolean;
  likeCount: number;
  onLike: () => void;
  commentCount: number;
  onOpenComments: () => void;
  isBookmarked: boolean;
  bookmarkCount: number;
  onBookmark: () => void;
  shareCount: number;
  onShare: () => void;
  onDownload?: () => void;
  isDownloading?: boolean;
  downloadProgress?: number;
  onReport?: () => void;
  likePulseKey: number;
}

export function ActionOrb({
  isOpen,
  onToggle,
  isSubscribed,
  isOwnVideo = false,
  isSponsored = false,
  ctaUrl,
  onSubscribe,
  isLiked,
  likeCount,
  onLike,
  commentCount,
  onOpenComments,
  isBookmarked,
  bookmarkCount,
  onBookmark,
  shareCount,
  onShare,
  onDownload,
  isDownloading = false,
  downloadProgress = 0,
  onReport,
  likePulseKey,
}: ActionOrbProps) {
  const subscribeAction: OrbAction[] = isSponsored
    ? ctaUrl
      ? [
          {
            key: 'cta',
            label: 'En savoir plus',
            ariaLabel: 'En savoir plus',
            active: true,
            href: ctaUrl,
            onClick: onSubscribe,
            delayMs: isOpen ? 150 : 0,
            icon: <ExternalLink className="h-4 w-4" strokeWidth={2.2} />,
            activeClass: 'bg-white text-[#050507]',
          },
        ]
      : []
    : [
        {
          key: 'subscribe',
          label: isOwnVideo
            ? 'Ma vidéo'
            : isSubscribed
              ? 'Abonné'
              : "S'abonner",
          active: isOwnVideo || isSubscribed,
          onClick: onSubscribe,
          delayMs: isOpen ? 150 : 0,
          icon: isOwnVideo ? (
            <Check className="h-4 w-4" strokeWidth={2.2} />
          ) : isSubscribed ? (
            <Check className="h-4 w-4" strokeWidth={2.4} />
          ) : (
            <UserPlus className="h-4 w-4" strokeWidth={2} />
          ),
          activeClass: isOwnVideo
            ? 'bg-white/20 text-white'
            : 'bg-white text-[#050507]',
        },
      ];

  const actions: OrbAction[] = [
    ...subscribeAction,
    {
      key: 'like',
      label: formatCountFR(likeCount),
      ariaLabel: isLiked ? 'Retirer le j’aime' : 'J’aime',
      active: isLiked,
      onClick: onLike,
      delayMs: isOpen ? 120 : 15,
      icon: (
        <Heart
          key={likePulseKey}
          className={`h-[18px] w-[18px] transition-colors ${
            isLiked
              ? 'fill-[#FF3D47] text-[#FF3D47] animate-like-pop'
              : 'text-white'
          }`}
          strokeWidth={2}
        />
      ),
      activeClass: 'bg-white/15 text-white',
    },
    {
      key: 'comments',
      label: formatCountFR(commentCount),
      ariaLabel: 'Commentaires',
      active: false,
      onClick: onOpenComments,
      delayMs: isOpen ? 90 : 30,
      icon: <MessageCircle className="h-[18px] w-[18px] text-white" strokeWidth={2} />,
      activeClass: 'bg-white/15 text-white',
    },
    {
      key: 'bookmark',
      label: formatCountFR(bookmarkCount),
      ariaLabel: isBookmarked ? 'Retirer des favoris' : 'Ajouter aux favoris',
      active: isBookmarked,
      onClick: onBookmark,
      delayMs: isOpen ? 60 : 45,
      icon: (
        <Bookmark
          className={`h-[18px] w-[18px] transition-colors ${
            isBookmarked ? 'fill-[#FF1F3D] text-[#FF1F3D]' : 'text-white'
          }`}
          strokeWidth={2}
        />
      ),
      activeClass: 'bg-white/15 text-white',
    },
    {
      key: 'share',
      label: formatCountFR(shareCount),
      ariaLabel: 'Partager',
      active: false,
      onClick: onShare,
      delayMs: isOpen ? 30 : 60,
      icon: <Share2 className="h-4 w-4 text-white" strokeWidth={2} />,
      activeClass: 'bg-white/15 text-white',
    },
    ...(!isSponsored && onDownload
      ? [
          {
            key: 'download',
            label: isDownloading
              ? `${Math.max(1, Math.min(99, Math.round(downloadProgress)))}%`
              : 'Télécharger',
            ariaLabel: isDownloading
              ? 'Téléchargement en cours'
              : 'Télécharger la vidéo',
            active: isDownloading,
            onClick: onDownload,
            delayMs: isOpen ? 15 : 75,
            progressPercent: isDownloading ? downloadProgress : null,
            icon: (
              <Download
                className={`h-4 w-4 ${
                  isDownloading ? 'text-[#e24a98] animate-pulse' : 'text-white'
                }`}
                strokeWidth={2}
              />
            ),
            activeClass: 'bg-white/15 text-white',
          },
        ]
      : []),
    ...(!isOwnVideo && !isSponsored && onReport
      ? [
          {
            key: 'report',
            label: 'Signaler',
            ariaLabel: 'Signaler cette vidéo',
            active: false,
            onClick: onReport,
            delayMs: isOpen ? 0 : 90,
            icon: <Flag className="h-4 w-4 text-white/85" strokeWidth={2} />,
            activeClass: 'bg-white/15 text-white',
          },
        ]
      : []),
  ];

  const ringRadius = 16;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return (
    <div
      className="absolute right-3 bottom-[88px] z-30 flex flex-col items-center"
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {/* Expandable compact vertical action stack */}
      <div
        aria-hidden={!isOpen}
        className={`mb-2.5 flex flex-col items-center gap-1.5 rounded-[22px] bg-black/56 px-1.5 py-2.5 backdrop-blur-xl ring-1 ring-white/14 transition-all duration-300 ease-spring-soft origin-bottom ${
          isOpen
            ? 'pointer-events-auto opacity-100 translate-y-0 scale-100'
            : 'pointer-events-none opacity-0 translate-y-6 scale-90'
        }`}
      >
        {actions.map((item) => {
          const isLink = Boolean(item.href);
          const circleClass = `relative flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 ${
            item.active && (item.key === 'subscribe' || item.key === 'cta')
              ? item.activeClass
              : 'bg-white/10 group-hover:bg-white/20 text-white'
          }`;
          const commonClass =
            'group flex min-w-[44px] flex-col items-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47] rounded-xl transition-all duration-200 ease-spring-soft active:scale-90';
          const commonStyle = {
            opacity: isOpen ? 1 : 0,
            transform: isOpen ? 'translateY(0)' : 'translateY(10px)',
            transitionDelay: `${item.delayMs}ms`,
          };
          const pct = item.progressPercent;
          const hasProgress = typeof pct === 'number';
          const dashOffset = hasProgress
            ? ringCircumference * (1 - Math.max(0.05, Math.min(1, pct / 100)))
            : ringCircumference;

          if (isLink) {
            return (
              <a
                key={item.key}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={isOpen ? 0 : -1}
                aria-label={item.ariaLabel || item.label}
                className={commonClass}
                style={commonStyle}
              >
                <span className={circleClass}>{item.icon}</span>
                <span className="text-[9.5px] font-semibold leading-none tracking-wide text-white/95 whitespace-nowrap">
                  {item.label}
                </span>
              </a>
            );
          }

          return (
            <button
              key={item.key}
              type="button"
              tabIndex={isOpen ? 0 : -1}
              aria-label={item.ariaLabel || item.label}
              onClick={item.onClick}
              className={commonClass}
              style={commonStyle}
            >
              <span className={circleClass}>
                {hasProgress && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 36 36"
                    className="pointer-events-none absolute inset-0 h-9 w-9 -rotate-90"
                  >
                    <circle
                      cx="18"
                      cy="18"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.2)"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r={ringRadius}
                      fill="none"
                      stroke="#FF1F3D"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                )}
                {item.icon}
              </span>
              <span className="text-[10px] font-medium leading-none tracking-wide text-white/92 tabular-nums whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Signature single floating accent circle button */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label={
          isOpen ? 'Masquer les actions de la vidéo' : 'Afficher les actions de la vidéo'
        }
        className={`relative flex h-13 w-13 items-center justify-center rounded-full transition-all duration-250 ease-spring-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-92 ${
          isOpen
            ? 'bg-white/18 text-white backdrop-blur-xl ring-1 ring-white/30 shadow-lg'
            : 'bg-brand-gradient text-white shadow-brand-glow hover:brightness-110'
        }`}
      >
        <MoreVertical
          className={`h-6 w-6 transition-transform duration-300 ease-spring-soft ${
            isOpen ? 'rotate-90' : 'rotate-0'
          }`}
          strokeWidth={2.5}
        />
      </button>
    </div>
  );
}
