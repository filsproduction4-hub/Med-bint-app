import { MEDBINT_LOGO_SRC } from '../components/MedBintLogo';

const OUTRO_DURATION_MS = 2000;
const MAX_CANVAS_WIDTH = 720;
const MAX_CANVAS_HEIGHT = 1280;

function sanitizeFileSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  return cleaned || 'createur';
}

function buildCloudinaryDownloadUrl(url: string, filenameBase: string): string {
  if (!url.includes('/video/upload/')) return url;
  return url.replace('/video/upload/', `/video/upload/fl_attachment:${filenameBase}/`);
}

function triggerUrlDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  triggerUrlDownload(url, filename);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

async function fetchVideoBlobWithProgress(
  url: string,
  onProgress: (pct: number) => void
): Promise<Blob> {
  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) {
    throw new Error(`HTTP_${response.status}`);
  }

  const contentType = response.headers.get('content-type') || 'video/mp4';
  const totalHeader = response.headers.get('content-length');
  const totalBytes = totalHeader ? Number(totalHeader) : 0;

  if (!response.body || !Number.isFinite(totalBytes) || totalBytes <= 0) {
    onProgress(20);
    const blob = await response.blob();
    onProgress(35);
    return blob;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      const pct = 5 + Math.min(30, Math.round((loaded / totalBytes) * 30));
      onProgress(pct);
    }
  }

  const mergedParts: BlobPart[] = chunks.map(
    (c) =>
      c.buffer.slice(
        c.byteOffset,
        c.byteOffset + c.byteLength
      ) as ArrayBuffer
  );
  return new Blob(mergedParts, { type: contentType });
}

function pickSupportedRecorderMime(): { mimeType: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;

  const candidates: Array<{ mimeType: string; ext: string }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];

  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    } catch {
      // ignore unsupported check
    }
  }
  return null;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawOutroFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  logo: HTMLImageElement | null;
  usernameLabel: string;
  elapsedMs: number;
}): void {
  const { ctx, width, height, logo, usernameLabel, elapsedMs } = params;
  const fadeProgress = Math.min(1, elapsedMs / 360);
  const scale = 0.92 + 0.08 * fadeProgress;

  // Deep black base
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, width, height);

  // Subtle violet-to-red brand ambient glow
  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.44,
    width * 0.04,
    width * 0.5,
    height * 0.44,
    width * 0.65
  );
  glow.addColorStop(0, `rgba(201, 24, 123, ${0.28 * fadeProgress})`);
  glow.addColorStop(0.55, `rgba(123, 47, 247, ${0.14 * fadeProgress})`);
  glow.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalAlpha = fadeProgress;
  ctx.translate(width / 2, height * 0.44);
  ctx.scale(scale, scale);

  const logoSize = Math.round(Math.min(width, height) * 0.24);
  const half = logoSize / 2;
  const cornerRadius = Math.round(logoSize * 0.24);

  if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
    ctx.save();
    drawRoundedRectPath(ctx, -half, -half, logoSize, logoSize, cornerRadius);
    ctx.clip();
    ctx.fillStyle = '#050507';
    ctx.fillRect(-half, -half, logoSize, logoSize);
    const ratio = Math.min(
      logoSize / logo.naturalWidth,
      logoSize / logo.naturalHeight
    );
    const drawW = logo.naturalWidth * ratio;
    const drawH = logo.naturalHeight * ratio;
    ctx.drawImage(logo, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = Math.max(2, Math.round(width * 0.003));
    drawRoundedRectPath(ctx, -half, -half, logoSize, logoSize, cornerRadius);
    ctx.stroke();
  }

  // Brand name "Med-bint"
  const titleFontSize = Math.round(width * 0.072);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${titleFontSize}px "Outfit", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Med-bint', 0, half + Math.round(logoSize * 0.2));

  // Creator handle "@username"
  const handleFontSize = Math.round(width * 0.046);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.font = `600 ${handleFontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    usernameLabel,
    0,
    half + Math.round(logoSize * 0.2) + Math.round(titleFontSize * 1.32)
  );

  ctx.restore();

  // Subtle signature near bottom
  ctx.save();
  ctx.globalAlpha = fadeProgress * 0.6;
  ctx.fillStyle = '#A3A3A3';
  const sigFontSize = Math.max(12, Math.round(width * 0.03));
  ctx.font = `500 ${sigFontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('par Filsproduction', width / 2, height - Math.round(height * 0.07));
  ctx.restore();
}

async function generateVideoWithOutroBlob(params: {
  sourceBlob: Blob;
  username: string;
  onProgress: (pct: number) => void;
}): Promise<{ blob: Blob; ext: string }> {
  const { sourceBlob, username, onProgress } = params;
  const recorderChoice = pickSupportedRecorderMime();
  if (!recorderChoice) {
    throw new Error('UNSUPPORTED_RECORDER');
  }

  const canvas = document.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') {
    throw new Error('UNSUPPORTED_CAPTURE_STREAM');
  }

  const sourceObjectUrl = URL.createObjectURL(sourceBlob);
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceObjectUrl;

  const logoPromise = loadImage(MEDBINT_LOGO_SRC);

  let audioCtx: AudioContext | null = null;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error('METADATA_TIMEOUT')),
        12_000
      );
      const onLoaded = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      const onErr = () => {
        window.clearTimeout(timeout);
        reject(new Error('VIDEO_LOAD_ERROR'));
      };
      if (video.readyState >= 2) {
        onLoaded();
      } else {
        video.addEventListener('loadeddata', onLoaded, { once: true });
        video.addEventListener('error', onErr, { once: true });
      }
    });

    const natW = video.videoWidth || 720;
    const natH = video.videoHeight || 1280;
    const scale = Math.min(
      1,
      MAX_CANVAS_WIDTH / natW,
      MAX_CANVAS_HEIGHT / natH
    );
    const width = Math.max(2, Math.floor((natW * scale) / 2) * 2);
    const height = Math.max(2, Math.floor((natH * scale) / 2) * 2);

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('NO_CANVAS_CONTEXT');
    }

    const canvasStream = canvas.captureStream(30);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Capture audio track silently without playing to user's speakers
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const sourceNode = audioCtx.createMediaElementSource(video);
        const destNode = audioCtx.createMediaStreamDestination();
        sourceNode.connect(destNode);
        const audioTracks = destNode.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          combinedTracks.push(...audioTracks);
        }
      } else {
        video.muted = true;
      }
    } catch {
      video.muted = true;
    }

    const combinedStream = new MediaStream(combinedTracks);
    const recordedChunks: BlobPart[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: recorderChoice.mimeType,
      videoBitsPerSecond: 2_400_000,
    });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunks.push(ev.data);
      }
    };

    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const finalBlob = new Blob(recordedChunks, {
          type: recorderChoice.mimeType,
        });
        if (finalBlob.size < 8192) {
          reject(new Error('EMPTY_RECORDING'));
          return;
        }
        resolve(finalBlob);
      };
      recorder.onerror = () => reject(new Error('RECORDER_ERROR'));
    });

    const logo = await logoPromise;
    const cleanHandle = `@${username.replace(/^@+/, '') || 'createur'}`;
    const totalDuration =
      Number.isFinite(video.duration) && video.duration > 0
        ? Math.min(35, video.duration)
        : 15;

    // Draw initial frame before starting recorder
    ctx.drawImage(video, 0, 0, width, height);
    recorder.start(250);

    // Phase 1: Record main video frames
    await new Promise<void>((resolve, reject) => {
      let finished = false;
      let rafId = 0;

      const finishVideoPhase = () => {
        if (finished) return;
        finished = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(safetyTimer);
        video.removeEventListener('ended', finishVideoPhase);
        video.removeEventListener('error', failVideoPhase);
        resolve();
      };

      const failVideoPhase = () => {
        if (finished) return;
        finished = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(safetyTimer);
        video.removeEventListener('ended', finishVideoPhase);
        video.removeEventListener('error', failVideoPhase);
        reject(new Error('VIDEO_PLAYBACK_FAILED'));
      };

      const safetyTimer = window.setTimeout(
        finishVideoPhase,
        (totalDuration + 6) * 1000
      );

      const renderLoop = () => {
        if (finished) return;
        if (video.readyState >= 2) {
          ctx.drawImage(video, 0, 0, width, height);
          const ratio = Math.min(1, Math.max(0, video.currentTime / totalDuration));
          onProgress(35 + Math.round(ratio * 50));
        }
        if (video.ended) {
          finishVideoPhase();
          return;
        }
        rafId = window.requestAnimationFrame(renderLoop);
      };

      video.addEventListener('ended', finishVideoPhase, { once: true });
      video.addEventListener('error', failVideoPhase, { once: true });

      video.currentTime = 0;
      video
        .play()
        .then(() => {
          rafId = window.requestAnimationFrame(renderLoop);
        })
        .catch(() => {
          video.muted = true;
          video
            .play()
            .then(() => {
              rafId = window.requestAnimationFrame(renderLoop);
            })
            .catch(failVideoPhase);
        });
    });

    // Phase 2: Record ~2s TikTok-style Med-bint outro screen
    await new Promise<void>((resolve) => {
      const outroStart = performance.now();
      const tick = () => {
        const elapsed = performance.now() - outroStart;
        drawOutroFrame({
          ctx,
          width,
          height,
          logo,
          usernameLabel: cleanHandle,
          elapsedMs: elapsed,
        });
        const pct = 85 + Math.min(13, Math.round((elapsed / OUTRO_DURATION_MS) * 13));
        onProgress(pct);

        if (elapsed >= OUTRO_DURATION_MS) {
          resolve();
          return;
        }
        window.requestAnimationFrame(tick);
      };
      tick();
    });

    recorder.stop();
    const outBlob = await stoppedPromise;
    onProgress(100);
    return { blob: outBlob, ext: recorderChoice.ext };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(sourceObjectUrl);
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
    }
  }
}

export async function downloadVideoWithMedBintOutro(params: {
  videoUrl: string;
  username: string;
  videoId: string;
  onProgress: (pct: number) => void;
}): Promise<void> {
  const { videoUrl, username, videoId, onProgress } = params;
  const slug = sanitizeFileSlug(username);
  const baseFilename = `medbint_${slug}_${videoId.slice(0, 8)}`;

  onProgress(5);

  let sourceBlob: Blob;
  try {
    sourceBlob = await fetchVideoBlobWithProgress(videoUrl, onProgress);
  } catch {
    // Fallback cleanly to original Cloudinary attachment download without surfacing any error
    onProgress(100);
    triggerUrlDownload(
      buildCloudinaryDownloadUrl(videoUrl, baseFilename),
      `${baseFilename}.mp4`
    );
    return;
  }

  try {
    const generated = await generateVideoWithOutroBlob({
      sourceBlob,
      username,
      onProgress,
    });
    triggerBlobDownload(generated.blob, `${baseFilename}.${generated.ext}`);
  } catch {
    // Silent fallback to original video when outro generation fails or is unsupported
    onProgress(100);
    const originalExt = sourceBlob.type.includes('webm') ? 'webm' : 'mp4';
    triggerBlobDownload(sourceBlob, `${baseFilename}.${originalExt}`);
  }
}
