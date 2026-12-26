export type TabId = 'home' | 'discover' | 'create' | 'messages' | 'profile';

export type SceneAtmosphere =
  | 'rain'
  | 'flame'
  | 'dust'
  | 'surf'
  | 'vinyl'
  | 'clay';

export type MotionPreset =
  | 'dolly-in'
  | 'pan-right'
  | 'drift-up'
  | 'horizon-breathe'
  | 'studio-glide'
  | 'wheel-focus';

export interface CommentItem {
  id: string;
  author: string;
  handle: string;
  authorId?: string;
  avatarInitials: string;
  avatarColor: string;
  avatarUrl?: string;
  text: string;
  timeAgo: string;
  likes: number;
  likedByMe?: boolean;
}

export interface VideoItem {
  id: string;
  username: string;
  displayName: string;
  avatarInitials: string;
  avatarBg: string;
  avatarUrl?: string;
  caption: string;
  tags: string;
  category: string;
  audioTitle: string;
  posterUrl: string;
  fallbackGradient: string;
  ambientHex: string;
  durationSec: number;
  atmosphere: SceneAtmosphere;
  motion: MotionPreset;
  likes: number;
  comments: CommentItem[];
  bookmarks: number;
  shares: number;
  location: string;
  isPublished?: boolean;
  videoUrl?: string;
  authorId?: string;
  createdAt?: Date | null;
  viewsCount?: number;
  commentsCount?: number;
  totalWatchSeconds?: number;
  earningsCfa?: number;
  sponsored?: boolean;
  boostedUntil?: Date | null;
  isSponsored?: boolean;
  campaignId?: string;
  advertiserName?: string;
  destinationUrl?: string;
  linkUrl?: string;
  linkClicks?: number;
  allowDownload?: boolean;
}

export interface SponsoredCampaign {
  id: string;
  advertiserName: string;
  caption: string;
  videoUrl: string;
  thumbnailUrl: string;
  duration: number;
  destinationUrl: string;
  startDate: Date;
  endDate: Date;
  active: boolean;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  bookmarksCount: number;
  sharesCount: number;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type BoostPlanId = '24h' | '72h' | '7d';

export interface BoostPurchase {
  id: string;
  userId: string;
  username: string;
  videoId: string;
  videoCaption: string;
  videoThumbnailUrl: string;
  planId: BoostPlanId;
  planLabel: string;
  durationHours: number;
  amountCfa: number;
  purchasedAt: Date | null;
  startsAt: Date;
  endsAt: Date;
  status: 'paid';
  paymentMethod: 'mobile_money_test';
}

export type WithdrawalOperator = 'MTN' | 'Airtel';
export type WithdrawalStatus = 'pending' | 'paid' | 'rejected';

export interface WithdrawalRequest {
  id: string;
  userId: string;
  username: string;
  amountCfa: number;
  operator: WithdrawalOperator;
  phoneNumber: string;
  accountHolderName: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  status: WithdrawalStatus;
  transferReference: string;
  rejectionReason: string;
  processedAt: Date | null;
  processedBy: string;
}

export type ReportTargetType = 'video' | 'comment' | 'user';
export type ReportReasonId =
  | 'violence'
  | 'harassment'
  | 'sexual'
  | 'spam'
  | 'copyright'
  | 'other';
export type ReportStatus = 'pending' | 'removed' | 'ignored';

export interface ReportItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  parentVideoId: string;
  isSponsoredParent: boolean;
  contentAuthorId: string;
  contentAuthorUsername: string;
  contentPreview: string;
  contentThumbnailUrl: string;
  reporterId: string;
  reporterUsername: string;
  reason: ReportReasonId;
  reasonLabel: string;
  details: string;
  status: ReportStatus;
  createdAt: Date | null;
  resolvedAt: Date | null;
  resolvedBy: string;
}

export interface BlockedUser {
  userId: string;
  blockedUserId: string;
  blockedUsername: string;
  blockedDisplayName: string;
  blockedPhotoURL: string;
  createdAt: Date | null;
}

export interface ConversationParticipantInfo {
  username: string;
  displayName: string;
  photoURL: string;
}

export interface ConversationItem {
  id: string;
  participants: string[];
  participantInfo: Record<string, ConversationParticipantInfo>;
  lastMessage: string;
  lastSenderId: string;
  lastMessageAt: Date | null;
  unreadCountByUser: Record<string, number>;
  createdAt: Date | null;
}

export interface DirectMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  text: string;
  createdAt: Date | null;
}

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  bio: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  followersCount: number;
  followingCount: number;
  likesReceived: number;
  balanceCfa: number;
  pointsFils: number;
  watchHours: number;
  withdrawalsUnlocked: boolean;
  pendingWithdrawalId?: string | null;
  allowDownloads?: boolean;
}

