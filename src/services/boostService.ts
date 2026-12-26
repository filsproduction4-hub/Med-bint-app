import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BoostPlanId,
  BoostPurchase,
  UserProfile,
  VideoItem,
} from '../types';

export interface BoostPlan {
  id: BoostPlanId;
  label: string;
  durationHours: number;
  amountCfa: number;
  tagline: string;
}

export const BOOST_PLANS: readonly BoostPlan[] = [
  {
    id: '24h',
    label: '24 heures',
    durationHours: 24,
    amountCfa: 500,
    tagline: 'Idéal pour lancer une nouvelle vidéo',
  },
  {
    id: '72h',
    label: '72 heures',
    durationHours: 72,
    amountCfa: 1_000,
    tagline: 'Le meilleur équilibre visibilité / prix',
  },
  {
    id: '7d',
    label: '7 jours',
    durationHours: 168,
    amountCfa: 2_500,
    tagline: 'Exposition maximale toute la semaine',
  },
] as const;

export const BOOST_DISCLAIMER_FR =
  'Votre vidéo sera montrée en priorité dans le fil pendant la durée choisie. La visibilité est garantie, pas un nombre de vues ni d’abonnés.';

export function getBoostPlan(planId: BoostPlanId): BoostPlan {
  return BOOST_PLANS.find((p) => p.id === planId) ?? BOOST_PLANS[0];
}

export function isVideoBoostActive(
  video: Pick<VideoItem, 'boostedUntil'>,
  nowMs = Date.now()
): boolean {
  if (!video.boostedUntil) return false;
  return video.boostedUntil.getTime() > nowMs;
}

export function computeBoostWindow(
  currentBoostedUntil: Date | null | undefined,
  plan: BoostPlan,
  now = new Date()
): { startsAt: Date; endsAt: Date; isStacked: boolean } {
  const isStacked = Boolean(
    currentBoostedUntil && currentBoostedUntil.getTime() > now.getTime()
  );
  const startsAt = isStacked ? new Date(currentBoostedUntil!) : new Date(now);
  const endsAt = new Date(
    startsAt.getTime() + plan.durationHours * 3600 * 1000
  );
  return { startsAt, endsAt, isStacked };
}

function toDate(v: unknown): Date | null {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return null;
}

function mapBoostDoc(
  id: string,
  data: Record<string, unknown>
): BoostPurchase {
  return {
    id,
    userId: String(data.userId ?? ''),
    username: String(data.username ?? ''),
    videoId: String(data.videoId ?? ''),
    videoCaption: String(data.videoCaption ?? ''),
    videoThumbnailUrl: String(data.videoThumbnailUrl ?? ''),
    planId: (String(data.planId ?? '24h') as BoostPlanId),
    planLabel: String(data.planLabel ?? '24 heures'),
    durationHours: Number(data.durationHours ?? 24),
    amountCfa: Number(data.amountCfa ?? 500),
    purchasedAt: toDate(data.purchasedAt),
    startsAt: toDate(data.startsAt) ?? new Date(),
    endsAt: toDate(data.endsAt) ?? new Date(),
    status: 'paid',
    paymentMethod: 'mobile_money_test',
  };
}

/**
 * Atomically records a simulated Mobile Money boost purchase in `/boosts`
 * and updates the video's `boostedUntil` (stacking duration if already boosted).
 */
export async function purchaseVideoBoostAtomic(params: {
  profile: UserProfile;
  video: VideoItem;
  planId: BoostPlanId;
}): Promise<{ boost: BoostPurchase; boostedUntil: Date }> {
  const { profile, video, planId } = params;
  const plan = getBoostPlan(planId);
  const boostRef = doc(collection(db, 'boosts'));
  const videoRef = doc(db, 'videos', video.id);

  try {
    return await runTransaction(db, async (tx) => {
      const videoSnap = await tx.get(videoRef);
      if (!videoSnap.exists()) {
        throw new Error('VIDEO_NOT_FOUND');
      }
      const videoData = videoSnap.data();
      if (String(videoData.authorId ?? '') !== profile.uid) {
        throw new Error('NOT_VIDEO_OWNER');
      }

      const existingEnd = toDate(videoData.boostedUntil);
      const { startsAt, endsAt } = computeBoostWindow(
        existingEnd,
        plan,
        new Date()
      );
      const safeThumb =
        typeof videoData.thumbnailUrl === 'string' &&
        videoData.thumbnailUrl.startsWith('https://res.cloudinary.com/vlsr8a4a/')
          ? videoData.thumbnailUrl
          : video.posterUrl;
      const safeCaption = String(videoData.caption ?? video.caption ?? '').slice(
        0,
        150
      );

      const boostPayload = {
        userId: profile.uid,
        username: profile.username,
        videoId: video.id,
        videoCaption: safeCaption,
        videoThumbnailUrl: safeThumb,
        planId: plan.id,
        planLabel: plan.label,
        durationHours: plan.durationHours,
        amountCfa: plan.amountCfa,
        purchasedAt: serverTimestamp(),
        startsAt: Timestamp.fromDate(startsAt),
        endsAt: Timestamp.fromDate(endsAt),
        status: 'paid' as const,
        paymentMethod: 'mobile_money_test' as const,
      };

      tx.set(boostRef, boostPayload);
      tx.update(videoRef, {
        boostedUntil: Timestamp.fromDate(endsAt),
      });

      return {
        boost: mapBoostDoc(boostRef.id, {
          ...boostPayload,
          purchasedAt: new Date(),
        }),
        boostedUntil: endsAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `boosts/${boostRef.id}`);
  }
}

/**
 * Admin-only query: loads all boost purchases sorted newest first.
 */
export async function fetchAllBoostsForAdmin(
  maxCount = 200
): Promise<BoostPurchase[]> {
  const safeLimit = Math.min(200, Math.max(1, maxCount));
  try {
    const q = query(
      collection(db, 'boosts'),
      orderBy('purchasedAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapBoostDoc(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'boosts');
  }
}
