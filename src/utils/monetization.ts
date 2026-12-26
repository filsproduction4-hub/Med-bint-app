export const VIEW_THRESHOLD_SECONDS = 5;
export const UNLOCK_FOLLOWERS_TARGET = 100;
export const UNLOCK_WATCH_HOURS_TARGET = 50;
export const WITHDRAWAL_MIN_CFA = 10_000;
export const WITHDRAWAL_MAX_CFA = 50_000;

export const EARNINGS_MILESTONES = [
  { views: 100, cfa: 100 },
  { views: 1_000, cfa: 1_000 },
  { views: 10_000, cfa: 5_000 },
] as const;

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Cumulative earnings per video based on unique counted views:
 * - < 100 views: 0 F
 * - 100..999 views: 100 F
 * - 1 000..9 999 views: 1 000 F
 * - 10 000+ views: 5 000 F + (views - 10 000) * 0.5 F
 */
export function computeVideoEarningsCfa(views: number): number {
  const safeViews = Math.max(0, Math.floor(views));
  if (safeViews < 100) return 0;
  if (safeViews < 1_000) return 100;
  if (safeViews < 10_000) return 1_000;
  return roundTo(5_000 + (safeViews - 10_000) * 0.5, 2);
}

export interface EarningsMilestoneInfo {
  targetViews: number | null;
  targetEarningsCfa: number | null;
  remainingViews: number;
  progressPct: number;
  label: string;
}

export function getNextEarningsMilestone(views: number): EarningsMilestoneInfo {
  const safeViews = Math.max(0, Math.floor(views));
  let prevThreshold = 0;

  for (const m of EARNINGS_MILESTONES) {
    if (safeViews < m.views) {
      const span = Math.max(1, m.views - prevThreshold);
      const progressPct = Math.min(
        100,
        Math.max(0, ((safeViews - prevThreshold) / span) * 100)
      );
      const remaining = m.views - safeViews;
      return {
        targetViews: m.views,
        targetEarningsCfa: m.cfa,
        remainingViews: remaining,
        progressPct,
        label: `Prochain palier : ${m.views.toLocaleString('fr-FR')} vues (${m.cfa.toLocaleString('fr-FR')} F)`,
      };
    }
    prevThreshold = m.views;
  }

  return {
    targetViews: null,
    targetEarningsCfa: null,
    remainingViews: 0,
    progressPct: 100,
    label: 'Palier max atteint · +0,5 F par vue supplémentaire',
  };
}

export function formatFrancsFR(amount: number): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const hasDecimals = Math.abs(safe - Math.round(safe)) >= 0.01;
  return `${safe.toLocaleString('fr-FR', {
    minimumFractionDigits: hasDecimals ? 1 : 0,
    maximumFractionDigits: hasDecimals ? 1 : 0,
  })} F`;
}

export function formatHoursFR(hours: number): string {
  const safe = Math.max(0, Number.isFinite(hours) ? hours : 0);
  if (safe === 0) return '0 h';
  if (safe < 0.1) {
    return `${safe.toLocaleString('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} h`;
  }
  const hasDecimals = Math.abs(safe - Math.round(safe)) >= 0.05;
  return `${safe.toLocaleString('fr-FR', {
    minimumFractionDigits: hasDecimals ? 1 : 0,
    maximumFractionDigits: hasDecimals ? 1 : 0,
  })} h`;
}

export function isWithdrawalsEligible(
  followersCount: number,
  watchHours: number
): boolean {
  return (
    followersCount >= UNLOCK_FOLLOWERS_TARGET &&
    watchHours >= UNLOCK_WATCH_HOURS_TARGET
  );
}

export function getUnlockMissingTextFR(
  followersCount: number,
  watchHours: number
): string {
  const missingFollowers = Math.max(
    0,
    UNLOCK_FOLLOWERS_TARGET - Math.floor(followersCount)
  );
  const missingHours = Math.max(0, UNLOCK_WATCH_HOURS_TARGET - watchHours);
  const parts: string[] = [];

  if (missingFollowers > 0) {
    parts.push(
      `${missingFollowers.toLocaleString('fr-FR')} ${
        missingFollowers > 1 ? 'abonnés' : 'abonné'
      }`
    );
  }
  if (missingHours > 0) {
    parts.push(`${formatHoursFR(missingHours)} de visualisation`);
  }

  if (parts.length === 0) {
    return 'Conditions atteintes !';
  }
  return `Il te manque ${parts.join(' et ')}.`;
}
