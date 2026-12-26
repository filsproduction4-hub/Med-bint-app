import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { sanitizeDestinationUrl } from '../config/admin';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CommentItem,
  SponsoredCampaign,
  UserProfile,
  VideoItem,
} from '../types';
import { purgeVideoAndRelatedData } from './moderationService';
import { MAX_CAPTION_LENGTH, MAX_VIDEO_DURATION_SEC } from './videoService';

const CAMPAIGNS_COL = 'sponsored_campaigns';
export const AD_INTERVAL_IN_FEED = 8;

function toDate(v: unknown): Date | null {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return null;
}

function mapCampaignDoc(
  id: string,
  data: Record<string, unknown>
): SponsoredCampaign {
  const startDate = toDate(data.startDate) ?? new Date();
  const endDate = toDate(data.endDate) ?? new Date();

  return {
    id,
    advertiserName: String(data.advertiserName ?? 'Annonceur'),
    caption: String(data.caption ?? ''),
    videoUrl: String(data.videoUrl ?? ''),
    thumbnailUrl: String(data.thumbnailUrl ?? ''),
    duration: Number(data.duration ?? 15),
    destinationUrl: String(data.destinationUrl ?? ''),
    startDate,
    endDate,
    active: Boolean(data.active),
    viewsCount: Math.max(0, Math.floor(Number(data.viewsCount ?? 0))),
    likesCount: Math.max(0, Math.floor(Number(data.likesCount ?? 0))),
    commentsCount: Math.max(0, Math.floor(Number(data.commentsCount ?? 0))),
    bookmarksCount: Math.max(0, Math.floor(Number(data.bookmarksCount ?? 0))),
    sharesCount: Math.max(0, Math.floor(Number(data.sharesCount ?? 0))),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export function isCampaignCurrentlyActive(
  campaign: SponsoredCampaign,
  now = new Date()
): boolean {
  if (!campaign.active) return false;
  return (
    now.getTime() >= campaign.startDate.getTime() &&
    now.getTime() <= campaign.endDate.getTime()
  );
}

export function campaignToVideoItem(
  campaign: SponsoredCampaign,
  slotKey: string
): VideoItem {
  const safeName = campaign.advertiserName.trim() || 'Annonceur';
  const tags = (campaign.caption.match(/#[\p{L}\p{N}_-]+/gu) ?? [])
    .slice(0, 6)
    .join(' ');

  return {
    id: slotKey,
    isSponsored: true,
    sponsored: true,
    campaignId: campaign.id,
    advertiserName: safeName,
    destinationUrl: campaign.destinationUrl || '',
    username: safeName,
    displayName: 'Sponsorisé',
    avatarInitials: safeName.slice(0, 2).toUpperCase() || 'SP',
    avatarBg: 'linear-gradient(135deg, #FF3D47 0%, #6b131a 100%)',
    caption: campaign.caption,
    tags,
    category: 'Sponsorisé',
    audioTitle: `Contenu sponsorisé — ${safeName}`,
    posterUrl: campaign.thumbnailUrl,
    videoUrl: campaign.videoUrl,
    fallbackGradient: 'linear-gradient(180deg, #16161d 0%, #050507 100%)',
    ambientHex: '#3a1a1f',
    durationSec: Math.min(MAX_VIDEO_DURATION_SEC, Math.max(1, campaign.duration)),
    atmosphere: 'dust',
    motion: 'dolly-in',
    likes: campaign.likesCount,
    comments: [],
    commentsCount: campaign.commentsCount,
    bookmarks: campaign.bookmarksCount,
    shares: campaign.sharesCount,
    location: 'Sponsorisé',
    viewsCount: campaign.viewsCount,
    createdAt: campaign.createdAt,
  };
}

/**
 * Live listener for sponsored campaigns (used by both the feed and Admin panel).
 */
export function subscribeCampaigns(
  onChange: (campaigns: SponsoredCampaign[]) => void
): Unsubscribe {
  const q = query(
    collection(db, CAMPAIGNS_COL),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) =>
          mapCampaignDoc(d.id, d.data() as Record<string, unknown>)
        )
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, CAMPAIGNS_COL);
    }
  );
}

export async function createSponsoredCampaign(params: {
  adminUid: string;
  advertiserName: string;
  caption: string;
  videoUrl: string;
  thumbnailUrl: string;
  duration: number;
  destinationUrl: string;
  startDate: Date;
  endDate: Date;
  active: boolean;
}): Promise<SponsoredCampaign> {
  const campaignRef = doc(collection(db, CAMPAIGNS_COL));
  const cleanName = params.advertiserName.trim().slice(0, 60);
  const cleanCaption = params.caption.trim().slice(0, MAX_CAPTION_LENGTH);
  const cleanUrl = sanitizeDestinationUrl(params.destinationUrl);
  const roundedDuration = Math.min(
    MAX_VIDEO_DURATION_SEC,
    Math.max(0.1, Math.round(params.duration * 100) / 100)
  );

  // Normalize start to 00:00:00 and end to 23:59:59 local time
  const start = new Date(params.startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(params.endDate);
  end.setHours(23, 59, 59, 999);

  const payload = {
    advertiserName: cleanName,
    caption: cleanCaption,
    videoUrl: params.videoUrl,
    thumbnailUrl: params.thumbnailUrl,
    duration: roundedDuration,
    destinationUrl: cleanUrl,
    startDate: Timestamp.fromDate(start),
    endDate: Timestamp.fromDate(end),
    active: params.active,
    viewsCount: 0,
    likesCount: 0,
    commentsCount: 0,
    bookmarksCount: 0,
    sharesCount: 0,
    createdBy: params.adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(campaignRef, payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${CAMPAIGNS_COL}/${campaignRef.id}`
    );
  }

  return mapCampaignDoc(campaignRef.id, {
    ...payload,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

export async function toggleCampaignActive(
  campaignId: string,
  active: boolean
): Promise<void> {
  const path = `${CAMPAIGNS_COL}/${campaignId}`;
  try {
    await updateDoc(doc(db, CAMPAIGNS_COL, campaignId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSponsoredCampaign(
  campaignId: string
): Promise<void> {
  const path = `${CAMPAIGNS_COL}/${campaignId}`;
  try {
    await deleteDoc(doc(db, CAMPAIGNS_COL, campaignId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Increments a sponsored campaign's separate view counter (+1).
 * Never generates creator earnings or Points Fils.
 */
export async function incrementCampaignViews(
  campaignId: string
): Promise<void> {
  const path = `${CAMPAIGNS_COL}/${campaignId}`;
  try {
    await updateDoc(doc(db, CAMPAIGNS_COL, campaignId), {
      viewsCount: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCampaignCounter(
  campaignId: string,
  field: 'likesCount' | 'bookmarksCount' | 'sharesCount',
  delta: 1 | -1
): Promise<void> {
  const path = `${CAMPAIGNS_COL}/${campaignId}`;
  try {
    await updateDoc(doc(db, CAMPAIGNS_COL, campaignId), {
      [field]: increment(delta),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Admin moderation: permanently deletes a published video document and all
 * comments, likes, and bookmarks attached to it.
 */
export async function deleteVideoForModeration(videoId: string): Promise<void> {
  await purgeVideoAndRelatedData(videoId);
}

/**
 * Admin-only query: loads registered users for the Admin overview & Users tab.
 */
export async function fetchAllUsersForAdmin(
  maxCount = 200
): Promise<UserProfile[]> {
  const safeLimit = Math.min(200, Math.max(1, maxCount));
  try {
    const snap = await getDocs(
      query(collection(db, 'users'), limit(safeLimit))
    );
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: String(data.uid ?? d.id),
        username: String(data.username ?? ''),
        displayName: String(data.displayName ?? ''),
        photoURL: String(data.photoURL ?? ''),
        bio: String(data.bio ?? ''),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
        followersCount: Math.max(0, Math.floor(Number(data.followersCount ?? 0))),
        followingCount: Math.max(0, Math.floor(Number(data.followingCount ?? 0))),
        likesReceived: Math.max(0, Math.floor(Number(data.likesReceived ?? 0))),
        balanceCfa: Math.max(0, Number(data.balanceCfa ?? 0)),
        pointsFils: Math.max(0, Math.floor(Number(data.pointsFils ?? 0))),
        watchHours: Math.max(0, Number(data.watchHours ?? 0)),
        withdrawalsUnlocked: Boolean(data.withdrawalsUnlocked),
        pendingWithdrawalId:
          typeof data.pendingWithdrawalId === 'string' &&
          data.pendingWithdrawalId
            ? data.pendingWithdrawalId
            : null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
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

export function subscribeCampaignComments(
  campaignId: string,
  onChange: (comments: CommentItem[]) => void
): Unsubscribe {
  const path = `${CAMPAIGNS_COL}/${campaignId}/comments`;
  const q = query(
    collection(db, CAMPAIGNS_COL, campaignId, 'comments'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const rawUser = String(data.authorUsername ?? 'membre').replace(/^@+/, '');
        const photoUrl = String(data.authorPhotoURL ?? '');
        return {
          id: d.id,
          author: `@${rawUser}`,
          handle: `@${rawUser}`,
          authorId: String(data.authorId ?? ''),
          avatarInitials: rawUser.slice(0, 2).toUpperCase() || 'MB',
          avatarColor: '#FF3D47',
          avatarUrl: photoUrl || undefined,
          text: String(data.text ?? ''),
          timeAgo: formatRelativeFR(toDate(data.createdAt)),
          likes: 0,
        };
      });
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addCampaignCommentAtomic(params: {
  campaignId: string;
  profile: UserProfile;
  text: string;
}): Promise<void> {
  const { campaignId, profile } = params;
  const cleaned = params.text.trim().slice(0, 300);
  if (!cleaned) throw new Error('COMMENT_EMPTY');

  const commentRef = doc(collection(db, CAMPAIGNS_COL, campaignId, 'comments'));
  const campaignRef = doc(db, CAMPAIGNS_COL, campaignId);
  const photoURL =
    profile.photoURL && profile.photoURL.startsWith('https://')
      ? profile.photoURL.slice(0, 500)
      : '';

  const batch = writeBatch(db);
  batch.set(commentRef, {
    campaignId,
    authorId: profile.uid,
    authorUsername: profile.username,
    authorPhotoURL: photoURL,
    text: cleaned,
    createdAt: serverTimestamp(),
  });
  batch.update(campaignRef, {
    commentsCount: increment(1),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${CAMPAIGNS_COL}/${campaignId}/comments/${commentRef.id}`
    );
  }
}

export async function deleteCampaignCommentAtomic(params: {
  campaignId: string;
  commentId: string;
}): Promise<void> {
  const { campaignId, commentId } = params;
  const commentRef = doc(db, CAMPAIGNS_COL, campaignId, 'comments', commentId);
  const campaignRef = doc(db, CAMPAIGNS_COL, campaignId);

  const batch = writeBatch(db);
  batch.delete(commentRef);
  batch.update(campaignRef, {
    commentsCount: increment(-1),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${CAMPAIGNS_COL}/${campaignId}/comments/${commentId}`
    );
  }
}

