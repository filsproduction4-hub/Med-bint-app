import {
  Bookmark,
  Check,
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
            delayMs: isOpen ? 160 : 0,
            icon: <ExternalLink className="h-5 w-5" strokeWidth={2.2} />,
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
          delayMs: isOpen ? 160 : 0,
          icon: isOwnVideo ? (
            <Check className="h-5 w-5" strokeWidth={2.2} />
          ) : isSubscribed ? (
            <Check className="h-5 w-5" strokeWidth={2.4} />
          ) : (
            <UserPlus className="h-5 w-5" strokeWidth={2} />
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
      delayMs: isOpen ? 120 : 20,
      icon: (
        <Heart
          key={likePulseKey}
          className={`h-6 w-6 transition-colors ${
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
      delayMs: isOpen ? 80 : 40,
      icon: <MessageCircle className="h-6 w-6 text-white" strokeWidth={2} />,
      activeClass: 'bg-white/15 text-white',
    },
    {
      key: 'bookmark',
      label: formatCountFR(bookmarkCount),
      ariaLabel: isBookmarked ? 'Retirer des favoris' : 'Ajouter aux favoris',
      active: isBookmarked,
      onClick: onBookmark,
      delayMs: isOpen ? 40 : 60,
      icon: (
        <Bookmark
          className={`h-6 w-6 transition-colors ${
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
      delayMs: isOpen ? 10 : 80,
      icon: <Share2 className="h-5 w-5 text-white" strokeWidth={2} />,
      activeClass: 'bg-white/15 text-white',
    },
    ...(!isOwnVideo && !isSponsored && onReport
      ? [
          {
            key: 'report',
            label: 'Signaler',
            ariaLabel: 'Signaler cette vidéo',
            active: false,
            onClick: onReport,
            delayMs: isOpen ? 0 : 95,
            icon: <Flag className="h-5 w-5 text-white/85" strokeWidth={2} />,
            activeClass: 'bg-white/15 text-white',
          },
        ]
      : []),
  ];

  return (
    <div
      className="absolute right-3.5 bottom-[92px] z-30 flex flex-col items-center"
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {/* Expandable vertical action stack */}
      <div
        aria-hidden={!isOpen}
        className={`mb-3.5 flex flex-col items-center gap-3 rounded-[28px] bg-black/56 px-2.5 py-3.5 backdrop-blur-xl ring-1 ring-white/14 transition-all duration-300 ease-spring-soft origin-bottom ${
          isOpen
            ? 'pointer-events-auto opacity-100 translate-y-0 scale-100'
            : 'pointer-events-none opacity-0 translate-y-6 scale-90'
        }`}
      >
        {actions.map((item) => {
          const isLink = Boolean(item.href);
          const circleClass = `flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 ${
            item.active && (item.key === 'subscribe' || item.key === 'cta')
              ? item.activeClass
              : 'bg-white/10 group-hover:bg-white/20 text-white'
          }`;
          const commonClass =
            'group flex min-w-[48px] flex-col items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47] rounded-2xl transition-all duration-200 ease-spring-soft active:scale-90';
          const commonStyle = {
            opacity: isOpen ? 1 : 0,
            transform: isOpen ? 'translateY(0)' : 'translateY(10px)',
            transitionDelay: `${item.delayMs}ms`,
          };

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
                <span className="text-[10px] font-semibold leading-none tracking-wide text-white/95 whitespace-nowrap">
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
              <span className={circleClass}>{item.icon}</span>
              <span className="text-[11px] font-medium leading-none tracking-wide text-white/92 tabular-nums whitespace-nowrap">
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
        className={`relative flex h-14 w-14 items-center justify-center rounded-full transition-all duration-250 ease-spring-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-92 ${
          isOpen
            ? 'bg-white/18 text-white backdrop-blur-xl ring-1 ring-white/30 shadow-lg'
            : 'bg-brand-gradient text-white shadow-brand-glow hover:brightness-110'
        }`}
      >
        <MoreVertical
          className={`h-7 w-7 transition-transform duration-300 ease-spring-soft ${
            isOpen ? 'rotate-90' : 'rotate-0'
          }`}
          strokeWidth={2.5}
        />
      </button>
    </div>
  );
}
