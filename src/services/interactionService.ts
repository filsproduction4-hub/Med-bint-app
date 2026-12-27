import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { CommentItem, UserProfile } from '../types';
import {
  computeVideoEarningsCfa,
  isWithdrawalsEligible,
  roundTo,
  VIEW_THRESHOLD_SECONDS,
} from '../utils/monetization';

export const COMMENT_MAX_LENGTH = 300;

export interface UserInteractionState {
  likedVideoIds: Set<string>;
  bookmarkedVideoIds: Set<string>;
  followingAuthorIds: Set<string>;
}

/**
 * Loads all persisted likes, bookmarks, and follows for the signed-in user.
 * Bounded to 100 items per collection for quota efficiency.
 */
export async function loadUserInteractions(
  uid: string
): Promise<UserInteractionState> {
  const likedVideoIds = new Set<string>();
  const bookmarkedVideoIds = new Set<string>();
  const followingAuthorIds = new Set<string>();

  try {
    const [likesSnap, bookmarksSnap, followsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'likes'), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'bookmarks'), limit(100))),
      getDocs(
        query(
          collection(db, 'follows'),
          where('followerId', '==', uid),
          limit(100)
        )
      ),
    ]);

    likesSnap.forEach((d) => likedVideoIds.add(d.id));
    bookmarksSnap.forEach((d) => bookmarkedVideoIds.add(d.id));
    followsSnap.forEach((d) => {
      const target = d.data()?.followingId;
      if (typeof target === 'string' && target) {
        followingAuthorIds.add(target);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/interactions`);
  }

  return { likedVideoIds, bookmarkedVideoIds, followingAuthorIds };
}

export function subscribeUserLikes(
  uid: string,
  onChange: (likedIds: Set<string>) => void
): Unsubscribe {
  const path = `users/${uid}/likes`;
  const q = query(collection(db, 'users', uid, 'likes'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const next = new Set<string>();
      snap.forEach((d) => next.add(d.id));
      onChange(next);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserBookmarks(
  uid: string,
  onChange: (bookmarkedIds: Set<string>) => void
): Unsubscribe {
  const path = `users/${uid}/bookmarks`;
  const q = query(collection(db, 'users', uid, 'bookmarks'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const next = new Set<string>();
      snap.forEach((d) => next.add(d.id));
      onChange(next);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserFollows(
  uid: string,
  onChange: (followingAuthorIds: Set<string>) => void
): Unsubscribe {
  const path = `follows/${uid}`;
  const q = query(
    collection(db, 'follows'),
    where('followerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const next = new Set<string>();
      snap.forEach((d) => {
        const target = d.data()?.followingId;
        if (typeof target === 'string' && target) {
          next.add(target);
        }
      });
      onChange(next);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Atomically likes or unlikes a published video.
 * - Strictly 1 like per user per video (doc ID = videoId in users/{uid}/likes).
 * - If liking another user's video: author receives +1 Point Fils & +1 likesReceived,
 *   traced in immutable collection `points_historique`.
 * - Removing a like deducts -1 Point Fils & -1 likesReceived, traced in `points_historique`.
 * - Liking your own video awards 0 Points Fils.
 */
export async function toggleVideoLikeAtomic(params: {
  uid: string;
  videoId: string;
  authorId: string;
  shouldLike: boolean;
}): Promise<{ applied: boolean; delta: 1 | -1 | 0 }> {
  const { uid, videoId, authorId, shouldLike } = params;
  const likeRef = doc(db, 'users', uid, 'likes', videoId);
  const videoRef = doc(db, 'videos', videoId);

  try {
    const existingLike = await getDoc(likeRef);
    const alreadyLiked = existingLike.exists();

    if (shouldLike && alreadyLiked) {
      return { applied: false, delta: 0 };
    }
    if (!shouldLike && !alreadyLiked) {
      return { applied: false, delta: 0 };
    }

    const batch = writeBatch(db);
    const isSelfVideo = authorId === uid;

    if (shouldLike) {
      batch.set(likeRef, {
        userId: uid,
        videoId,
        authorId,
        createdAt: serverTimestamp(),
      });
      batch.update(videoRef, {
        likesCount: increment(1),
      });

      if (!isSelfVideo && authorId) {
        const eventRef = doc(collection(db, 'points_historique'));
        batch.set(eventRef, {
          authorId,
          likerId: uid,
          videoId,
          delta: 1,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', authorId), {
          pointsFils: increment(1),
          likesReceived: increment(1),
          lastPointEventId: eventRef.id,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      return { applied: true, delta: 1 };
    } else {
      batch.delete(likeRef);
      batch.update(videoRef, {
        likesCount: increment(-1),
      });

      if (!isSelfVideo && authorId) {
        const eventRef = doc(collection(db, 'points_historique'));
        batch.set(eventRef, {
          authorId,
          likerId: uid,
          videoId,
          delta: -1,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', authorId), {
          pointsFils: increment(-1),
          likesReceived: increment(-1),
          lastPointEventId: eventRef.id,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      return { applied: true, delta: -1 };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videos/${videoId}/like`);
  }
}

/**
 * Atomically follows or unfollows another user.
 * Updates both author's `followersCount` and current user's `followingCount`.
 */
export async function toggleFollowAtomic(params: {
  followerId: string;
  targetAuthorId: string;
  shouldFollow: boolean;
}): Promise<{ applied: boolean; isFollowing: boolean }> {
  const { followerId, targetAuthorId, shouldFollow } = params;
  if (!targetAuthorId || followerId === targetAuthorId) {
    return { applied: false, isFollowing: false };
  }

  const followId = `${followerId}_${targetAuthorId}`;
  const followRef = doc(db, 'follows', followId);
  const targetUserRef = doc(db, 'users', targetAuthorId);
  const selfUserRef = doc(db, 'users', followerId);

  try {
    return await runTransaction(db, async (tx) => {
      const [existing, targetSnap, selfSnap] = await Promise.all([
        tx.get(followRef),
        tx.get(targetUserRef),
        tx.get(selfUserRef),
      ]);
      const alreadyFollowing = existing.exists();

      if (shouldFollow && alreadyFollowing) {
        return { applied: false, isFollowing: true };
      }
      if (!shouldFollow && !alreadyFollowing) {
        return { applied: false, isFollowing: false };
      }

      if (shouldFollow) {
        if (!targetSnap.exists() || !selfSnap.exists()) {
          throw new Error('USER_PROFILE_NOT_FOUND');
        }
        const targetData = targetSnap.data();
        const selfData = selfSnap.data();
        const prevFollowers = Math.max(
          0,
          Math.floor(Number(targetData.followersCount ?? 0))
        );
        const prevSelfFollowing = Math.max(
          0,
          Math.floor(Number(selfData.followingCount ?? 0))
        );
        const prevWatchHours = Number(targetData.watchHours ?? 0);
        const prevUnlocked = Boolean(targetData.withdrawalsUnlocked);
        const nextFollowers = prevFollowers + 1;
        const nextSelfFollowing = prevSelfFollowing + 1;
        const nextUnlocked =
          prevUnlocked || isWithdrawalsEligible(nextFollowers, prevWatchHours);

        tx.set(followRef, {
          followerId,
          followingId: targetAuthorId,
          createdAt: serverTimestamp(),
        });

        const targetUpdate: Record<string, unknown> = {
          followersCount: nextFollowers,
          lastFollowId: followId,
          updatedAt: serverTimestamp(),
        };
        if (!prevUnlocked && nextUnlocked) {
          targetUpdate.withdrawalsUnlocked = true;
        }
        tx.update(targetUserRef, targetUpdate);

        tx.update(selfUserRef, {
          followingCount: nextSelfFollowing,
          lastFollowId: followId,
          updatedAt: serverTimestamp(),
        });
        return { applied: true, isFollowing: true };
      } else {
        tx.delete(followRef);
        if (targetSnap.exists()) {
          const prevFollowers = Math.max(
            0,
            Math.floor(Number(targetSnap.data().followersCount ?? 0))
          );
          tx.update(targetUserRef, {
            followersCount: Math.max(0, prevFollowers - 1),
            lastFollowId: followId,
            updatedAt: serverTimestamp(),
          });
        }
        if (selfSnap.exists()) {
          const prevSelfFollowing = Math.max(
            0,
            Math.floor(Number(selfSnap.data().followingCount ?? 0))
          );
          tx.update(selfUserRef, {
            followingCount: Math.max(0, prevSelfFollowing - 1),
            lastFollowId: followId,
            updatedAt: serverTimestamp(),
          });
        }
        return { applied: true, isFollowing: false };
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'USER_PROFILE_NOT_FOUND') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

/**
 * Atomically bookmarks or unbookmarks a published video.
 */
export async function toggleBookmarkAtomic(params: {
  uid: string;
  videoId: string;
  shouldBookmark: boolean;
}): Promise<{ applied: boolean }> {
  const { uid, videoId, shouldBookmark } = params;
  const bookmarkRef = doc(db, 'users', uid, 'bookmarks', videoId);
  const videoRef = doc(db, 'videos', videoId);

  try {
    const existing = await getDoc(bookmarkRef);
    const alreadyBookmarked = existing.exists();

    if (shouldBookmark && alreadyBookmarked) return { applied: false };
    if (!shouldBookmark && !alreadyBookmarked) return { applied: false };

    const batch = writeBatch(db);
    if (shouldBookmark) {
      batch.set(bookmarkRef, {
        userId: uid,
        videoId,
        createdAt: serverTimestamp(),
      });
      batch.update(videoRef, {
        bookmarksCount: increment(1),
      });
    } else {
      batch.delete(bookmarkRef);
      batch.update(videoRef, {
        bookmarksCount: increment(-1),
      });
    }

    await batch.commit();
    return { applied: true };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${uid}/bookmarks/${videoId}`
    );
  }
}

/**
 * Increments the share counter of a published video by +1.
 */
export async function incrementVideoShares(videoId: string): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      sharesCount: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function incrementVideoLinkClicks(videoId: string): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      linkClicks: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function formatRelativeFR(date: Date | null): string {
  if (!date) return 'À l’instant';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'À l’instant';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Il y a ${days} j`;
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function mapCommentDoc(id: string, data: Record<string, unknown>): CommentItem {
  const rawUser = String(data.authorUsername ?? 'membre').replace(/^@+/, '');
  const createdAt =
    data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
  const photoUrl = String(data.authorPhotoURL ?? '');

  return {
    id,
    author: `@${rawUser}`,
    handle: `@${rawUser}`,
    authorId: String(data.authorId ?? ''),
    avatarInitials: rawUser.slice(0, 2).toUpperCase() || 'MB',
    avatarColor: '#FF3D47',
    avatarUrl: photoUrl || undefined,
    text: String(data.text ?? ''),
    timeAgo: formatRelativeFR(createdAt),
    likes: 0,
  };
}

/**
 * Live listener for comments under a published video.
 */
export function subscribeVideoComments(
  videoId: string,
  onChange: (comments: CommentItem[]) => void
): Unsubscribe {
  const path = `videos/${videoId}/comments`;
  const q = query(
    collection(db, 'videos', videoId, 'comments'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapCommentDoc(d.id, d.data() as Record<string, unknown>)
      );
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Atomically adds a comment and increments parent video's `commentsCount`.
 */
export async function addVideoCommentAtomic(params: {
  videoId: string;
  profile: UserProfile;
  text: string;
}): Promise<CommentItem> {
  const { videoId, profile } = params;
  const cleaned = params.text.trim().slice(0, COMMENT_MAX_LENGTH);
  if (!cleaned) {
    throw new Error('COMMENT_EMPTY');
  }

  const commentRef = doc(collection(db, 'videos', videoId, 'comments'));
  const videoRef = doc(db, 'videos', videoId);
  const photoURL =
    profile.photoURL && profile.photoURL.startsWith('https://')
      ? profile.photoURL.slice(0, 500)
      : '';

  const batch = writeBatch(db);
  batch.set(commentRef, {
    videoId,
    authorId: profile.uid,
    authorUsername: profile.username,
    authorPhotoURL: photoURL,
    text: cleaned,
    createdAt: serverTimestamp(),
  });
  batch.update(videoRef, {
    commentsCount: increment(1),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `videos/${videoId}/comments/${commentRef.id}`
    );
  }

  return mapCommentDoc(commentRef.id, {
    authorId: profile.uid,
    authorUsername: profile.username,
    authorPhotoURL: photoURL,
    text: cleaned,
    createdAt: Timestamp.now(),
  });
}

/**
 * Atomically deletes a comment and decrements parent video's `commentsCount`.
 * Allowed by Firestore rules for the comment author OR the video author.
 */
export async function deleteVideoCommentAtomic(params: {
  videoId: string;
  commentId: string;
}): Promise<void> {
  const { videoId, commentId } = params;
  const commentRef = doc(db, 'videos', videoId, 'comments', commentId);
  const videoRef = doc(db, 'videos', videoId);

  const batch = writeBatch(db);
  batch.delete(commentRef);
  batch.update(videoRef, {
    commentsCount: increment(-1),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `videos/${videoId}/comments/${commentId}`
    );
  }
}

export interface WatchProgressResult {
  applied: boolean;
  viewCounted: boolean;
  totalWatchedForViewer: number;
  cappedDuration: number;
  newViewsCount: number;
  newEarningsCfa: number;
  newTotalWatchSeconds: number;
}

/**
 * Atomically records real watch seconds (strictly capped at the video duration)
 * and counts at most 1 permanent view per signed-in non-author user once >= 5s
 * have been watched. Updates cumulative earnings and permanent withdrawal unlock
 * on the author's profile document in the same transaction.
 */
export async function recordWatchProgressTransaction(params: {
  viewerId: string;
  videoId: string;
  authorId: string;
  addedSeconds: number;
}): Promise<WatchProgressResult> {
  const { viewerId, videoId, authorId, addedSeconds } = params;
  if (
    !viewerId ||
    !videoId ||
    !authorId ||
    viewerId === authorId ||
    !Number.isFinite(addedSeconds) ||
    addedSeconds <= 0
  ) {
    return {
      applied: false,
      viewCounted: false,
      totalWatchedForViewer: 0,
      cappedDuration: 0,
      newViewsCount: 0,
      newEarningsCfa: 0,
      newTotalWatchSeconds: 0,
    };
  }

  const videoRef = doc(db, 'videos', videoId);
  const viewRef = doc(db, 'videos', videoId, 'views', viewerId);
  const authorRef = doc(db, 'users', authorId);

  try {
    return await runTransaction(db, async (tx) => {
      const [videoSnap, viewSnap, authorSnap] = await Promise.all([
        tx.get(videoRef),
        tx.get(viewRef),
        tx.get(authorRef),
      ]);

      if (!videoSnap.exists() || !authorSnap.exists()) {
        return {
          applied: false,
          viewCounted: false,
          totalWatchedForViewer: 0,
          cappedDuration: 0,
          newViewsCount: 0,
          newEarningsCfa: 0,
          newTotalWatchSeconds: 0,
        };
      }

      const videoData = videoSnap.data();
      const authorData = authorSnap.data();
      const duration = Math.min(30, Math.max(0.1, Number(videoData.duration ?? 30)));
      const prevViews = Math.max(0, Math.floor(Number(videoData.viewsCount ?? 0)));
      const prevVideoWatchSec = Math.max(
        0,
        Number(videoData.totalWatchSeconds ?? 0)
      );
      const prevEarnings = Math.max(0, Number(videoData.earningsCfa ?? 0));

      const viewExists = viewSnap.exists();
      const prevWatched = viewExists
        ? Math.max(0, Number(viewSnap.data().watchedSeconds ?? 0))
        : 0;
      const prevCounted = viewExists ? Boolean(viewSnap.data().counted) : false;

      const nextWatched = roundTo(
        Math.min(duration, prevWatched + addedSeconds),
        2
      );
      const deltaSec = roundTo(Math.max(0, nextWatched - prevWatched), 2);
      const shouldCountView =
        !prevCounted && nextWatched >= VIEW_THRESHOLD_SECONDS;

      if (deltaSec < 0.05 && !shouldCountView) {
        return {
          applied: false,
          viewCounted: prevCounted,
          totalWatchedForViewer: prevWatched,
          cappedDuration: duration,
          newViewsCount: prevViews,
          newEarningsCfa: prevEarnings,
          newTotalWatchSeconds: prevVideoWatchSec,
        };
      }

      const nextCounted = prevCounted || shouldCountView;
      const nextViews = prevViews + (shouldCountView ? 1 : 0);
      const oldTierEarnings = computeVideoEarningsCfa(prevViews);
      const newTierEarnings = computeVideoEarningsCfa(nextViews);
      const earningsDelta = roundTo(
        Math.max(0, newTierEarnings - oldTierEarnings),
        2
      );
      const nextVideoEarnings = shouldCountView
        ? roundTo(Math.max(prevEarnings, newTierEarnings), 2)
        : prevEarnings;
      const nextVideoWatchSec = roundTo(prevVideoWatchSec + deltaSec, 2);

      const prevAuthorBalance = Math.max(0, Number(authorData.balanceCfa ?? 0));
      const prevAuthorWatchHours = Math.max(0, Number(authorData.watchHours ?? 0));
      const prevAuthorFollowers = Math.max(
        0,
        Math.floor(Number(authorData.followersCount ?? 0))
      );
      const prevUnlocked = Boolean(authorData.withdrawalsUnlocked);

      const nextAuthorBalance = roundTo(prevAuthorBalance + earningsDelta, 2);
      const nextAuthorWatchHours = roundTo(
        prevAuthorWatchHours + deltaSec / 3600,
        6
      );
      const nextUnlocked =
        prevUnlocked ||
        isWithdrawalsEligible(prevAuthorFollowers, nextAuthorWatchHours);

      if (viewExists) {
        tx.update(viewRef, {
          watchedSeconds: nextWatched,
          counted: nextCounted,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(viewRef, {
          userId: viewerId,
          videoId,
          authorId,
          watchedSeconds: nextWatched,
          counted: nextCounted,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(videoRef, {
        viewsCount: nextViews,
        totalWatchSeconds: nextVideoWatchSec,
        earningsCfa: nextVideoEarnings,
      });

      const authorPatch: Record<string, unknown> = {
        watchHours: nextAuthorWatchHours,
        balanceCfa: nextAuthorBalance,
        withdrawalsUnlocked: nextUnlocked,
        lastViewVideoId: videoId,
        updatedAt: serverTimestamp(),
      };
      tx.update(authorRef, authorPatch);

      return {
        applied: true,
        viewCounted: nextCounted,
        totalWatchedForViewer: nextWatched,
        cappedDuration: duration,
        newViewsCount: nextViews,
        newEarningsCfa: nextVideoEarnings,
        newTotalWatchSeconds: nextVideoWatchSec,
      };
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `videos/${videoId}/views/${viewerId}`
    );
  }
}

/**
 * Permanently flips `withdrawalsUnlocked` to true when the signed-in owner
 * already meets both thresholds (>= 100 followers & >= 50 watch hours).
 */
export async function unlockWithdrawalsIfEligible(uid: string): Promise<boolean> {
  const userRef = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return false;
      const data = snap.data();
      if (Boolean(data.withdrawalsUnlocked)) return true;
      const followers = Number(data.followersCount ?? 0);
      const watchHours = Number(data.watchHours ?? 0);
      if (!isWithdrawalsEligible(followers, watchHours)) return false;

      tx.update(userRef, {
        withdrawalsUnlocked: true,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

