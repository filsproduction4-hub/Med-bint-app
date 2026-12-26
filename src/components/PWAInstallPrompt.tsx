import { Download, Share } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallPromptProps {
  variant?: 'button' | 'row';
  className?: string;
}

export function PWAInstallPrompt({
  variant = 'button',
  className = '',
}: PWAInstallPromptProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [busy, setBusy] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    const handleClick = async () => {
      if (busy) return;
      setBusy(true);
      try {
        await install();
      } finally {
        setBusy(false);
      }
    };

    if (variant === 'row') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleClick()}
          className={`flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05] disabled:opacity-50 ${className}`}
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Download className="h-4 w-4 text-[#e24a98]" />
            <span>Installer l’app</span>
          </span>
          <span className="rounded-lg bg-brand-gradient px-2.5 py-1 text-[11px] font-semibold text-white">
            Installer
          </span>
        </button>
      );
    }

    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleClick()}
        className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 text-xs font-semibold text-white shadow-brand-glow transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-55 ${className}`}
      >
        <Download className="h-4 w-4" />
        <span>Installer l’app</span>
      </button>
    );
  }

  if (isIOS) {
    if (variant === 'row') {
      return (
        <div
          className={`flex items-center gap-3 px-4 py-3.5 text-left ${className}`}
        >
          <Share className="h-4 w-4 shrink-0 text-[#e24a98]" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-white">Installer l’app</p>
            <p className="mt-0.5 text-xs text-white/60">
              Partager, puis Sur l’écran d’accueil
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        className={`flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-center text-xs text-white/80 ring-1 ring-white/10 ${className}`}
      >
        <Share className="h-3.5 w-3.5 shrink-0 text-[#e24a98]" />
        <span>Partager, puis Sur l’écran d’accueil</span>
      </div>
    );
  }

  return null;
}
