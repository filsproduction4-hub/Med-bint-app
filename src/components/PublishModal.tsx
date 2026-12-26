import {
  AlertCircle,
  Download,
  Film,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  Scissors,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  buildCloudinaryThumbnailUrl,
  buildCloudinaryTrimmedVideoUrl,
  createPublishedVideoDoc,
  MAX_CAPTION_LENGTH,
  MAX_LINK_LENGTH,
  MAX_VIDEO_DURATION_SEC,
  MAX_VIDEO_FILE_SIZE_BYTES,
  readVideoDuration,
  uploadVideoToCloudinary,
  validateOptionalHttpsLink,
} from '../services/videoService';
import type { VideoItem } from '../types';
import {
  getReadableErrorMessageFR,
  OFFLINE_ERROR_FR,
  VIDEO_TOO_LARGE_FR,
} from '../utils/errorMessages';
import { formatTimeSec } from '../utils/format';
import { VideoTrimmer } from './VideoTrimmer';

interface PublishModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublished: (video: VideoItem) => void;
}

type PublishStep = 'pick' | 'trim' | 'compose';

export function PublishModal({
  isOpen,
  onClose,
  onPublished,
}: PublishModalProps) {
  const { profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const [step, setStep] = useState<PublishStep>('pick');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fullDuration, setFullDuration] = useState<number>(0);
  const [trimStartSec, setTrimStartSec] = useState<number>(0);
  const [trimEndSec, setTrimEndSec] = useState<number>(0);
  const [isTrimmed, setIsTrimmed] = useState(false);

  const [caption, setCaption] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTouched, setLinkTouched] = useState(false);
  const [allowDownload, setAllowDownload] = useState<boolean>(
    profile?.allowDownloads ?? true
  );
  const [checkingDuration, setCheckingDuration] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isPreviewPlaying, setIsPreviewPlaying] = useState(true);
  const [isPreviewMuted, setIsPreviewMuted] = useState(true);

  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadStage, setUploadStage] = useState<'idle' | 'cloudinary' | 'firestore'>('idle');

  const effectiveDuration = isTrimmed
    ? Math.min(MAX_VIDEO_DURATION_SEC, Math.max(0.5, trimEndSec - trimStartSec))
    : Math.min(MAX_VIDEO_DURATION_SEC, fullDuration);

  const linkValidation = validateOptionalHttpsLink(linkUrl);

  // Cleanup preview object URL on unmount or change
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (isOpen) {
      setAllowDownload(profile?.allowDownloads ?? true);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setStep('pick');
    setSelectedFile(null);
    setPreviewUrl(null);
    setFullDuration(0);
    setTrimStartSec(0);
    setTrimEndSec(0);
    setIsTrimmed(false);
    setCaption('');
    setLinkUrl('');
    setLinkTouched(false);
    setAllowDownload(profile?.allowDownloads ?? true);
    setErrorMsg(null);
    setCheckingDuration(false);
    setUploading(false);
    setUploadPercent(0);
    setUploadStage('idle');
    setIsPreviewPlaying(true);
    setIsPreviewMuted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Loop compose preview strictly on the chosen excerpt when trimmed
  useEffect(() => {
    if (step !== 'compose' || !isTrimmed) return;
    const el = previewVideoRef.current;
    if (!el) return;

    const seekStart = () => {
      try {
        el.currentTime = trimStartSec;
      } catch {
        // ignore if metadata not ready
      }
    };
    if (el.readyState >= 1) {
      seekStart();
    } else {
      el.addEventListener('loadedmetadata', seekStart, { once: true });
    }

    const onTimeUpdate = () => {
      if (el.currentTime < trimStartSec - 0.1 || el.currentTime >= trimEndSec) {
        try {
          el.currentTime = trimStartSec;
        } catch {
          // ignore
        }
      }
    };
    el.addEventListener('timeupdate', onTimeUpdate);
    return () => {
      el.removeEventListener('loadedmetadata', seekStart);
      el.removeEventListener('timeupdate', onTimeUpdate);
    };
  }, [step, isTrimmed, trimStartSec, trimEndSec, previewUrl]);

  if (!isOpen) return null;

  const openGalleryPicker = () => {
    if (uploading) return;
    setErrorMsg(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    if (!file.type.startsWith('video/')) {
      setErrorMsg('Sélectionne un fichier vidéo valide.');
      return;
    }
    if (file.size > MAX_VIDEO_FILE_SIZE_BYTES) {
      setErrorMsg(VIDEO_TOO_LARGE_FR);
      return;
    }

    setCheckingDuration(true);

    try {
      const detectedDuration = await readVideoDuration(file);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const nextUrl = URL.createObjectURL(file);

      setSelectedFile(file);
      setPreviewUrl(nextUrl);
      setFullDuration(detectedDuration);
      setIsPreviewPlaying(true);

      if (detectedDuration > MAX_VIDEO_DURATION_SEC) {
        setTrimStartSec(0);
        setTrimEndSec(MAX_VIDEO_DURATION_SEC);
        setIsTrimmed(true);
        setStep('trim');
      } else {
        setTrimStartSec(0);
        setTrimEndSec(detectedDuration);
        setIsTrimmed(false);
        setStep('compose');
      }
    } catch (err) {
      setSelectedFile(null);
      setPreviewUrl(null);
      setFullDuration(0);
      setIsTrimmed(false);
      setStep('pick');
      setErrorMsg(
        getReadableErrorMessageFR(err, 'Impossible de lire cette vidéo.')
      );
    } finally {
      setCheckingDuration(false);
    }
  };

  const togglePreviewPlay = () => {
    const el = previewVideoRef.current;
    if (!el) return;
    if (el.paused) {
      if (isTrimmed && (el.currentTime < trimStartSec || el.currentTime >= trimEndSec - 0.05)) {
        try {
          el.currentTime = trimStartSec;
        } catch {
          // ignore
        }
      }
      el.play().catch(() => {});
      setIsPreviewPlaying(true);
    } else {
      el.pause();
      setIsPreviewPlaying(false);
    }
  };

  const handlePublish = async () => {
    if (!selectedFile || !profile || uploading) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg(OFFLINE_ERROR_FR);
      return;
    }

    if (linkUrl.trim() && !linkValidation.valid) {
      setLinkTouched(true);
      setErrorMsg(
        linkValidation.error || 'Lien invalide : il doit commencer par https://'
      );
      return;
    }

    setErrorMsg(null);
    setUploading(true);
    setUploadPercent(0);
    setUploadStage('cloudinary');

    try {
      const uploaded = await uploadVideoToCloudinary(selectedFile, (pct) => {
        setUploadPercent(pct);
      });

      setUploadStage('firestore');

      let finalVideoUrl = uploaded.videoUrl;
      let finalThumbnailUrl = uploaded.thumbnailUrl;
      let finalDuration = Math.min(
        MAX_VIDEO_DURATION_SEC,
        uploaded.duration > 0 && uploaded.duration <= MAX_VIDEO_DURATION_SEC
          ? uploaded.duration
          : fullDuration
      );

      if (isTrimmed) {
        const clipLen = Math.min(
          MAX_VIDEO_DURATION_SEC,
          Math.max(0.5, Math.round((trimEndSec - trimStartSec) * 10) / 10)
        );
        finalVideoUrl = buildCloudinaryTrimmedVideoUrl(
          uploaded.videoUrl,
          trimStartSec,
          clipLen
        );
        finalThumbnailUrl = buildCloudinaryThumbnailUrl(
          uploaded.videoUrl,
          uploaded.publicId,
          trimStartSec
        );
        finalDuration = clipLen;
      }

      const newVideo = await createPublishedVideoDoc({
        profile,
        videoUrl: finalVideoUrl,
        thumbnailUrl: finalThumbnailUrl,
        caption,
        duration: finalDuration,
        linkUrl: linkValidation.normalized,
        allowDownload,
      });

      onPublished(newVideo);
    } catch (err) {
      setErrorMsg(
        getReadableErrorMessageFR(
          err,
          'Une erreur est survenue pendant la publication. Réessaie.'
        )
      );
      setUploading(false);
      setUploadStage('idle');
    }
  };

  const formattedDuration =
    effectiveDuration >= 10
      ? formatTimeSec(Math.round(effectiveDuration))
      : `${effectiveDuration.toFixed(1).replace('.', ',')} s`;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#050507] text-white md:absolute"
      role="dialog"
      aria-modal="true"
      aria-label="Publier une vidéo"
    >
      {/* Hidden native gallery picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Step 2: Interactive trimmer for videos longer than 30 seconds */}
      {step === 'trim' && previewUrl && selectedFile ? (
        <VideoTrimmer
          previewUrl={previewUrl}
          totalDuration={fullDuration}
          initialStart={trimStartSec}
          initialEnd={trimEndSec}
          onCancel={openGalleryPicker}
          onConfirm={({ startSec, endSec }) => {
            setTrimStartSec(startSec);
            setTrimEndSec(endSec);
            setIsTrimmed(true);
            setIsPreviewPlaying(true);
            setStep('compose');
          }}
        />
      ) : step === 'compose' && previewUrl && selectedFile ? (
        /* Step 3: Full-screen vertical preview + caption + optional link */
        <div className="relative flex h-full w-full flex-col overflow-hidden bg-black">
          <video
            ref={previewVideoRef}
            src={previewUrl}
            autoPlay
            loop={!isTrimmed}
            playsInline
            muted={isPreviewMuted}
            onClick={togglePreviewPlay}
            className="absolute inset-0 h-full w-full object-cover cursor-pointer"
          />

          {/* Top scrim & controls */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28 bg-gradient-to-b from-black/78 via-black/38 to-transparent" />
          <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-safe">
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              aria-label="Fermer la publication"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65 disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="min-w-0 text-center text-[11px] font-semibold text-white/95 tabular-nums drop-shadow-sm">
              {isTrimmed ? (
                <span className="truncate block">
                  Extrait : {formatTimeSec(trimStartSec)}–{formatTimeSec(trimEndSec)} ({formattedDuration})
                </span>
              ) : (
                <span>Durée : {formattedDuration} / 0:30</span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPreviewMuted((m) => !m)}
                aria-label={isPreviewMuted ? 'Activer le son' : 'Couper le son'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65"
              >
                {isPreviewMuted ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#e24a98]" />
                )}
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={openGalleryPicker}
                aria-label="Changer de vidéo"
                className="flex h-10 items-center gap-1 rounded-full bg-black/45 px-2.5 text-xs font-medium text-white backdrop-blur-md hover:bg-black/65 disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Changer</span>
              </button>
            </div>
          </div>

          {/* Center pause indicator when tapped */}
          {!isPreviewPlaying && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md">
                <Play className="ml-0.5 h-8 w-8 fill-white text-white" />
              </div>
            </div>
          )}

          {/* Bottom composer overlay */}
          <div
            className="relative z-20 mt-auto bg-gradient-to-t from-black/95 via-black/82 to-transparent px-4 pt-10 pb-5"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            {isTrimmed && (
              <div className="mb-3 flex justify-start">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setStep('trim')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-black/60 px-3 text-[11px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md hover:bg-black/80 disabled:opacity-45"
                >
                  <Scissors className="h-3 w-3 text-[#e24a98]" />
                  <span>Modifier l’extrait</span>
                </button>
              </div>
            )}

            <div className="mb-1 flex items-center justify-between text-xs text-white/75">
              <label htmlFor="publish-caption" className="font-medium">
                Légende (hashtags acceptés)
              </label>
              <span className="tabular-nums text-white/60">
                {caption.length} / {MAX_CAPTION_LENGTH}
              </span>
            </div>

            <textarea
              id="publish-caption"
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={MAX_CAPTION_LENGTH}
              disabled={uploading}
              placeholder="Décris ta vidéo… #medbint #creation"
              className="w-full resize-none rounded-2xl bg-black/55 px-4 py-2.5 text-sm text-white placeholder:text-white/45 backdrop-blur-md ring-1 ring-white/18 focus:outline-none focus:ring-2 focus:ring-[#C9187B] disabled:opacity-50"
            />

            {/* Optional external link field */}
            <div className="mt-3">
              <label
                htmlFor="publish-link"
                className="mb-1 flex items-center gap-1.5 text-xs font-medium text-white/75"
              >
                <Link2 className="h-3.5 w-3.5 text-[#e24a98]" />
                <span>Ajouter un lien (optionnel)</span>
              </label>
              <input
                id="publish-link"
                type="url"
                inputMode="url"
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                  if (errorMsg?.startsWith('Lien invalide')) {
                    setErrorMsg(null);
                  }
                }}
                onBlur={() => setLinkTouched(true)}
                maxLength={MAX_LINK_LENGTH}
                disabled={uploading}
                placeholder="https://exemple.com"
                className={`h-10 w-full rounded-xl bg-black/55 px-3.5 text-xs text-white placeholder:text-white/40 backdrop-blur-md ring-1 focus:outline-none focus:ring-2 disabled:opacity-50 ${
                  linkTouched && linkUrl.trim() && !linkValidation.valid
                    ? 'ring-[#FF1F3D] focus:ring-[#FF1F3D]'
                    : 'ring-white/18 focus:ring-[#C9187B]'
                }`}
              />
              {linkTouched && linkUrl.trim() && !linkValidation.valid && (
                <p className="mt-1 text-[11px] font-medium text-[#ff8b9c]">
                  {linkValidation.error}
                </p>
              )}
            </div>

            {/* Per-video download permission toggle */}
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-black/45 px-3.5 py-2.5 ring-1 ring-white/14 backdrop-blur-md">
              <span className="flex items-center gap-2 text-xs font-medium text-white/90">
                <Download className="h-3.5 w-3.5 text-[#e24a98]" />
                <span>Autoriser le téléchargement</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={allowDownload}
                aria-label="Autoriser le téléchargement de cette vidéo"
                disabled={uploading}
                onClick={() => setAllowDownload((v) => !v)}
                className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50 ${
                  allowDownload ? 'bg-brand-gradient' : 'bg-white/20'
                }`}
              >
                <span
                  className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                    allowDownload ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FF1F3D]/18 px-3 py-2 text-xs text-[#ff9db0] ring-1 ring-[#FF1F3D]/35">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Progress bar during upload */}
            {uploading && (
              <div className="mt-3.5">
                <div className="mb-1.5 flex items-center justify-between text-xs text-white/85">
                  <span>
                    {uploadStage === 'cloudinary'
                      ? 'Envoi de la vidéo…'
                      : 'Enregistrement sur Med-bint…'}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {uploadStage === 'cloudinary' ? `${uploadPercent} %` : '100 %'}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full bg-brand-gradient transition-all duration-150"
                    style={{
                      width: `${
                        uploadStage === 'firestore' ? 100 : uploadPercent
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={uploading || !profile || (Boolean(linkUrl.trim()) && !linkValidation.valid)}
              onClick={() => void handlePublish()}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-gradient text-sm font-semibold text-white shadow-brand-glow transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {uploadStage === 'firestore'
                      ? 'Finalisation…'
                      : 'Publication en cours…'}
                  </span>
                </>
              ) : (
                <span>Publier</span>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Step 1: Initial gallery picker state */
        <div className="flex h-full flex-col px-5 pt-safe pb-8">
          <div className="flex items-center justify-between pt-2">
            <div>
              <h1 className="font-display text-xl font-semibold tracking-tight text-white">
                Publier une vidéo
              </h1>
              <p className="text-xs text-white/55">
                Format vertical · extrait de 30 secondes maximum
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/8 text-white/80 hover:bg-white/14 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#7B2FF7]/18 text-[#e24a98] ring-1 ring-[#C9187B]/35">
              {checkingDuration ? (
                <Loader2 className="h-9 w-9 animate-spin" />
              ) : (
                <Film className="h-9 w-9" strokeWidth={1.8} />
              )}
            </div>

            <h2 className="mt-5 font-display text-lg font-semibold text-white">
              {checkingDuration
                ? 'Vérification de la durée…'
                : 'Sélectionne un clip vertical'}
            </h2>
            <p className="mt-1.5 max-w-[290px] text-xs leading-relaxed text-white/60">
              Choisis une vidéo depuis ta galerie. Si elle dépasse 30 secondes,
              tu pourras sélectionner ton extrait avant de publier.
            </p>

            {errorMsg && (
              <div
                role="alert"
                className="mt-5 flex w-full max-w-[320px] items-start gap-2.5 rounded-2xl bg-[#FF1F3D]/16 px-4 py-3 text-left text-xs font-medium text-[#ff9db0] ring-1 ring-[#FF1F3D]/35"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF1F3D]" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={checkingDuration}
              onClick={openGalleryPicker}
              className="mt-7 flex h-12 w-full max-w-[280px] items-center justify-center gap-2 rounded-2xl bg-brand-gradient px-6 text-sm font-semibold text-white shadow-brand-glow transition-transform hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            >
              <span>Choisir une vidéo</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
