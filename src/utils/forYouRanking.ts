import { isVideoBoostActive } from '../services/boostService';
import type { VideoItem } from '../types';

const SEEN_VIDEOS_STORAGE_KEY = 'medbint_seen_videos_v1';
const MAX_STORED_SEEN_IDS = 300;
const RECENT_WINDOW_HOURS = 72;
const RECENT_MAX_VIEWS_FOR_TEST = 50;

// 20-slot cycle: 12 top (60%), 5 recent test (25%), 3 followed creators (15%)
const MIX_CYCLE: ReadonlyArray<'top' | 'recent' | 'followed'> = [
  'top',
  'top',
  'recent',
  'top',
  'followed',
  'top',
  'recent',
  'top',
  'top',
  'followed',
  'top',
  'recent',
  'top',
  'top',
  'recent',
  'followed',
  'top',
  'recent',
  'top',
  'top',
];

function safeNonNegative(value: unknown, fallback = 0): number {
  const num = Number(value ?? fallback);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return num;
}

function getCreatorKey(video: VideoItem): string {
  if (video.authorId && video.authorId.trim()) {
    return `uid:${video.authorId.trim()}`;
  }
  const handle = (video.username || video.displayName || video.id)
    .trim()
    .toLowerCase();
  return `name:${handle}`;
}

export function sortChronologicalDesc(videos: VideoItem[]): VideoItem[] {
  return [...videos].sort((a, b) => {
    const tA = a.createdAt ? a.createdAt.getTime() : 0;
    const tB = b.createdAt ? b.createdAt.getTime() : 0;
    if (tB !== tA) return tB - tA;
    return a.id.localeCompare(b.id);
  });
}

export function readDeviceSeenVideoIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_VIDEOS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const ids = parsed.filter(
      (item): item is string => typeof item === 'string' && item.length > 0
    );
    return new Set(ids);
  } catch {
    return new Set();
  }
}

export function markVideoSeenOnDevice(videoId: string): void {
  if (typeof window === 'undefined' || !videoId) return;
  try {
    const raw = window.localStorage.getItem(SEEN_VIDEOS_STORAGE_KEY);
    let existing: string[] = [];
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        existing = parsed.filter(
          (item): item is string => typeof item === 'string' && item.length > 0
        );
      }
    }
    const filtered = existing.filter((id) => id !== videoId);
    filtered.push(videoId);
    const trimmed =
      filtered.length > MAX_STORED_SEEN_IDS
        ? filtered.slice(filtered.length - MAX_STORED_SEEN_IDS)
        : filtered;
    window.localStorage.setItem(
      SEEN_VIDEOS_STORAGE_KEY,
      JSON.stringify(trimmed)
    );
  } catch {
    // Ignore storage quota or privacy-mode errors safely
  }
}

export function computeForYouScore(
  video: VideoItem,
  nowMs = Date.now()
): number {
  const views = safeNonNegative(video.viewsCount, 0);
  const likes = safeNonNegative(video.likes, 0);
  const comments = safeNonNegative(
    video.commentsCount ?? video.comments?.length,
    0
  );
  const shares = safeNonNegative(video.shares, 0);
  const totalWatchSeconds = safeNonNegative(video.totalWatchSeconds, 0);
  const duration = Math.max(1, safeNonNegative(video.durationSec, 15) || 15);

  // Average watch completion rate (0..1.5, capped to avoid runaway loops)
  const avgWatchSec = views > 0 ? totalWatchSeconds / views : 0;
  const completionRate = Math.min(1.5, Math.max(0, avgWatchSec / duration));

  // Smoothed denominator prevents 1-view anomalies from outweighing real engagement
  const rateDenominator = Math.max(5, views);
  const likeRate = Math.min(1, likes / rateDenominator);
  const commentRate = Math.min(1, comments / rateDenominator);
  const shareRate = Math.min(1, shares / rateDenominator);

  // Engagement + completion composite
  const performanceScore =
    completionRate * 45 +
    shareRate * 28 +
    commentRate * 18 +
    likeRate * 15 +
    Math.min(12, Math.log10(views + 1) * 4);

  // Freshness bonus decaying smoothly with video age
  let freshnessBonus = 0;
  if (video.createdAt instanceof Date && Number.isFinite(video.createdAt.getTime())) {
    const ageHours = Math.max(0, (nowMs - video.createdAt.getTime()) / 3_600_000);
    freshnessBonus = 30 / (1 + ageHours / 24);
  }

  // Respect active paid boosts cleanly
  const boostBonus =
    !video.isSponsored && isVideoBoostActive(video, nowMs) ? 35 : 0;

  return performanceScore + freshnessBonus + boostBonus;
}

function takeNextCandidate(
  pool: VideoItem[],
  usedIds: Set<string>,
  lastCreatorKey: string | null,
  allowSameCreator: boolean
): VideoItem | null {
  for (const candidate of pool) {
    if (usedIds.has(candidate.id)) continue;
    if (!allowSameCreator && lastCreatorKey && getCreatorKey(candidate) === lastCreatorKey) {
      continue;
    }
    return candidate;
  }
  return null;
}

export function buildForYouOrder(params: {
  videos: VideoItem[];
  followingAuthorIds: Set<string>;
  deviceSeenIds: Set<string>;
  nowMs?: number;
}): VideoItem[] {
  const { videos, followingAuthorIds, deviceSeenIds } = params;
  const nowMs = params.nowMs ?? Date.now();

  if (!Array.isArray(videos) || videos.length === 0) {
    return [];
  }

  try {
    // 1. Deduplicate rigorously so no video repeats
    const uniqueMap = new Map<string, VideoItem>();
    for (const v of videos) {
      if (v && typeof v.id === 'string' && v.id && !uniqueMap.has(v.id)) {
        uniqueMap.set(v.id, v);
      }
    }
    const uniqueVideos = Array.from(uniqueMap.values());
    if (uniqueVideos.length <= 1) {
      return uniqueVideos;
    }

    // 2. Prioritize videos not yet seen on this device; on smaller catalogs (< 10 unseen),
    // append remaining previously-seen videos after unseen ones so the feed never feels empty
    // while strictly preventing duplicates in the same session.
    const unseen = uniqueVideos.filter((v) => !deviceSeenIds.has(v.id));
    const previouslySeen = uniqueVideos.filter((v) => deviceSeenIds.has(v.id));
    const MIN_UNSEEN_SESSION_FEED = 10;

    if (unseen.length >= MIN_UNSEEN_SESSION_FEED || previouslySeen.length === 0) {
      return rankSubset(unseen.length > 0 ? unseen : uniqueVideos, followingAuthorIds, nowMs);
    }

    if (unseen.length === 0) {
      return rankSubset(uniqueVideos, followingAuthorIds, nowMs);
    }

    const rankedUnseen = rankSubset(unseen, followingAuthorIds, nowMs);
    const rankedSeenTail = rankSubset(previouslySeen, followingAuthorIds, nowMs);

    // Avoid consecutive same-creator at the seam between unseen and seen tail if possible
    if (
      rankedUnseen.length > 0 &&
      rankedSeenTail.length > 1 &&
      getCreatorKey(rankedUnseen[rankedUnseen.length - 1]) ===
        getCreatorKey(rankedSeenTail[0])
    ) {
      const lastKey = getCreatorKey(rankedUnseen[rankedUnseen.length - 1]);
      const altIndex = rankedSeenTail.findIndex(
        (v) => getCreatorKey(v) !== lastKey
      );
      if (altIndex > 0) {
        const [alt] = rankedSeenTail.splice(altIndex, 1);
        rankedSeenTail.unshift(alt);
      }
    }

    return [...rankedUnseen, ...rankedSeenTail];
  } catch {
    return sortChronologicalDesc(videos);
  }
}

function rankSubset(
  workingPool: VideoItem[],
  followingAuthorIds: Set<string>,
  nowMs: number
): VideoItem[] {
  if (workingPool.length <= 1) {
    return [...workingPool];
  }

    // 3. Score every candidate safely
    const scoredEntries = workingPool.map((video) => ({
      video,
      score: computeForYouScore(video, nowMs),
      createdAtMs:
        video.createdAt instanceof Date && Number.isFinite(video.createdAt.getTime())
          ? video.createdAt.getTime()
          : 0,
      views: safeNonNegative(video.viewsCount, 0),
    }));

    const byScoreDesc = [...scoredEntries]
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.createdAtMs - a.createdAtMs;
      })
      .map((entry) => entry.video);

    const byRecentDesc = [...scoredEntries]
      .filter((entry) => {
        if (entry.createdAtMs <= 0) return false;
        const ageHours = Math.max(0, (nowMs - entry.createdAtMs) / 3_600_000);
        return (
          ageHours <= RECENT_WINDOW_HOURS &&
          entry.views < RECENT_MAX_VIEWS_FOR_TEST
        );
      })
      .sort((a, b) => {
        if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
        return b.score - a.score;
      })
      .map((entry) => entry.video);

    // If catalog has few strictly <72h videos, take newest videos as recent test pool
    const recentPool =
      byRecentDesc.length > 0
        ? byRecentDesc
        : sortChronologicalDesc(workingPool);

    const followedPool =
      followingAuthorIds.size > 0
        ? byScoreDesc.filter(
            (v) => v.authorId && followingAuthorIds.has(v.authorId)
          )
        : [];

    const result: VideoItem[] = [];
    const usedIds = new Set<string>();
    let lastCreatorKey: string | null = null;

    const pushVideo = (video: VideoItem) => {
      result.push(video);
      usedIds.add(video.id);
      lastCreatorKey = getCreatorKey(video);
    };

    // 4. First 3 slots MUST be the highest-ranked videos (without consecutive same creator when possible)
    const topSlotTarget = Math.min(3, workingPool.length);
    for (let i = 0; i < topSlotTarget; i++) {
      const pick =
        takeNextCandidate(byScoreDesc, usedIds, lastCreatorKey, false) ??
        takeNextCandidate(byScoreDesc, usedIds, lastCreatorKey, true);
      if (pick) {
        pushVideo(pick);
      }
    }

    // 5. Fill remaining slots with ~60% top, ~25% recent test, ~15% followed creators
    let cycleIdx = 0;
    const maxIterations = workingPool.length * 2;
    let guard = 0;

    while (result.length < workingPool.length && guard < maxIterations) {
      guard += 1;
      const bucketKind = MIX_CYCLE[cycleIdx % MIX_CYCLE.length];
      cycleIdx += 1;

      const primaryPool =
        bucketKind === 'recent'
          ? recentPool
          : bucketKind === 'followed'
            ? followedPool
            : byScoreDesc;

      const fallbackPools =
        bucketKind === 'recent'
          ? [byScoreDesc, followedPool]
          : bucketKind === 'followed'
            ? [byScoreDesc, recentPool]
            : [recentPool, followedPool];

      let chosen = takeNextCandidate(primaryPool, usedIds, lastCreatorKey, false);

      if (!chosen) {
        for (const fallback of fallbackPools) {
          chosen = takeNextCandidate(fallback, usedIds, lastCreatorKey, false);
          if (chosen) break;
        }
      }

      // Only relax consecutive-creator guard when all remaining videos share lastCreatorKey
      if (!chosen) {
        chosen = takeNextCandidate(primaryPool, usedIds, lastCreatorKey, true);
      }
      if (!chosen) {
        for (const fallback of fallbackPools) {
          chosen = takeNextCandidate(fallback, usedIds, lastCreatorKey, true);
          if (chosen) break;
        }
      }

      if (chosen) {
        pushVideo(chosen);
      }
    }

    if (result.length === 0) {
      return sortChronologicalDesc(workingPool);
    }

    return result;
}
