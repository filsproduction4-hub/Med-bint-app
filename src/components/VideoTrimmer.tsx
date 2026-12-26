import {
  ArrowLeft,
  Play,
  Scissors,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MAX_VIDEO_DURATION_SEC } from '../services/videoService';
import { formatTimeSec } from '../utils/format';

const MIN_CLIP_SEC = 1;

interface VideoTrimmerProps {
  previewUrl: string;
  totalDuration: number;
  initialStart: number;
  initialEnd: number;
  onCancel: () => void;
  onConfirm: (range: { startSec: number; endSec: number }) => void;
}

type DragMode = 'move' | 'start' | 'end' | null;

export function VideoTrimmer({
  previewUrl,
  totalDuration,
  initialStart,
  initialEnd,
  onCancel,
  onConfirm,
}: VideoTrimmerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    mode: DragMode;
    originClientX: number;
    originStart: number;
    originEnd: number;
  }>({
    mode: null,
    originClientX: 0,
    originStart: 0,
    originEnd: 0,
  });

  const safeTotal = Math.max(MIN_CLIP_SEC, totalDuration);
  const [startSec, setStartSec] = useState(() =>
    Math.max(0, Math.min(initialStart, safeTotal - MIN_CLIP_SEC))
  );
  const [endSec, setEndSec] = useState(() => {
    const clampedEnd = Math.min(safeTotal, Math.max(initialEnd, MIN_CLIP_SEC));
    return Math.min(clampedEnd, Math.max(0, initialStart) + MAX_VIDEO_DURATION_SEC);
  });
  const [playheadSec, setPlayheadSec] = useState(startSec);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [activeDrag, setActiveDrag] = useState<DragMode>(null);

  const startRef = useRef(startSec);
  const endRef = useRef(endSec);
  startRef.current = startSec;
  endRef.current = endSec;

  const clipDuration = Math.max(0.1, endSec - startSec);

  // Seek video preview into [startSec, endSec] when loaded
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const seekStart = () => {
      try {
        el.currentTime = startRef.current;
        setPlayheadSec(startRef.current);
      } catch {
        // ignore if seeking before ready
      }
      if (isPlaying) {
        el.play().catch(() => {});
      }
    };
    if (el.readyState >= 1) {
      seekStart();
    } else {
      el.addEventListener('loadedmetadata', seekStart, { once: true });
      return () => el.removeEventListener('loadedmetadata', seekStart);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewUrl]);

  // Smooth loop inside selected excerpt
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    let rafId = 0;

    const tick = () => {
      const s = startRef.current;
      const e = endRef.current;
      if (el.readyState >= 1) {
        if (el.currentTime < s - 0.08 || el.currentTime >= e) {
          try {
            el.currentTime = s;
          } catch {
            // ignore transient seek error
          }
        }
        setPlayheadSec(Math.min(e, Math.max(s, el.currentTime)));
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const seekTo = (sec: number) => {
    const el = videoRef.current;
    if (!el) return;
    try {
      el.currentTime = Math.max(0, Math.min(safeTotal, sec));
      setPlayheadSec(el.currentTime);
    } catch {
      // ignore
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      if (el.currentTime < startSec || el.currentTime >= endSec - 0.05) {
        seekTo(startSec);
      }
      el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const startDrag = (mode: Exclude<DragMode, null>) => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      mode,
      originClientX: e.clientX,
      originStart: startSec,
      originEnd: endSec,
    };
    setActiveDrag(mode);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const state = dragStateRef.current;
    if (!state.mode || !trackRef.current) return;
    const width = trackRef.current.getBoundingClientRect().width;
    if (width <= 0) return;

    const deltaSec = ((e.clientX - state.originClientX) / width) * safeTotal;

    if (state.mode === 'move') {
      const span = state.originEnd - state.originStart;
      const nextStart = Math.max(
        0,
        Math.min(safeTotal - span, state.originStart + deltaSec)
      );
      const nextEnd = nextStart + span;
      setStartSec(nextStart);
      setEndSec(nextEnd);
      seekTo(nextStart);
      return;
    }

    if (state.mode === 'start') {
      const maxStart = state.originEnd - MIN_CLIP_SEC;
      const minStart = Math.max(0, state.originEnd - MAX_VIDEO_DURATION_SEC);
      const nextStart = Math.max(
        minStart,
        Math.min(maxStart, state.originStart + deltaSec)
      );
      setStartSec(nextStart);
      seekTo(nextStart);
      return;
    }

    if (state.mode === 'end') {
      const minEnd = state.originStart + MIN_CLIP_SEC;
      const maxEnd = Math.min(safeTotal, state.originStart + MAX_VIDEO_DURATION_SEC);
      const nextEnd = Math.max(
        minEnd,
        Math.min(maxEnd, state.originEnd + deltaSec)
      );
      setEndSec(nextEnd);
      seekTo(Math.max(state.originStart, nextEnd - 0.1));
    }
  };

  const endDrag = () => {
    if (!dragStateRef.current.mode) return;
    dragStateRef.current.mode = null;
    setActiveDrag(null);
  };

  const leftPct = (startSec / safeTotal) * 100;
  const widthPct = Math.max(2, ((endSec - startSec) / safeTotal) * 100);
  const playheadPct = Math.min(100, Math.max(0, (playheadSec / safeTotal) * 100));

  const displayClipLength =
    clipDuration >= 10
      ? `${Math.round(clipDuration)} s`
      : `${clipDuration.toFixed(1).replace('.', ',')} s`;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#050507] text-white">
      {/* Preview video */}
      <video
        ref={videoRef}
        src={previewUrl}
        playsInline
        muted={isMuted}
        onClick={togglePlay}
        className="absolute inset-0 h-full w-full object-cover cursor-pointer"
      />

      {/* Top scrim & header */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28 bg-gradient-to-b from-black/80 via-black/40 to-transparent" />
      <div className="relative z-20 flex items-center justify-between px-4 pt-safe">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Choisir une autre vidéo"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65 active:scale-92"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5 drop-shadow-sm">
          <Scissors className="h-4 w-4 text-[#e24a98]" />
          <h1 className="font-display text-base font-semibold tracking-tight text-white">
            Choisir ton extrait
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setIsMuted((m) => !m)}
          aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65"
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4 text-[#e24a98]" />
          )}
        </button>
      </div>

      {/* Center pause indicator */}
      {!isPlaying && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md">
            <Play className="ml-0.5 h-8 w-8 fill-white text-white" />
          </div>
        </div>
      )}

      {/* Bottom timeline trimmer controls */}
      <div
        className="relative z-20 mt-auto bg-gradient-to-t from-black/95 via-black/86 to-transparent px-5 pt-12 pb-6"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {/* Readout */}
        <div className="mb-3 flex items-center justify-between text-xs">
          <span className="font-semibold text-white tabular-nums">
            Extrait : de {formatTimeSec(startSec)} à {formatTimeSec(endSec)}
          </span>
          <span className="rounded-md bg-white/12 px-2 py-0.5 font-semibold text-white/90 tabular-nums">
            {displayClipLength} / 30 s max
          </span>
        </div>

        {/* Full-video timeline scrubber with draggable window + left/right handles */}
        <div
          ref={trackRef}
          className="relative h-14 w-full select-none touch-none rounded-xl bg-white/[0.09] ring-1 ring-white/15 overflow-hidden"
          onClick={(e) => {
            if (activeDrag || !trackRef.current) return;
            const rect = trackRef.current.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const clickedSec = ratio * safeTotal;
            const span = endSec - startSec;
            const nextStart = Math.max(
              0,
              Math.min(safeTotal - span, clickedSec - span / 2)
            );
            setStartSec(nextStart);
            setEndSec(nextStart + span);
            seekTo(nextStart);
          }}
        >
          {/* Subtle tick marks across the whole video */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-2 opacity-25">
            {Array.from({ length: 24 }).map((_, i) => (
              <span
                key={i}
                className={`w-[2px] rounded-full bg-white ${
                  i % 4 === 0 ? 'h-6' : 'h-3'
                }`}
              />
            ))}
          </div>

          {/* Dimmed excluded regions outside selection */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 bg-black/62"
            style={{ width: `${leftPct}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 bg-black/62"
            style={{ left: `${Math.min(100, leftPct + widthPct)}%` }}
          />

          {/* Selected excerpt window */}
          <div
            onPointerDown={startDrag('move')}
            className="absolute inset-y-0 cursor-grab active:cursor-grabbing rounded-xl"
            style={{
              left: `${leftPct}%`,
              width: `${widthPct}%`,
              boxShadow: 'inset 0 0 0 2.5px #d92684',
              background:
                'linear-gradient(135deg, rgba(123,47,247,0.22) 0%, rgba(255,31,61,0.22) 100%)',
            }}
          >
            {/* Left handle (start) */}
            <button
              type="button"
              aria-label="Régler le début de l'extrait"
              onPointerDown={startDrag('start')}
              className="absolute inset-y-0 left-0 flex w-4 cursor-ew-resize items-center justify-center rounded-l-xl bg-brand-gradient shadow-md"
            >
              <span className="h-5 w-[2px] rounded-full bg-white/95" />
            </button>

            {/* Right handle (end) */}
            <button
              type="button"
              aria-label="Régler la fin de l'extrait"
              onPointerDown={startDrag('end')}
              className="absolute inset-y-0 right-0 flex w-4 cursor-ew-resize items-center justify-center rounded-r-xl bg-brand-gradient shadow-md"
            >
              <span className="h-5 w-[2px] rounded-full bg-white/95" />
            </button>
          </div>

          {/* Live playhead indicator */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-1 w-[2px] rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]"
            style={{ left: `${playheadPct}%` }}
          />
        </div>

        {/* Full-video time bounds */}
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-white/50 tabular-nums">
          <span>0:00</span>
          <span>Vidéo complète : {formatTimeSec(safeTotal)}</span>
        </div>

        <p className="mt-2.5 text-center text-[11px] text-white/55">
          Fais glisser la fenêtre ou ajuste les deux poignées (30 secondes max).
        </p>

        {/* Confirm CTA */}
        <button
          type="button"
          onClick={() => {
            const roundedStart = Math.round(startSec * 10) / 10;
            const roundedEnd = Math.min(
              safeTotal,
              Math.min(roundedStart + MAX_VIDEO_DURATION_SEC, Math.round(endSec * 10) / 10)
            );
            onConfirm({
              startSec: roundedStart,
              endSec: Math.max(roundedStart + MIN_CLIP_SEC, roundedEnd),
            });
          }}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-gradient text-sm font-semibold text-white shadow-brand-glow transition-transform hover:brightness-110 active:scale-[0.98]"
        >
          <span>Valider l’extrait</span>
        </button>
      </div>
    </div>
  );
}
