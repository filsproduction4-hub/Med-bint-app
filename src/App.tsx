import { ChevronDown, ChevronUp, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminView } from './components/AdminView';
import { AuthModal, type AuthModalInitialView } from './components/AuthModal';
import { BoostModal } from './components/BoostModal';
import { BottomNav } from './components/BottomNav';
import { CommentsSheet } from './components/CommentsSheet';
import { EditProfileModal } from './components/EditProfileModal';
import { MedBintLogo } from './components/MedBintLogo';
import { MessagesView } from './components/MessagesView';
import {
  PublicProfileModal,
  type PublicProfileTarget,
} from './components/PublicProfileModal';
import { PublishModal } from './components/PublishModal';
import {
  ReportModal,
  type ReportTargetPayload,
} from './components/ReportModal';
import { DiscoverView, ProfileView } from './components/SecondaryViews';
import { SettingsView } from './components/SettingsView';
import { ShareSheet } from './components/ShareSheet';
import { SplashScreen } from './components/SplashScreen';
import { VideoSlide } from './components/VideoSlide';
import { WalletView } from './components/WalletView';
import { isAdminEmail } from './config/admin';
import { useAuth } from './contexts/AuthContext';
import {
  AD_INTERVAL_IN_FEED,
  addCampaignCommentAtomic,
  campaignToVideoItem,
  deleteCampaignCommentAtomic,
  incrementCampaignViews,
  isCampaignCurrentlyActive,
  subscribeCampaignComments,
  subscribeCampaigns,
  updateCampaignCounter,
} from './services/adService';
import {
  addVideoCommentAtomic,
  deleteVideoCommentAtomic,
  incrementVideoLinkClicks,
  incrementVideoShares,
  loadUserInteractions,
  recordWatchProgressTransaction,
  subscribeUserBookmarks,
  subscribeUserFollows,
  subscribeUserLikes,
  subscribeVideoComments,
  toggleBookmarkAtomic,
  toggleFollowAtomic,
  toggleVideoLikeAtomic,
} from './services/interactionService';
import {
  subscribeConversations,
  type MessageRecipientInput,
} from './services/messageService';
import {
  blockUser,
  isUserBlockedByAuthor,
  subscribeBlockedUsers,
  unblockUser,
} from './services/moderationService';
import {
  ensureFreshAuthSession,
  forceRefreshAuthSession,
  getAuthErrorMessageFR,
} from './services/userService';
import { subscribePublishedVideos } from './services/videoService';
import { getReadableErrorMessageFR } from './utils/errorMessages';
import {
  buildForYouOrder,
  markVideoSeenOnDevice,
  readDeviceSeenVideoIds,
  sortChronologicalDesc,
} from './utils/forYouRanking';
import { downloadOriginalVideo } from './utils/videoDownload';
import type {
  BlockedUser,
  CommentItem,
  ConversationItem,
  SponsoredCampaign,
  TabId,
  VideoItem,
} from './types';

export default function App() {
  const { user, profile, authReady, profileLoading, signInWithGoogle, signOutUser } =
    useAuth();

  const [splashPhase, setSplashPhase] = useState<'visible' | 'exiting' | 'done'>(
    'visible'
  );
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<SponsoredCampaign[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [homeFeedMode, setHomeFeedMode] = useState<'for-you' | 'following'>('for-you');
  const [forYouOrderIds, setForYouOrderIds] = useState<string[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isOrbOpen, setIsOrbOpen] = useState(false);

  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => new Set());
  const [followingAuthorIds, setFollowingAuthorIds] = useState<Set<string>>(
    () => new Set()
  );
  const [interactionsReady, setInteractionsReady] = useState(false);

  const [commentsOpenFor, setCommentsOpenFor] = useState<string | null>(null);
  const [activeComments, setActiveComments] = useState<CommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [shareOpenFor, setShareOpenFor] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [boostModalOpen, setBoostModalOpen] = useState(false);
  const [boostInitialVideoId, setBoostInitialVideoId] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [activeMessageRecipient, setActiveMessageRecipient] =
    useState<MessageRecipientInput | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTargetPayload | null>(
    null
  );
  const [publicProfileTarget, setPublicProfileTarget] =
    useState<PublicProfileTarget | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalView, setAuthModalView] =
    useState<AuthModalInitialView>('choice');
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [downloadingState, setDownloadingState] = useState<{
    videoId: string;
    progress: number;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const feedRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const downloadBusyRef = useRef(false);
  const likeBusyRef = useRef<Set<string>>(new Set());
  const bookmarkBusyRef = useRef<Set<string>>(new Set());
  const followBusyRef = useRef<Set<string>>(new Set());
  const viewedCampaignsRef = useRef<Set<string>>(new Set());
  const initialCatalogIdsRef = useRef<Set<string>>(new Set());
  const pendingScrollVideoIdRef = useRef<string | null>(null);
  const prevActiveVideoRef = useRef<{ id: string; index: number } | null>(null);
  const prevFeedIdsRef = useRef<string[]>([]);

  const isAdmin = isAdminEmail(user?.email);

  // Automatically expire active boosts without admin action
  useEffect(() => {
    const now = Date.now();
    let soonestExpiry = Infinity;
    for (const v of videos) {
      if (v.boostedUntil) {
        const endMs = v.boostedUntil.getTime();
        if (endMs > now && endMs < soonestExpiry) {
          soonestExpiry = endMs;
        }
      }
    }
    if (!Number.isFinite(soonestExpiry)) return;

    const delay = Math.min(Math.max(1000, soonestExpiry - now + 250), 60_000);
    const timer = window.setTimeout(() => {
      setNowMs(Date.now());
    }, delay);
    return () => window.clearTimeout(timer);
  }, [videos, nowMs]);

  const activeCampaigns = useMemo(
    () => campaigns.filter((c) => isCampaignCurrentlyActive(c)),
    [campaigns]
  );

  const blockedUserIds = useMemo(
    () => new Set(blockedUsers.map((b) => b.blockedUserId)),
    [blockedUsers]
  );

  const visibleVideos = useMemo(
    () =>
      blockedUserIds.size === 0
        ? videos
        : videos.filter((v) => !v.authorId || !blockedUserIds.has(v.authorId)),
    [videos, blockedUserIds]
  );

  // Recompute "Pour toi" ranking at session start (or while splash screen is visible),
  // then keep session order stable while applying real-time deletions, blocks & newly arriving videos.
  useEffect(() => {
    if (visibleVideos.length === 0) {
      setForYouOrderIds([]);
      initialCatalogIdsRef.current = new Set();
      return;
    }

    const visibleIds = new Set(visibleVideos.map((v) => v.id));

    if (splashPhase === 'visible' || forYouOrderIds.length === 0) {
      const ranked = buildForYouOrder({
        videos: visibleVideos,
        followingAuthorIds,
        deviceSeenIds: readDeviceSeenVideoIds(),
        nowMs: Date.now(),
      });
      initialCatalogIdsRef.current = visibleIds;
      setForYouOrderIds(ranked.map((v) => v.id));
      return;
    }

    setForYouOrderIds((prevIds) => {
      const kept = prevIds.filter((id) => visibleIds.has(id));
      const keptSet = new Set(kept);
      const newlyPublished: string[] = [];

      for (const v of visibleVideos) {
        if (!keptSet.has(v.id) && !initialCatalogIdsRef.current.has(v.id)) {
          newlyPublished.push(v.id);
          initialCatalogIdsRef.current.add(v.id);
        }
      }

      if (kept.length === prevIds.length && newlyPublished.length === 0) {
        return prevIds;
      }
      return [...kept, ...newlyPublished];
    });
  }, [visibleVideos, followingAuthorIds, splashPhase, forYouOrderIds.length]);

  // "Pour toi" uses ranked mix + interleaved sponsored ads;
  // "Suivis" stays purely chronological (newest first) as requested.
  const feedItems = useMemo(() => {
    if (homeFeedMode === 'following') {
      const followed = visibleVideos.filter(
        (v) =>
          v.isPublished &&
          !v.isSponsored &&
          v.authorId &&
          followingAuthorIds.has(v.authorId)
      );
      return sortChronologicalDesc(followed);
    }

    let orderedVideos: VideoItem[];
    try {
      const byId = new Map(visibleVideos.map((v) => [v.id, v]));
      const fromOrder = forYouOrderIds
        .map((id) => byId.get(id))
        .filter((v): v is VideoItem => Boolean(v));
      orderedVideos =
        fromOrder.length > 0 ? fromOrder : sortChronologicalDesc(visibleVideos);
    } catch {
      orderedVideos = sortChronologicalDesc(visibleVideos);
    }

    if (activeCampaigns.length === 0) return orderedVideos;

    const result: VideoItem[] = [];
    let adSlot = 0;
    orderedVideos.forEach((video, idx) => {
      result.push(video);
      if ((idx + 1) % AD_INTERVAL_IN_FEED === 0) {
        const ad = activeCampaigns[adSlot % activeCampaigns.length];
        result.push(campaignToVideoItem(ad, `ad-${ad.id}-slot-${adSlot}`));
        adSlot += 1;
      }
    });
    return result;
  }, [
    homeFeedMode,
    visibleVideos,
    forYouOrderIds,
    followingAuthorIds,
    activeCampaigns,
  ]);

  const activeVideo = feedItems[activeIndex] ?? feedItems[0] ?? null;

  const unreadMessagesCount = useMemo(() => {
    const uid = user?.uid;
    if (!uid) return 0;
    return conversations.reduce((sum, conv) => {
      const otherId = conv.participants.find((id) => id !== uid);
      if (otherId && blockedUserIds.has(otherId)) return sum;
      return sum + Math.max(0, conv.unreadCountByUser[uid] ?? 0);
    }, 0);
  }, [conversations, user?.uid, blockedUserIds]);

  const promptAuth = useCallback(
    (
      reason: string,
      actionAfterAuth?: () => void,
      initialView: AuthModalInitialView = 'choice'
    ) => {
      pendingActionRef.current = actionAfterAuth ?? null;
      setAuthModalReason(reason);
      setAuthModalView(initialView);
      setAuthModalOpen(true);
    },
    []
  );

  const requireAuth = useCallback(
    (reason: string, action: () => void): boolean => {
      if (user) {
        action();
        return true;
      }
      promptAuth(reason, action, 'choice');
      return false;
    },
    [user, promptAuth]
  );

  const showToast = useCallback((msg: string, durationMs = 2400) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, durationMs);
  }, []);

  // Live subscription to real published videos (newest first).
  // Always mirrors Firestore verbatim so deleted videos disappear immediately everywhere.
  useEffect(() => {
    const unsubscribe = subscribePublishedVideos(30, (published) => {
      setVideos(published);
      setVideosLoading(false);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Automatically advance or clamp playback and close open sheets when a video is deleted
  useEffect(() => {
    const prevIds = prevFeedIdsRef.current;
    const currentIds = feedItems.map((v) => v.id);
    const listChanged =
      prevIds.length !== currentIds.length ||
      prevIds.some((id, i) => id !== currentIds[i]);
    prevFeedIdsRef.current = currentIds;

    if (commentsOpenFor && !currentIds.includes(commentsOpenFor)) {
      setCommentsOpenFor(null);
    }
    if (shareOpenFor && !currentIds.includes(shareOpenFor)) {
      setShareOpenFor(null);
    }

    if (feedItems.length === 0) {
      prevActiveVideoRef.current = null;
      return;
    }

    if (listChanged) {
      const prev = prevActiveVideoRef.current;
      if (prev && prev.id && !currentIds.includes(prev.id)) {
        // The previously active video disappeared (deleted/moderated): advance to next video
        const nextIndex = Math.max(0, Math.min(prev.index, feedItems.length - 1));
        setActiveIndex(nextIndex);
        setIsPaused(false);
        setIsOrbOpen(false);
        prevActiveVideoRef.current = {
          id: feedItems[nextIndex].id,
          index: nextIndex,
        };
        window.requestAnimationFrame(() => {
          const root = feedRef.current;
          if (!root) return;
          const target = root.children[nextIndex] as HTMLElement | undefined;
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
        return;
      }

      if (prev && prev.id) {
        const shiftedIdx = currentIds.indexOf(prev.id);
        if (shiftedIdx !== -1 && shiftedIdx !== activeIndex) {
          setActiveIndex(shiftedIdx);
          prevActiveVideoRef.current = { id: prev.id, index: shiftedIdx };
          return;
        }
      }
    }

    const clamped = Math.max(0, Math.min(activeIndex, feedItems.length - 1));
    if (clamped !== activeIndex) {
      setActiveIndex(clamped);
    }
    prevActiveVideoRef.current = {
      id: feedItems[clamped].id,
      index: clamped,
    };
  }, [feedItems, activeIndex, commentsOpenFor, shareOpenFor]);

  // Live subscription to sponsored campaigns
  useEffect(() => {
    const unsubscribe = subscribeCampaigns((list) => {
      setCampaigns(list);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Redirect non-admin back to feed if admin panel ever opens without permission
  useEffect(() => {
    if (adminOpen && !isAdmin) {
      setAdminOpen(false);
      setActiveTab('home');
    }
  }, [adminOpen, isAdmin]);

  // Load follows and subscribe in real time to likes & bookmarks for the signed-in user
  useEffect(() => {
    const uid = user?.uid;
    setForYouOrderIds([]);
    if (!uid) {
      setLikedIds(new Set());
      setBookmarkedIds(new Set());
      setFollowingAuthorIds(new Set());
      setInteractionsReady(true);
      return;
    }

    let active = true;
    setInteractionsReady(false);
    loadUserInteractions(uid)
      .then((state) => {
        if (!active) return;
        setFollowingAuthorIds(state.followingAuthorIds);
        setInteractionsReady(true);
      })
      .catch((err) => {
        console.error('Could not load user interactions:', err);
        if (active) setInteractionsReady(true);
      });

    const unsubLikes = subscribeUserLikes(uid, (nextLikes) => {
      if (!active) return;
      setLikedIds(nextLikes);
    });
    const unsubBookmarks = subscribeUserBookmarks(uid, (nextBookmarks) => {
      if (!active) return;
      setBookmarkedIds(nextBookmarks);
    });
    const unsubFollows = subscribeUserFollows(uid, (nextFollows) => {
      if (!active) return;
      setFollowingAuthorIds(nextFollows);
    });

    return () => {
      active = false;
      unsubLikes();
      unsubBookmarks();
      unsubFollows();
    };
  }, [user?.uid]);

  // Remember seen videos on device only (localStorage) for future sessions without affecting Firestore
  useEffect(() => {
    if (
      splashPhase === 'visible' ||
      activeTab !== 'home' ||
      homeFeedMode !== 'for-you' ||
      !activeVideo ||
      !activeVideo.isPublished ||
      activeVideo.isSponsored
    ) {
      return;
    }
    const videoId = activeVideo.id;
    const timer = window.setTimeout(() => {
      markVideoSeenOnDevice(videoId);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activeVideo?.id, activeVideo?.isPublished, activeVideo?.isSponsored, activeTab, homeFeedMode, splashPhase]);

  // Live subscription to the signed-in user's blocked users list
  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      setBlockedUsers([]);
      return;
    }
    const unsubscribe = subscribeBlockedUsers(uid, (list) => {
      setBlockedUsers(list);
    });
    return () => unsubscribe();
  }, [user?.uid]);

  // Live subscription to the signed-in user's direct message conversations
  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      setConversations([]);
      setConversationsLoading(false);
      setActiveMessageRecipient(null);
      return;
    }
    setConversationsLoading(true);
    const unsubscribe = subscribeConversations(uid, (list) => {
      setConversations(list);
      setConversationsLoading(false);
    });
    return () => unsubscribe();
  }, [user?.uid]);

  // Track visible vertical slide via IntersectionObserver
  useEffect(() => {
    const root = feedRef.current;
    if (!root) return;

    const slides = Array.from(root.querySelectorAll<HTMLElement>('[data-video-id]'));
    if (slides.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const id = entry.target.getAttribute('data-video-id');
            const idx = feedItems.findIndex((v) => v.id === id);
            if (idx !== -1) {
              setActiveIndex((prev) => {
                if (prev !== idx) {
                  setIsPaused(false);
                  setIsOrbOpen(false);
                }
                return idx;
              });
            }
          }
        }
      },
      { root, threshold: [0.65, 0.85] }
    );

    slides.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [feedItems]);



  const scrollToIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(feedItems.length - 1, index));
      const root = feedRef.current;
      if (!root) return;
      const target = root.children[clamped] as HTMLElement | undefined;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setActiveIndex(clamped);
      setIsPaused(false);
      setIsOrbOpen(false);
    },
    [feedItems.length]
  );

  // Desktop keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'Escape') {
        if (authModalOpen) {
          setAuthModalOpen(false);
          pendingActionRef.current = null;
        } else if (reportTarget) setReportTarget(null);
        else if (publicProfileTarget) setPublicProfileTarget(null);
        else if (settingsOpen) setSettingsOpen(false);
        else if (adminOpen) setAdminOpen(false);
        else if (boostModalOpen) setBoostModalOpen(false);
        else if (walletOpen) setWalletOpen(false);
        else if (editProfileOpen) setEditProfileOpen(false);
        else if (commentsOpenFor) setCommentsOpenFor(null);
        else if (shareOpenFor) setShareOpenFor(null);
        else if (createOpen) setCreateOpen(false);
        else if (isOrbOpen) setIsOrbOpen(false);
        return;
      }
      if (
        activeTab !== 'home' ||
        commentsOpenFor ||
        shareOpenFor ||
        createOpen ||
        authModalOpen ||
        editProfileOpen ||
        walletOpen ||
        boostModalOpen ||
        adminOpen ||
        settingsOpen ||
        publicProfileTarget ||
        reportTarget
      ) {
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      } else if (e.key.toLowerCase() === 'a') {
        setIsOrbOpen((o) => !o);
      } else if (e.key.toLowerCase() === 'm') {
        setIsMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    activeIndex,
    commentsOpenFor,
    shareOpenFor,
    createOpen,
    authModalOpen,
    editProfileOpen,
    walletOpen,
    boostModalOpen,
    adminOpen,
    settingsOpen,
    publicProfileTarget,
    reportTarget,
    isOrbOpen,
    scrollToIndex,
  ]);

  const applyVideoLikeDelta = useCallback((videoId: string, delta: number) => {
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId ? { ...v, likes: Math.max(0, v.likes + delta) } : v
      )
    );
  }, []);

  const applyVideoBookmarkDelta = useCallback((videoId: string, delta: number) => {
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId
          ? { ...v, bookmarks: Math.max(0, v.bookmarks + delta) }
          : v
      )
    );
  }, []);

  const toggleLike = useCallback(
    (video: VideoItem, forceLike = false) => {
      const videoId = video.id;
      const currentlyLiked = likedIds.has(videoId);
      const shouldLike = forceLike ? true : !currentlyLiked;

      // Sponsored ad like: separate campaign counter, zero Points Fils
      if (video.isSponsored && video.campaignId) {
        if (!user || shouldLike === currentlyLiked) return;
        setLikedIds((prev) => {
          const next = new Set(prev);
          if (shouldLike) next.add(videoId);
          else next.delete(videoId);
          return next;
        });
        void updateCampaignCounter(
          video.campaignId,
          'likesCount',
          shouldLike ? 1 : -1
        ).catch(() => {
          setLikedIds((prev) => {
            const next = new Set(prev);
            if (currentlyLiked) next.add(videoId);
            else next.delete(videoId);
            return next;
          });
        });
        return;
      }

      if (!video.isPublished || !video.authorId) {
        setLikedIds((prev) => {
          const next = new Set(prev);
          if (shouldLike) next.add(videoId);
          else next.delete(videoId);
          return next;
        });
        return;
      }

      if (!user || shouldLike === currentlyLiked) return;
      if (likeBusyRef.current.has(videoId)) return;
      likeBusyRef.current.add(videoId);

      // Optimistic update
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (shouldLike) next.add(videoId);
        else next.delete(videoId);
        return next;
      });
      applyVideoLikeDelta(videoId, shouldLike ? 1 : -1);

      void toggleVideoLikeAtomic({
        uid: user.uid,
        videoId,
        authorId: video.authorId,
        shouldLike,
      })
        .then((res) => {
          if (!res.applied) {
            // Re-sync if remote state already matched target
            return;
          }
          if (shouldLike && video.authorId !== user.uid) {
            showToast(`+1 Point Fils pour ${video.username}`);
          }
        })
        .catch((err) => {
          // Roll back optimistic state
          setLikedIds((prev) => {
            const next = new Set(prev);
            if (currentlyLiked) next.add(videoId);
            else next.delete(videoId);
            return next;
          });
          applyVideoLikeDelta(videoId, shouldLike ? -1 : 1);
          showToast(
            getReadableErrorMessageFR(
              err,
              'Impossible d’enregistrer ton j’aime.'
            )
          );
        })
        .finally(() => {
          likeBusyRef.current.delete(videoId);
        });
    },
    [likedIds, user, applyVideoLikeDelta, showToast]
  );

  const toggleBookmark = useCallback(
    (video: VideoItem) => {
      const videoId = video.id;
      const currentlyBookmarked = bookmarkedIds.has(videoId);
      const shouldBookmark = !currentlyBookmarked;

      // Sponsored ad bookmark: separate campaign counter
      if (video.isSponsored && video.campaignId) {
        if (!user) return;
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          if (shouldBookmark) next.add(videoId);
          else next.delete(videoId);
          return next;
        });
        showToast(shouldBookmark ? 'Ajouté aux favoris' : 'Retiré des favoris');
        void updateCampaignCounter(
          video.campaignId,
          'bookmarksCount',
          shouldBookmark ? 1 : -1
        ).catch(() => {
          setBookmarkedIds((prev) => {
            const next = new Set(prev);
            if (currentlyBookmarked) next.add(videoId);
            else next.delete(videoId);
            return next;
          });
        });
        return;
      }

      if (!video.isPublished) {
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          if (shouldBookmark) {
            next.add(videoId);
            showToast('Ajouté aux favoris');
          } else {
            next.delete(videoId);
            showToast('Retiré des favoris');
          }
          return next;
        });
        return;
      }

      if (!user) return;
      if (bookmarkBusyRef.current.has(videoId)) return;
      bookmarkBusyRef.current.add(videoId);

      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        if (shouldBookmark) next.add(videoId);
        else next.delete(videoId);
        return next;
      });
      applyVideoBookmarkDelta(videoId, shouldBookmark ? 1 : -1);
      showToast(shouldBookmark ? 'Ajouté aux favoris' : 'Retiré des favoris');

      void toggleBookmarkAtomic({
        uid: user.uid,
        videoId,
        shouldBookmark,
      })
        .catch((err) => {
          setBookmarkedIds((prev) => {
            const next = new Set(prev);
            if (currentlyBookmarked) next.add(videoId);
            else next.delete(videoId);
            return next;
          });
          applyVideoBookmarkDelta(videoId, shouldBookmark ? -1 : 1);
          showToast(
            getReadableErrorMessageFR(
              err,
              'Impossible de mettre à jour les favoris.'
            )
          );
        })
        .finally(() => {
          bookmarkBusyRef.current.delete(videoId);
        });
    },
    [bookmarkedIds, user, applyVideoBookmarkDelta, showToast]
  );

  const toggleSubscribeByAuthorId = useCallback(
    async (targetAuthorId: string, usernameLabel: string) => {
      if (!targetAuthorId) return;
      if (user && targetAuthorId === user.uid) {
        showToast('C’est ta propre vidéo');
        return;
      }
      if (followBusyRef.current.has(targetAuthorId)) return;
      followBusyRef.current.add(targetAuthorId);

      const displayHandle = usernameLabel.startsWith('@')
        ? usernameLabel
        : `@${usernameLabel}`;
      const previousFollowing = followingAuthorIds.has(targetAuthorId);
      const shouldFollow = !previousFollowing;

      try {
        const session = await ensureFreshAuthSession();
        if (!session.ok) {
          if (session.reason === 'expired') {
            showToast(session.message, 4500);
            promptAuth(session.message, () => {
              void toggleSubscribeByAuthorId(targetAuthorId, usernameLabel);
            });
          } else {
            showToast(session.message, 4000);
          }
          return;
        }

        const runFollow = (uid: string) =>
          toggleFollowAtomic({
            followerId: uid,
            targetAuthorId,
            shouldFollow,
          });

        let result: { applied: boolean; isFollowing: boolean };
        try {
          result = await runFollow(session.uid);
        } catch (firstErr) {
          const firstMsg = getReadableErrorMessageFR(firstErr, '');
          const mayBeStaleSession =
            firstMsg.includes('session a expiré') ||
            firstMsg.includes('droits nécessaires');
          if (!mayBeStaleSession) {
            throw firstErr;
          }
          const refreshed = await forceRefreshAuthSession();
          if (!refreshed.ok) {
            if (refreshed.reason === 'expired') {
              showToast(refreshed.message, 4500);
              promptAuth(refreshed.message, () => {
                void toggleSubscribeByAuthorId(targetAuthorId, usernameLabel);
              });
            } else {
              showToast(refreshed.message, 4000);
            }
            return;
          }
          result = await runFollow(refreshed.uid);
        }

        setFollowingAuthorIds((prev) => {
          const next = new Set(prev);
          if (result.isFollowing) next.add(targetAuthorId);
          else next.delete(targetAuthorId);
          return next;
        });

        showToast(
          result.isFollowing
            ? `Abonné à ${displayHandle}`
            : `Désabonné de ${displayHandle}`
        );
      } catch (err) {
        setFollowingAuthorIds((prev) => {
          const next = new Set(prev);
          if (previousFollowing) next.add(targetAuthorId);
          else next.delete(targetAuthorId);
          return next;
        });
        showToast(
          getReadableErrorMessageFR(
            err,
            'Impossible de modifier cet abonnement.'
          ),
          4500
        );
      } finally {
        followBusyRef.current.delete(targetAuthorId);
      }
    },
    [user, followingAuthorIds, showToast, promptAuth]
  );

  const toggleSubscribe = useCallback(
    (video: VideoItem) => {
      if (!video.isPublished || !video.authorId) return;
      void toggleSubscribeByAuthorId(video.authorId, video.username);
    },
    [toggleSubscribeByAuthorId]
  );

  const handleAddComment = useCallback(
    async (video: VideoItem, text: string) => {
      if (video.isSponsored && video.campaignId) {
        if (!profile) {
          showToast('Profil en cours de chargement, réessaie dans un instant.');
          throw new Error('PROFILE_NOT_READY');
        }
        try {
          await addCampaignCommentAtomic({
            campaignId: video.campaignId,
            profile,
            text,
          });
          showToast('Commentaire publié');
        } catch (err) {
          showToast(
            getReadableErrorMessageFR(
              err,
              'Impossible d’envoyer ton commentaire.'
            )
          );
          throw err;
        }
        return;
      }

      if (!video.isPublished) return;

      if (!profile) {
        showToast('Profil en cours de chargement, réessaie dans un instant.');
        throw new Error('PROFILE_NOT_READY');
      }

      if (video.authorId && video.authorId !== profile.uid) {
        const blockedByAuthor = await isUserBlockedByAuthor(
          video.authorId,
          profile.uid
        );
        if (blockedByAuthor) {
          showToast('Tu ne peux pas commenter les vidéos de cet utilisateur.');
          throw new Error('BLOCKED_BY_AUTHOR');
        }
      }

      try {
        await addVideoCommentAtomic({
          videoId: video.id,
          profile,
          text,
        });
        setVideos((prev) =>
          prev.map((v) =>
            v.id === video.id
              ? {
                  ...v,
                  commentsCount: Math.max(0, (v.commentsCount ?? 0) + 1),
                }
              : v
          )
        );
        showToast('Commentaire publié');
      } catch (err) {
        showToast(
          getReadableErrorMessageFR(
            err,
            'Impossible d’envoyer ton commentaire.'
          )
        );
        throw err;
      }
    },
    [profile, showToast]
  );

  const handleDeleteComment = useCallback(
    async (video: VideoItem, commentId: string) => {
      if (video.isSponsored && video.campaignId && user) {
        try {
          await deleteCampaignCommentAtomic({
            campaignId: video.campaignId,
            commentId,
          });
          showToast('Commentaire supprimé');
        } catch (err) {
          showToast(
            getReadableErrorMessageFR(
              err,
              'Impossible de supprimer ce commentaire.'
            )
          );
        }
        return;
      }

      if (!video.isPublished || !user) return;
      try {
        await deleteVideoCommentAtomic({
          videoId: video.id,
          commentId,
        });
        setVideos((prev) =>
          prev.map((v) =>
            v.id === video.id
              ? {
                  ...v,
                  commentsCount: Math.max(0, (v.commentsCount ?? 1) - 1),
                }
              : v
          )
        );
        showToast('Commentaire supprimé');
      } catch (err) {
        showToast(
          getReadableErrorMessageFR(
            err,
            'Impossible de supprimer ce commentaire.'
          )
        );
      }
    },
    [user, showToast]
  );

  const handleToggleCommentLike = useCallback(
    (videoId: string, commentId: string) => {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === videoId
            ? {
                ...v,
                comments: v.comments.map((c) => {
                  if (c.id !== commentId) return c;
                  const liked = !c.likedByMe;
                  return {
                    ...c,
                    likedByMe: liked,
                    likes: c.likes + (liked ? 1 : -1),
                  };
                }),
              }
            : v
        )
      );
    },
    []
  );

  const recordVideoShare = useCallback((video: VideoItem) => {
    if (video.isSponsored && video.campaignId) {
      void updateCampaignCounter(video.campaignId, 'sharesCount', 1).catch(
        () => {}
      );
      return;
    }
    if (!video.isPublished) return;
    setVideos((prev) =>
      prev.map((v) =>
        v.id === video.id ? { ...v, shares: v.shares + 1 } : v
      )
    );
    void incrementVideoShares(video.id).catch(() => {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === video.id ? { ...v, shares: Math.max(0, v.shares - 1) } : v
        )
      );
    });
  }, []);

  const recordVideoLinkClick = useCallback(
    (video: VideoItem) => {
      if (!video.isPublished || !video.linkUrl) return;
      if (!user) return;
      setVideos((prev) =>
        prev.map((v) =>
          v.id === video.id
            ? { ...v, linkClicks: (v.linkClicks ?? 0) + 1 }
            : v
        )
      );
      void incrementVideoLinkClicks(video.id).catch(() => {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === video.id
              ? { ...v, linkClicks: Math.max(0, (v.linkClicks ?? 1) - 1) }
              : v
          )
        );
      });
    },
    [user]
  );

  const handleShareVideo = useCallback(
    (video: VideoItem) => {
      const shareUrl = `${window.location.origin}/#video-${video.id}`;
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        void navigator
          .share({
            title: 'Med-bint',
            text: video.caption || `Découvre cette vidéo de ${video.username} sur Med-bint`,
            url: shareUrl,
          })
          .then(() => {
            recordVideoShare(video);
            showToast('Vidéo partagée');
          })
          .catch((err: unknown) => {
            if (
              err &&
              typeof err === 'object' &&
              'name' in err &&
              err.name === 'AbortError'
            ) {
              return;
            }
            setShareOpenFor(video.id);
          });
        return;
      }
      setShareOpenFor(video.id);
    },
    [recordVideoShare, showToast]
  );

  const handleDownloadVideo = useCallback(
    (video: VideoItem) => {
      if (video.isSponsored || !video.videoUrl) return;
      const isOwner = Boolean(user && video.authorId && video.authorId === user.uid);
      const isAllowed = isOwner || (video.allowDownload ?? true);
      if (!isAllowed) {
        showToast('Téléchargement désactivé par le créateur');
        return;
      }
      if (downloadBusyRef.current) {
        showToast('Un téléchargement est déjà en cours');
        return;
      }
      downloadBusyRef.current = true;
      setDownloadingState({ videoId: video.id, progress: 5 });

      void downloadOriginalVideo({
        videoUrl: video.videoUrl,
        username: video.username,
        videoId: video.id,
        onProgress: (pct) => {
          setDownloadingState((prev) =>
            prev && prev.videoId === video.id
              ? { videoId: video.id, progress: pct }
              : prev
          );
        },
      })
        .then((outcome) => {
          if (outcome === 'downloaded') {
            showToast('Vidéo téléchargée');
          }
        })
        .catch(() => {
          // Never crash or show white screen on unexpected download error
        })
        .finally(() => {
          downloadBusyRef.current = false;
          setDownloadingState(null);
        });
    },
    [user, showToast]
  );

  const handleWatchProgress = useCallback(
    (video: VideoItem, addedSeconds: number) => {
      // Sponsored ad view: separate counter, zero earnings, zero Points Fils
      if (video.isSponsored && video.campaignId) {
        if (viewedCampaignsRef.current.has(video.campaignId)) return;
        viewedCampaignsRef.current.add(video.campaignId);
        void incrementCampaignViews(video.campaignId).catch((err) => {
          viewedCampaignsRef.current.delete(video.campaignId!);
          console.error('Could not record ad view:', err);
        });
        return;
      }

      if (!user || !video.isPublished || !video.authorId) return;
      if (video.authorId === user.uid || addedSeconds <= 0) return;

      void recordWatchProgressTransaction({
        viewerId: user.uid,
        videoId: video.id,
        authorId: video.authorId,
        addedSeconds,
      }).catch((err) => {
        console.error('Could not record watch progress:', err);
      });
    },
    [user]
  );

  const handleSelectTab = (tab: TabId) => {
    setWalletOpen(false);
    setBoostModalOpen(false);
    setAdminOpen(false);
    setSettingsOpen(false);
    setPublicProfileTarget(null);
    if (tab === 'create') {
      setIsOrbOpen(false);
      requireAuth(
        'Connecte-toi pour publier des vidéos sur Med-bint.',
        () => setCreateOpen(true)
      );
      return;
    }
    if (tab === 'messages') {
      setIsOrbOpen(false);
      requireAuth(
        'Connecte-toi pour accéder à tes messages.',
        () => {
          setCreateOpen(false);
          setActiveTab('messages');
        }
      );
      return;
    }
    if (tab !== 'home') {
      setIsOrbOpen(false);
    }
    setActiveMessageRecipient(null);
    setCreateOpen(false);
    setActiveTab(tab);
  };

  const handleFeedScroll = () => {
    if (!isOrbOpen || !feedRef.current) return;
    const root = feedRef.current;
    const slideHeight = root.clientHeight || 1;
    const currentOffset = Math.abs(root.scrollTop - activeIndex * slideHeight);
    if (currentOffset > slideHeight * 0.15) {
      setIsOrbOpen(false);
    }
  };

  const handleSwitchHomeFeedMode = (nextMode: 'for-you' | 'following') => {
    if (nextMode === homeFeedMode) return;
    setHomeFeedMode(nextMode);
    setIsPaused(false);
    setIsOrbOpen(false);
    setActiveIndex(0);
    prevActiveVideoRef.current = null;
    window.requestAnimationFrame(() => {
      if (feedRef.current) {
        feedRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
  };

  useEffect(() => {
    const targetId = pendingScrollVideoIdRef.current;
    if (!targetId || activeTab !== 'home' || homeFeedMode !== 'for-you') return;
    const idx = feedItems.findIndex((v) => v.id === targetId);
    if (idx === -1) return;
    pendingScrollVideoIdRef.current = null;
    window.requestAnimationFrame(() => {
      scrollToIndex(idx);
    });
  }, [feedItems, activeTab, homeFeedMode, scrollToIndex]);

  const handleOpenVideoFromGrid = (videoId: string) => {
    pendingScrollVideoIdRef.current = videoId;
    setHomeFeedMode('for-you');
    setActiveTab('home');
    setForYouOrderIds((prev) => {
      if (prev.includes(videoId)) return prev;
      initialCatalogIdsRef.current.add(videoId);
      return [videoId, ...prev];
    });
  };

  const commentsVideo = useMemo(
    () => feedItems.find((v) => v.id === commentsOpenFor) ?? null,
    [feedItems, commentsOpenFor]
  );

  // Live Firestore comments listener for published videos & sponsored campaigns
  useEffect(() => {
    if (!commentsVideo) {
      setActiveComments([]);
      setCommentsLoading(false);
      return;
    }

    if (commentsVideo.isSponsored && commentsVideo.campaignId) {
      setCommentsLoading(true);
      const unsubscribe = subscribeCampaignComments(
        commentsVideo.campaignId,
        (list) => {
          setActiveComments(list);
          setCommentsLoading(false);
        }
      );
      return () => unsubscribe();
    }

    if (!commentsVideo.isPublished) {
      setActiveComments([]);
      setCommentsLoading(false);
      return;
    }

    setCommentsLoading(true);
    const unsubscribe = subscribeVideoComments(commentsVideo.id, (list) => {
      setActiveComments(list);
      setCommentsLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, [commentsVideo?.id, commentsVideo?.isPublished, commentsVideo?.isSponsored, commentsVideo?.campaignId]);

  const shareVideo = useMemo(
    () => feedItems.find((v) => v.id === shareOpenFor) ?? null,
    [feedItems, shareOpenFor]
  );

  const publishedVideos = useMemo(
    () => videos.filter((v) => v.isPublished),
    [videos]
  );

  const myVideos = useMemo(() => {
    if (!profile?.uid) return [];
    return publishedVideos.filter((v) => v.authorId === profile.uid);
  }, [publishedVideos, profile?.uid]);

  const visibleComments = useMemo(() => {
    const source =
      commentsVideo?.isPublished || commentsVideo?.isSponsored
        ? activeComments
        : (commentsVideo?.comments ?? []);
    if (blockedUserIds.size === 0) return source;
    return source.filter((c) => !c.authorId || !blockedUserIds.has(c.authorId));
  }, [commentsVideo, activeComments, blockedUserIds]);

  const isFeedActuallyPlaying =
    splashPhase !== 'visible' &&
    activeTab === 'home' &&
    !isPaused &&
    !commentsOpenFor &&
    !shareOpenFor &&
    !createOpen &&
    !authModalOpen &&
    !editProfileOpen &&
    !walletOpen &&
    !boostModalOpen &&
    !adminOpen &&
    !settingsOpen &&
    !publicProfileTarget &&
    !reportTarget;

  return (
    <div className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#050507] text-white">
      <SplashScreen
        isAppReady={
          authReady &&
          !videosLoading &&
          (!user || (!profileLoading && interactionsReady))
        }
        onPhaseChange={setSplashPhase}
      />
      {/* Desktop-only ambient atmospheric wing background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden md:block transition-colors duration-700"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${(activeVideo?.ambientHex ?? '#341345')}50 0%, #050507 62%)`,
        }}
      />

      {/* Desktop left wing subtle brand anchor */}
      <aside className="pointer-events-none fixed top-10 left-10 z-10 hidden flex-col lg:flex">
        <MedBintLogo size="md" showWordmark showSignature centered={false} />
        <p className="mt-6 max-w-[210px] text-xs leading-relaxed text-white/48">
          Appuyez sur le cercle vif à droite de la vidéo pour révéler les
          actions.
        </p>
      </aside>

      {/* Desktop right wing vertical scroll controls */}
      <div className="fixed right-10 top-1/2 z-10 hidden -translate-y-1/2 flex-col items-center gap-3 lg:flex">
        <button
          type="button"
          disabled={activeIndex <= 0}
          onClick={() => scrollToIndex(activeIndex - 1)}
          aria-label="Vidéo précédente"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/8 text-white backdrop-blur-md transition-all hover:bg-white/16 disabled:opacity-25 disabled:cursor-not-allowed active:scale-92"
        >
          <ChevronUp className="h-5 w-5" />
        </button>
        <span className="text-[11px] font-medium text-white/55 tabular-nums">
          {feedItems.length > 0 ? `${activeIndex + 1} / ${feedItems.length}` : '0 / 0'}
        </span>
        <button
          type="button"
          disabled={activeIndex >= feedItems.length - 1}
          onClick={() => scrollToIndex(activeIndex + 1)}
          aria-label="Vidéo suivante"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/8 text-white backdrop-blur-md transition-all hover:bg-white/16 disabled:opacity-25 disabled:cursor-not-allowed active:scale-92"
        >
          <ChevronDown className="h-5 w-5" />
        </button>
      </div>

      {/* Main mobile-first full-screen vertical viewport */}
      <main className="relative h-[100dvh] w-full overflow-hidden bg-[#050507] md:w-[min(100vw,calc(100dvh*9/16))] md:shadow-[0_0_80px_rgba(0,0,0,0.85)]">
        {/* Minimal floating top overlay for feed (no opaque bar!) */}
        {activeTab === 'home' && (
          <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-4 pt-safe md:absolute">
            <div className="flex items-center gap-2 drop-shadow-[0_1px_10px_rgba(0,0,0,0.65)]">
              <img
                src="/assets/aistudio/IMG-20261226-WA1341_bae99191.jpg"
                alt="Logo Med-bint"
                className="h-8 w-8 aspect-square shrink-0 rounded-lg bg-[#050507] object-contain ring-1 ring-white/15"
              />
              <div className="flex flex-col leading-tight">
                <span className="font-display text-[15px] font-bold tracking-tight text-white">
                  Med-bint
                </span>
                <span className="hidden text-[9px] font-medium tracking-wide text-white/70 min-[420px]:block">
                  par Filsproduction
                </span>
              </div>
            </div>

            <nav
              aria-label="Sélection du fil"
              className="pointer-events-auto flex items-center gap-4 drop-shadow-[0_1px_10px_rgba(0,0,0,0.7)]"
            >
              <button
                type="button"
                onClick={() => handleSwitchHomeFeedMode('following')}
                className={`relative py-1.5 text-[14px] whitespace-nowrap transition-colors focus-visible:outline-none ${
                  homeFeedMode === 'following'
                    ? 'font-semibold text-white'
                    : 'font-medium text-white/60 hover:text-white/85'
                }`}
              >
                Suivis
                {homeFeedMode === 'following' && (
                  <span
                    aria-hidden="true"
                    className="bg-brand-gradient absolute inset-x-1 -bottom-0.5 h-[2.5px] rounded-full"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleSwitchHomeFeedMode('for-you')}
                className={`relative py-1.5 text-[14px] whitespace-nowrap transition-colors focus-visible:outline-none ${
                  homeFeedMode === 'for-you'
                    ? 'font-semibold text-white'
                    : 'font-medium text-white/60 hover:text-white/85'
                }`}
              >
                Pour toi
                {homeFeedMode === 'for-you' && (
                  <span
                    aria-hidden="true"
                    className="bg-brand-gradient absolute inset-x-1 -bottom-0.5 h-[2.5px] rounded-full"
                  />
                )}
              </button>
            </nav>

            {feedItems.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setIsMuted((m) => {
                    const next = !m;
                    showToast(next ? 'Son coupé' : 'Son activé');
                    return next;
                  });
                }}
                aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
                className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/55 active:scale-92 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D47]"
              >
                {isMuted ? (
                  <VolumeX className="h-5 w-5" strokeWidth={2} />
                ) : (
                  <Volume2 className="h-5 w-5 text-[#FF3D47]" strokeWidth={2} />
                )}
              </button>
            ) : (
              <div className="h-11 w-11 shrink-0" aria-hidden="true" />
            )}
          </div>
        )}

        {/* Vertical scroll-snap feed */}
        <div
          ref={feedRef}
          onScroll={handleFeedScroll}
          className="no-scrollbar h-[100dvh] w-full snap-y snap-mandatory overflow-y-scroll overscroll-y-contain"
        >
          {feedItems.map((video, index) => {
            const isActive = index === activeIndex;
            const isOwnVideo = Boolean(
              user && video.authorId && video.authorId === user.uid
            );
            const isSubscribed = Boolean(
              video.isPublished &&
                video.authorId &&
                followingAuthorIds.has(video.authorId)
            );
            const canTrackAd = Boolean(video.isSponsored && video.campaignId);
            const canTrackOrganic = Boolean(
              user &&
                video.isPublished &&
                video.authorId &&
                video.authorId !== user.uid
            );
            return (
              <VideoSlide
                key={video.id}
                video={video}
                isActive={isActive}
                isPlaying={isActive && isFeedActuallyPlaying}
                isMuted={isMuted}
                onTogglePlay={() => setIsPaused((p) => !p)}
                isOrbOpen={isActive && isOrbOpen && activeTab === 'home'}
                onToggleOrb={() => setIsOrbOpen((o) => !o)}
                isLiked={likedIds.has(video.id)}
                isBookmarked={bookmarkedIds.has(video.id)}
                isSubscribed={isSubscribed}
                isOwnVideo={isOwnVideo}
                onToggleLike={() =>
                  requireAuth(
                    'Connecte-toi pour aimer cette vidéo.',
                    () => toggleLike(video)
                  )
                }
                onDoubleTapLike={() =>
                  requireAuth(
                    'Connecte-toi pour aimer cette vidéo.',
                    () => toggleLike(video, true)
                  )
                }
                onToggleBookmark={() =>
                  requireAuth(
                    'Connecte-toi pour ajouter cette vidéo à tes favoris.',
                    () => toggleBookmark(video)
                  )
                }
                onToggleSubscribe={() =>
                  requireAuth(
                    `Connecte-toi pour t’abonner à ${video.username}.`,
                    () => toggleSubscribe(video)
                  )
                }
                onOpenComments={() =>
                  requireAuth(
                    'Connecte-toi pour lire et publier des commentaires.',
                    () => setCommentsOpenFor(video.id)
                  )
                }
                onOpenShare={() =>
                  requireAuth(
                    'Connecte-toi pour partager cette vidéo.',
                    () => handleShareVideo(video)
                  )
                }
                onDownload={
                  !video.isSponsored && video.videoUrl
                    ? () => handleDownloadVideo(video)
                    : undefined
                }
                isDownloading={downloadingState?.videoId === video.id}
                downloadProgress={
                  downloadingState?.videoId === video.id
                    ? downloadingState.progress
                    : 0
                }
                onReport={
                  !video.isSponsored && !isOwnVideo
                    ? () =>
                        requireAuth(
                          'Connecte-toi pour signaler cette vidéo.',
                          () =>
                            setReportTarget({
                              targetType: 'video',
                              targetId: video.id,
                              contentAuthorId: video.authorId ?? '',
                              contentAuthorUsername: video.username.replace(
                                /^@/,
                                ''
                              ),
                              contentPreview: video.caption,
                              contentThumbnailUrl: video.posterUrl ?? '',
                            })
                        )
                    : undefined
                }
                onOpenAuthorProfile={
                  video.isPublished && video.authorId
                    ? () => {
                        if (user && video.authorId === user.uid) {
                          setActiveTab('profile');
                          return;
                        }
                        setPublicProfileTarget({
                          userId: video.authorId!,
                          username: video.username.replace(/^@/, ''),
                          displayName: video.displayName || video.username,
                          photoURL: video.avatarUrl,
                        });
                      }
                    : undefined
                }
                onLinkClick={() => recordVideoLinkClick(video)}
                showActionOrb={activeTab === 'home'}
                canTrackWatch={canTrackAd || canTrackOrganic}
                onWatchProgress={(addedSeconds) =>
                  handleWatchProgress(video, addedSeconds)
                }
              />
            );
          })}
        </div>

        {/* Empty / loading home feed state */}
        {activeTab === 'home' && feedItems.length === 0 && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#050507] px-8 pb-20 text-center">
            {videosLoading ? (
              <div className="flex flex-col items-center gap-4">
                <MedBintLogo size="md" showWordmark showSignature centered />
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-[#C9187B]" />
              </div>
            ) : homeFeedMode === 'following' ? (
              <div className="flex max-w-xs flex-col items-center">
                <MedBintLogo size="lg" showWordmark showSignature centered />
                <p className="mt-6 text-sm leading-relaxed text-white/75">
                  {!user
                    ? 'Connecte-toi pour voir les vidéos des créateurs que tu suis.'
                    : 'Aucune vidéo de tes abonnements pour le moment.'}
                </p>
                <div className="mt-6 flex flex-col gap-2.5 w-full">
                  {!user && (
                    <button
                      type="button"
                      onClick={() =>
                        promptAuth(
                          'Connecte-toi pour retrouver les créateurs que tu suis.'
                        )
                      }
                      className="min-h-[48px] rounded-2xl bg-brand-gradient px-7 text-sm font-semibold text-white shadow-brand-glow transition-transform hover:brightness-110 active:scale-97 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      Se connecter
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSwitchHomeFeedMode('for-you')}
                    className={`min-h-[46px] rounded-2xl px-7 text-sm font-semibold transition-transform active:scale-97 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      !user
                        ? 'bg-white/10 text-white hover:bg-white/15'
                        : 'bg-brand-gradient text-white shadow-brand-glow hover:brightness-110'
                    }`}
                  >
                    Découvrir Pour toi
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex max-w-xs flex-col items-center">
                <MedBintLogo size="lg" showWordmark showSignature centered />
                <p className="mt-6 text-sm leading-relaxed text-white/75">
                  Aucune vidéo pour le moment. Sois le premier à publier !
                </p>
                <button
                  type="button"
                  onClick={() =>
                    requireAuth(
                      'Connecte-toi pour publier des vidéos sur Med-bint.',
                      () => setCreateOpen(true)
                    )
                  }
                  className="mt-6 min-h-[48px] rounded-2xl bg-brand-gradient px-7 text-sm font-semibold text-white shadow-brand-glow transition-transform hover:brightness-110 active:scale-97 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Publier
                </button>
              </div>
            )}
          </div>
        )}

        {/* Secondary navigation views */}
        {activeTab === 'discover' && (
          <DiscoverView
            videos={visibleVideos}
            onSelectVideo={handleOpenVideoFromGrid}
          />
        )}

        {activeTab === 'messages' && user && (
          <MessagesView
            currentUserId={user.uid}
            profile={profile}
            conversations={conversations}
            conversationsLoading={conversationsLoading}
            blockedUserIds={blockedUserIds}
            activeRecipient={activeMessageRecipient}
            onSelectRecipient={setActiveMessageRecipient}
            onOpenPublicProfile={(recipient) =>
              setPublicProfileTarget(recipient)
            }
            onOpenFeed={() => setActiveTab('home')}
            onNotify={showToast}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            isAuthenticated={Boolean(user)}
            profile={profile}
            profileLoading={profileLoading}
            videos={videos}
            likedIds={likedIds}
            bookmarkedIds={bookmarkedIds}
            onSelectVideo={handleOpenVideoFromGrid}
            onGoogleLogin={async () => {
              try {
                await signInWithGoogle();
                showToast('Connexion réussie');
              } catch (err) {
                const msg = getAuthErrorMessageFR(err);
                if (msg !== 'Connexion annulée.') {
                  showToast(msg);
                }
              }
            }}
            onOpenEmailAuth={() =>
              promptAuth(
                'Connecte-toi ou crée un compte avec ton adresse e-mail.',
                undefined,
                'email-signup'
              )
            }
            onEditProfile={() => setEditProfileOpen(true)}
            onOpenWallet={() => setWalletOpen(true)}
            onBoostVideo={(videoId) => {
              setBoostInitialVideoId(videoId);
              setBoostModalOpen(true);
            }}
            isAdmin={isAdmin}
            onOpenAdmin={() => {
              if (isAdmin) {
                setWalletOpen(false);
                setBoostModalOpen(false);
                setSettingsOpen(false);
                setAdminOpen(true);
              } else {
                setAdminOpen(false);
                setActiveTab('home');
              }
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onSignOut={async () => {
              setWalletOpen(false);
              setBoostModalOpen(false);
              setAdminOpen(false);
              setSettingsOpen(false);
              setPublicProfileTarget(null);
              setReportTarget(null);
              setActiveMessageRecipient(null);
              await signOutUser();
              showToast('Tu es déconnecté');
            }}
          />
        )}

        {walletOpen && user && (
          <WalletView
            profile={profile}
            myVideos={myVideos}
            onClose={() => setWalletOpen(false)}
            onSelectVideo={(videoId) => {
              setWalletOpen(false);
              handleOpenVideoFromGrid(videoId);
            }}
            onOpenBoost={(videoId) => {
              setWalletOpen(false);
              setBoostInitialVideoId(videoId ?? null);
              setBoostModalOpen(true);
            }}
            onNotify={showToast}
          />
        )}

        {adminOpen && user && isAdmin && (
          <AdminView
            adminUid={user.uid}
            userEmail={user.email}
            publishedVideos={publishedVideos}
            campaigns={campaigns}
            onClose={() => setAdminOpen(false)}
            onUnauthorized={() => {
              setAdminOpen(false);
              setActiveTab('home');
            }}
            onNotify={showToast}
          />
        )}

        {/* Semi-transparent 5-tab bottom navigation bar */}
        <BottomNav
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          hasUnreadMessages={unreadMessagesCount > 0}
          unreadCount={unreadMessagesCount}
        />

        {/* Sheets */}
        <CommentsSheet
          isOpen={Boolean(commentsVideo)}
          onClose={() => setCommentsOpenFor(null)}
          comments={visibleComments}
          totalCount={
            commentsVideo?.isPublished || commentsVideo?.isSponsored
              ? (commentsVideo.commentsCount ?? visibleComments.length)
              : visibleComments.length
          }
          loading={Boolean(
            (commentsVideo?.isPublished || commentsVideo?.isSponsored) &&
              commentsLoading
          )}
          isPublishedVideo={Boolean(
            commentsVideo?.isPublished || commentsVideo?.isSponsored
          )}
          currentUserId={user?.uid}
          videoAuthorId={
            commentsVideo?.isSponsored
              ? isAdmin
                ? user?.uid
                : null
              : commentsVideo?.authorId
          }
          onAddComment={(text) => {
            if (commentsVideo) return handleAddComment(commentsVideo, text);
          }}
          onDeleteComment={(commentId) => {
            if (commentsVideo) {
              return handleDeleteComment(commentsVideo, commentId);
            }
          }}
          onReportComment={
            commentsVideo
              ? (comment) =>
                  requireAuth(
                    'Connecte-toi pour signaler ce commentaire.',
                    () =>
                      setReportTarget({
                        targetType: 'comment',
                        targetId: comment.id,
                        parentVideoId: commentsVideo.isSponsored
                          ? (commentsVideo.campaignId ?? '')
                          : commentsVideo.id,
                        isSponsoredParent: Boolean(commentsVideo.isSponsored),
                        contentAuthorId: comment.authorId ?? '',
                        contentAuthorUsername: (
                          comment.handle || comment.author
                        ).replace(/^@/, ''),
                        contentPreview: comment.text,
                        contentThumbnailUrl: commentsVideo.posterUrl ?? '',
                      })
                  )
              : undefined
          }
          onToggleCommentLike={(commentId) => {
            if (commentsVideo) {
              handleToggleCommentLike(commentsVideo.id, commentId);
            }
          }}
        />

        <ShareSheet
          isOpen={Boolean(shareVideo)}
          onClose={() => setShareOpenFor(null)}
          video={shareVideo}
          onShared={(msg) => {
            if (shareVideo) recordVideoShare(shareVideo);
            showToast(msg);
          }}
        />

        <PublishModal
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          onPublished={(newVideo) => {
            setCreateOpen(false);
            initialCatalogIdsRef.current.add(newVideo.id);
            setVideos((prev) => [
              newVideo,
              ...prev.filter((v) => v.id !== newVideo.id),
            ]);
            setForYouOrderIds((prev) => [
              newVideo.id,
              ...prev.filter((id) => id !== newVideo.id),
            ]);
            setHomeFeedMode('for-you');
            setActiveTab('home');
            setIsPaused(false);
            setIsOrbOpen(false);
            setActiveIndex(0);
            prevActiveVideoRef.current = { id: newVideo.id, index: 0 };
            window.requestAnimationFrame(() => {
              if (feedRef.current) {
                feedRef.current.scrollTo({ top: 0, behavior: 'smooth' });
              }
            });
            showToast('Vidéo publiée !');
          }}
        />

        <AuthModal
          isOpen={authModalOpen}
          initialView={authModalView}
          reason={authModalReason}
          onClose={() => {
            setAuthModalOpen(false);
            pendingActionRef.current = null;
          }}
          onAuthenticated={() => {
            setAuthModalOpen(false);
            const action = pendingActionRef.current;
            pendingActionRef.current = null;
            showToast('Connexion réussie');
            if (action) action();
          }}
        />

        <EditProfileModal
          isOpen={editProfileOpen}
          profile={profile}
          onClose={() => setEditProfileOpen(false)}
          onSaved={() => showToast('Profil mis à jour')}
        />

        <BoostModal
          isOpen={boostModalOpen && Boolean(user)}
          profile={profile}
          myVideos={myVideos}
          initialVideoId={boostInitialVideoId}
          onClose={() => setBoostModalOpen(false)}
          onBoosted={(videoId, boostedUntil) => {
            setVideos((prev) =>
              prev.map((v) =>
                v.id === videoId ? { ...v, boostedUntil } : v
              )
            );
            setNowMs(Date.now());
            setBoostModalOpen(false);
            showToast('Boost activé !');
          }}
        />

        {settingsOpen && user && (
          <SettingsView
            firebaseUser={user}
            profile={profile}
            blockedUsers={blockedUsers}
            knownVideoIds={publishedVideos.map((v) => v.id)}
            onClose={() => setSettingsOpen(false)}
            onEditProfile={() => {
              setSettingsOpen(false);
              setEditProfileOpen(true);
            }}
            onSignOut={async () => {
              setWalletOpen(false);
              setBoostModalOpen(false);
              setAdminOpen(false);
              setSettingsOpen(false);
              setPublicProfileTarget(null);
              setReportTarget(null);
              setActiveMessageRecipient(null);
              await signOutUser();
              showToast('Tu es déconnecté');
            }}
            onAccountDeleted={() => {
              setWalletOpen(false);
              setBoostModalOpen(false);
              setAdminOpen(false);
              setSettingsOpen(false);
              setPublicProfileTarget(null);
              setReportTarget(null);
              setActiveMessageRecipient(null);
              setActiveTab('home');
              showToast('Ton compte a été supprimé');
            }}
            onNotify={showToast}
          />
        )}

        <PublicProfileModal
          target={publicProfileTarget}
          videos={publishedVideos}
          isBlocked={Boolean(
            publicProfileTarget &&
              blockedUserIds.has(publicProfileTarget.userId)
          )}
          isSubscribed={Boolean(
            publicProfileTarget &&
              followingAuthorIds.has(publicProfileTarget.userId)
          )}
          onClose={() => setPublicProfileTarget(null)}
          onSelectVideo={(videoId) => {
            setPublicProfileTarget(null);
            handleOpenVideoFromGrid(videoId);
          }}
          onToggleSubscribe={() => {
            if (!publicProfileTarget) return;
            requireAuth(
              `Connecte-toi pour t’abonner à @${publicProfileTarget.username}.`,
              () =>
                void toggleSubscribeByAuthorId(
                  publicProfileTarget.userId,
                  `@${publicProfileTarget.username}`
                )
            );
          }}
          onMessageUser={(info) => {
            requireAuth(
              `Connecte-toi pour écrire à @${info.username}.`,
              () => {
                setPublicProfileTarget(null);
                setActiveMessageRecipient(info);
                setActiveTab('messages');
              }
            );
          }}
          onReportUser={(info) => {
            requireAuth('Connecte-toi pour signaler cet utilisateur.', () =>
              setReportTarget({
                targetType: 'user',
                targetId: info.userId,
                contentAuthorId: info.userId,
                contentAuthorUsername: info.username,
                contentPreview: info.bio || `@${info.username}`,
                contentThumbnailUrl: info.photoURL ?? '',
              })
            );
          }}
          onConfirmBlock={async (info) => {
            if (!user) {
              promptAuth('Connecte-toi pour bloquer un utilisateur.');
              return;
            }
            try {
              await blockUser({
                blockerUid: user.uid,
                targetUid: info.userId,
                targetUsername: info.username,
                targetDisplayName: info.displayName,
                targetPhotoURL: info.photoURL ?? '',
              });
              setPublicProfileTarget(null);
              showToast(`@${info.username} a été bloqué`);
            } catch (err) {
              showToast(
                getReadableErrorMessageFR(
                  err,
                  'Impossible de bloquer cet utilisateur.'
                )
              );
            }
          }}
          onUnblock={async (targetUserId) => {
            if (!user) return;
            try {
              await unblockUser(user.uid, targetUserId);
              showToast('Utilisateur débloqué');
            } catch (err) {
              showToast(
                getReadableErrorMessageFR(
                  err,
                  'Impossible de débloquer cet utilisateur.'
                )
              );
            }
          }}
        />

        <ReportModal
          target={reportTarget}
          reporter={profile}
          onClose={() => setReportTarget(null)}
          onSubmitted={(msg) => showToast(msg)}
        />

        {/* Transient top toast */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="animate-toast-in pointer-events-none fixed top-16 left-1/2 z-50 w-max max-w-[min(92vw,380px)] rounded-2xl bg-[#111116]/95 px-4 py-2.5 text-center text-xs font-medium leading-snug text-white backdrop-blur-xl ring-1 ring-white/15 shadow-lg break-words md:absolute"
          >
            {toastMessage}
          </div>
        )}
      </main>
    </div>
  );
}
