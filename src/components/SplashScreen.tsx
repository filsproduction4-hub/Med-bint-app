import { useEffect, useState } from 'react';
import { MEDBINT_LOGO_SRC } from './MedBintLogo';

interface SplashScreenProps {
  isAppReady: boolean;
  onPhaseChange?: (phase: 'visible' | 'exiting' | 'done') => void;
}

const MIN_SPLASH_MS = 1500;
const MAX_WAIT_MS = 2600;
const FADE_OUT_MS = 380;

export function SplashScreen({
  isAppReady,
  onPhaseChange,
}: SplashScreenProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [phase, setPhase] = useState<'visible' | 'exiting' | 'done'>('visible');

  useEffect(() => {
    const minTimer = window.setTimeout(() => {
      setMinElapsed(true);
    }, MIN_SPLASH_MS);

    const maxTimer = window.setTimeout(() => {
      setMaxElapsed(true);
    }, MAX_WAIT_MS);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'visible') return;
    if ((minElapsed && isAppReady) || maxElapsed) {
      setPhase('exiting');
      onPhaseChange?.('exiting');
    }
  }, [phase, minElapsed, maxElapsed, isAppReady, onPhaseChange]);

  useEffect(() => {
    if (phase !== 'exiting') return;
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      onPhaseChange?.('done');
    }, FADE_OUT_MS);
    return () => window.clearTimeout(doneTimer);
  }, [phase, onPhaseChange]);

  if (phase === 'done') {
    return null;
  }

  return (
    <div
      aria-hidden={phase === 'exiting'}
      aria-label="Chargement de Med-bint"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black transition-opacity duration-[380ms] ease-out ${
        phase === 'exiting' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="animate-splash-in flex items-center justify-center">
        <img
          src={MEDBINT_LOGO_SRC}
          alt="Med-bint"
          className="h-24 w-24 aspect-square shrink-0 rounded-[24px] object-contain"
        />
      </div>

      <p className="animate-splash-in bottom-safe-splash fixed inset-x-0 text-center text-xs font-medium tracking-wide text-neutral-400">
        par Filsproduction
      </p>
    </div>
  );
}
