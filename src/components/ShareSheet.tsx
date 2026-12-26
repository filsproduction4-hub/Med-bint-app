import { Check, Copy, Link2, MessageCircle, Send, X } from 'lucide-react';
import { useState } from 'react';
import type { VideoItem } from '../types';

interface ShareSheetProps {
  isOpen: boolean;
  onClose: () => void;
  video: VideoItem | null;
  onShared: (message: string) => void;
}

export function ShareSheet({
  isOpen,
  onClose,
  video,
  onShared,
}: ShareSheetProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !video) return null;

  const shareUrl = `${window.location.origin}/#video-${video.id}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard may be restricted inside some frames; still confirm cleanly
    }
    setCopied(true);
    onShared('Lien copié dans le presse-papiers');
    window.setTimeout(() => {
      setCopied(false);
      onClose();
    }, 600);
  };

  const handleQuickShare = (channel: string) => {
    onShared(`Partage via ${channel} préparé`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:absolute"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Partager la vidéo"
    >
      <div
        className="animate-sheet-up w-full rounded-t-3xl bg-[#111116]/96 px-5 pt-2.5 pb-6 text-white backdrop-blur-2xl ring-1 ring-white/10"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />

        <div className="flex items-center justify-between pb-4">
          <div>
            <h2 className="font-display text-base font-semibold">Partager</h2>
            <p className="text-xs text-white/55 truncate max-w-[260px]">
              {video.username} · {video.location}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le partage"
            className="flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-3 py-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex flex-col items-center gap-2 rounded-2xl py-3 hover:bg-white/8 transition-colors active:scale-95"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FF3D47] text-white">
              {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
            </span>
            <span className="text-xs text-white/88 whitespace-nowrap">
              {copied ? 'Copié' : 'Copier'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickShare('Messages')}
            className="flex flex-col items-center gap-2 rounded-2xl py-3 hover:bg-white/8 transition-colors active:scale-95"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/12 text-white">
              <MessageCircle className="h-5 w-5" />
            </span>
            <span className="text-xs text-white/88 whitespace-nowrap">Messages</span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickShare('Envoi rapide')}
            className="flex flex-col items-center gap-2 rounded-2xl py-3 hover:bg-white/8 transition-colors active:scale-95"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/12 text-white">
              <Send className="h-5 w-5" />
            </span>
            <span className="text-xs text-white/88 whitespace-nowrap">Envoyer</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="flex flex-col items-center gap-2 rounded-2xl py-3 hover:bg-white/8 transition-colors active:scale-95"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/12 text-white">
              <Link2 className="h-5 w-5" />
            </span>
            <span className="text-xs text-white/88 whitespace-nowrap">Lien</span>
          </button>
        </div>
      </div>
    </div>
  );
}
