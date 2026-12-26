import { Compass, Home, MessageSquare, Plus, User } from 'lucide-react';
import type { TabId } from '../types';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  hasUnreadMessages?: boolean;
  unreadCount?: number;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  hasUnreadMessages = false,
  unreadCount = 0,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-black/26 backdrop-blur-md md:absolute"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Shared violet-to-red SVG stroke gradient for active navigation icons */}
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <defs>
          <linearGradient id="medbint-nav-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#9B51FF" />
            <stop offset="52%" stopColor="#D92684" />
            <stop offset="100%" stopColor="#FF2E4C" />
          </linearGradient>
        </defs>
      </svg>

      <div className="grid h-16 grid-cols-5 items-center px-1">
        {/* Accueil */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9187B] rounded-xl active:scale-95 ${
            activeTab === 'home'
              ? 'text-white'
              : 'text-white/55 hover:text-white/85'
          }`}
        >
          <Home
            className="h-[22px] w-[22px]"
            strokeWidth={activeTab === 'home' ? 2.4 : 1.9}
            stroke={activeTab === 'home' ? 'url(#medbint-nav-gradient)' : 'currentColor'}
          />
          <span
            className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
              activeTab === 'home' ? 'font-semibold text-white' : 'font-medium'
            }`}
          >
            Accueil
          </span>
          {activeTab === 'home' && (
            <span
              aria-hidden="true"
              className="absolute bottom-0.5 h-[2.5px] w-5 rounded-full bg-brand-gradient"
            />
          )}
        </button>

        {/* Découvrir */}
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          aria-current={activeTab === 'discover' ? 'page' : undefined}
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9187B] rounded-xl active:scale-95 ${
            activeTab === 'discover'
              ? 'text-white'
              : 'text-white/55 hover:text-white/85'
          }`}
        >
          <Compass
            className="h-[22px] w-[22px]"
            strokeWidth={activeTab === 'discover' ? 2.4 : 1.9}
            stroke={activeTab === 'discover' ? 'url(#medbint-nav-gradient)' : 'currentColor'}
          />
          <span
            className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
              activeTab === 'discover' ? 'font-semibold text-white' : 'font-medium'
            }`}
          >
            Découvrir
          </span>
          {activeTab === 'discover' && (
            <span
              aria-hidden="true"
              className="absolute bottom-0.5 h-[2.5px] w-5 rounded-full bg-brand-gradient"
            />
          )}
        </button>

        {/* Bouton central + */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => onSelectTab('create')}
            aria-label="Publier une vidéo"
            className="flex h-11 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow transition-transform duration-150 hover:brightness-110 active:scale-92 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Plus className="h-6 w-6" strokeWidth={2.7} />
          </button>
        </div>

        {/* Messages */}
        <button
          type="button"
          onClick={() => onSelectTab('messages')}
          aria-current={activeTab === 'messages' ? 'page' : undefined}
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9187B] rounded-xl active:scale-95 ${
            activeTab === 'messages'
              ? 'text-white'
              : 'text-white/55 hover:text-white/85'
          }`}
        >
          <span className="relative">
            <MessageSquare
              className="h-[22px] w-[22px]"
              strokeWidth={activeTab === 'messages' ? 2.4 : 1.9}
              stroke={activeTab === 'messages' ? 'url(#medbint-nav-gradient)' : 'currentColor'}
            />
            {activeTab !== 'messages' && unreadCount > 0 ? (
              <span
                aria-label={`${unreadCount} message${unreadCount > 1 ? 's' : ''} non lu${unreadCount > 1 ? 's' : ''}`}
                className="absolute -top-1.5 -right-2.5 flex min-w-[16px] h-4 items-center justify-center rounded-full bg-brand-gradient px-1 text-[10px] font-bold leading-none text-white tabular-nums"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : (
              hasUnreadMessages &&
              activeTab !== 'messages' && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-brand-gradient"
                />
              )
            )}
          </span>
          <span
            className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
              activeTab === 'messages' ? 'font-semibold text-white' : 'font-medium'
            }`}
          >
            Messages
          </span>
          {activeTab === 'messages' && (
            <span
              aria-hidden="true"
              className="absolute bottom-0.5 h-[2.5px] w-5 rounded-full bg-brand-gradient"
            />
          )}
        </button>

        {/* Profil */}
        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9187B] rounded-xl active:scale-95 ${
            activeTab === 'profile'
              ? 'text-white'
              : 'text-white/55 hover:text-white/85'
          }`}
        >
          <User
            className="h-[22px] w-[22px]"
            strokeWidth={activeTab === 'profile' ? 2.4 : 1.9}
            stroke={activeTab === 'profile' ? 'url(#medbint-nav-gradient)' : 'currentColor'}
          />
          <span
            className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
              activeTab === 'profile' ? 'font-semibold text-white' : 'font-medium'
            }`}
          >
            Profil
          </span>
          {activeTab === 'profile' && (
            <span
              aria-hidden="true"
              className="absolute bottom-0.5 h-[2.5px] w-5 rounded-full bg-brand-gradient"
            />
          )}
        </button>
      </div>
    </nav>
  );
}
