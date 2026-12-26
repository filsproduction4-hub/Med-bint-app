import { useCallback, useEffect, useRef, useState } from 'react';
import type { VideoItem } from '../types';
import { VIEW_THRESHOLD_SECONDS } from '../utils/monetization';

interface RealVideoSurfaceProps {
  video: VideoItem;
  isActive: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  progressBarRef: React.RefObject<HTMLDivElement | null>;
  canTrackWatch?: boolean;
  onWatchProgress?: (addedSeconds: number) => void;
}

export function RealVideoSurface({
  video,
  isActive,
  isPlaying,
  isMuted,
  progressBarRef,
  canTrackWatch = false,
  onWatchProgress,
}: RealVideoSurfaceProps) {
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [hasError, setHasError] = useState(false);

  // Local watch tracking refs (never triggers Firestore writes on every tick)
  const pendingSecRef = useRef(0);
  const reportedTotalRef = useRef(0);
  const viewThresholdFiredRef = useRef(false);
  const lastFrameMsRef = useRef<number | null>(null);
  const onWatchProgressRef = useRef(onWatchProgress);

  useEffect(() => {
    onWatchProgressRef.current = onWatchProgress;
  }, [onWatchProgress]);

  const flushWatchSeconds = useCallback(
    (force = false) => {
      if (!canTrackWatch || !onWatchProgressRef.current) return;
      const cap = Math.max(0.1, Math.min(30, video.durationSec || 30));
      const remainingCap = Math.max(0, cap - reportedTotalRef.current);
      if (remainingCap <= 0.05) {
        pendingSecRef.current = 0;
        return;
      }

      const buffered = pendingSecRef.current;
      if (buffered < (force ? 0.8 : VIEW_THRESHOLD_SECONDS)) return;

      const toSend = Math.min(remainingCap, buffered);
      if (toSend <= 0.05) return;

      pendingSecRef.current = 0;
      reportedTotalRef.current += toSend;
      onWatchProgressRef.current(toSend);
    },
    [canTrackWatch, video.durationSec]
  );

  // Play / pause synced strictly with feed visibility & user tap state
  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;

    el.muted = isMuted;

    if (isActive && isPlaying) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If unmuted autoplay is blocked, retry muted
          el.muted = true;
          el.play().catch(() => {});
        });
      }
    } else {
      flushWatchSeconds(true);
      el.pause();
      if (!isActive) {
        try {
          el.currentTime = 0;
        } catch {
          // ignore if metadata not loaded yet
        }
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = 'scaleX(0)';
        }
      }
    }
  }, [isActive, isPlaying, isMuted, progressBarRef, flushWatchSeconds]);

  // Smooth 60fps progress bar sync + monotonic watch-time accumulator
  useEffect(() => {
    if (!isActive || !isPlaying) {
      lastFrameMsRef.current = null;
      return;
    }

    lastFrameMsRef.current = performance.now();
    let rafId = 0;

    const tick = (nowMs: number) => {
      const el = videoElRef.current;
      const bar = progressBarRef.current;
      if (el && bar && Number.isFinite(el.duration) && el.duration > 0) {
        const pct = Math.min(1, Math.max(0, el.currentTime / el.duration));
        bar.style.transform = `scaleX(${pct.toFixed(4)})`;
      }

      if (canTrackWatch && el && !el.paused && !el.ended && el.readyState >= 2) {
        const prevMs = lastFrameMsRef.current ?? nowMs;
        const deltaSec = Math.min(0.5, Math.max(0, (nowMs - prevMs) / 1000));
        const cap = Math.max(0.1, Math.min(30, video.durationSec || 30));

        if (reportedTotalRef.current < cap) {
          pendingSecRef.current += deltaSec;

          // Flush once when reaching >= 5s so the view counts live while watching
          if (
            !viewThresholdFiredRef.current &&
            reportedTotalRef.current + pendingSecRef.current >= VIEW_THRESHOLD_SECONDS
          ) {
            viewThresholdFiredRef.current = true;
            flushWatchSeconds(true);
          } else if (reportedTotalRef.current + pendingSecRef.current >= cap) {
            // Flush final chunk once the viewer completes the full video duration
            flushWatchSeconds(true);
          }
        }
      }

      lastFrameMsRef.current = nowMs;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      lastFrameMsRef.current = null;
    };
  }, [
    isActive,
    isPlaying,
    progressBarRef,
    canTrackWatch,
    video.durationSec,
    flushWatchSeconds,
  ]);

  // Flush remaining watch seconds when backgrounding tab or unmounting
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        flushWatchSeconds(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushWatchSeconds(true);
    };
  }, [flushWatchSeconds]);

  return (
    <div
      className="absolute inset-0 overflow-hidden bg-[#050507]"
      style={{ background: video.fallbackGradient }}
    >
      {!hasError && video.videoUrl ? (
        <video
          ref={videoElRef}
          src={video.videoUrl}
          poster={video.posterUrl || undefined}
          playsInline
          loop
          muted={isMuted}
          preload="metadata"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover select-none pointer-events-none"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center p-8 text-center"
          style={{ background: video.fallbackGradient }}
        >
          {video.posterUrl ? (
            <img
              src={video.posterUrl}
              alt={video.caption}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <p className="font-display text-base text-white/75">
              Impossible de lire cette vidéo.
            </p>
          )}
        </div>
      )}

      {/* Soft cinematic vignette & measured contrast scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 via-black/20 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-black/58 via-black/30 to-transparent"
      />
    </div>
  );
}
