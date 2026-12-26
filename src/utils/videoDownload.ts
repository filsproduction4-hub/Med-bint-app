export type DownloadOutcome = 'downloaded' | 'opened_tab';

function sanitizeFileSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  return cleaned || 'createur';
}

function getExtensionFromContentType(contentType: string, fallbackUrl: string): string {
  const normalized = contentType.toLowerCase();
  if (normalized.includes('webm')) return 'webm';
  if (normalized.includes('quicktime') || fallbackUrl.toLowerCase().includes('.mov')) {
    return 'mov';
  }
  return 'mp4';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore cleanup errors
      }
    }, 60_000);
  }
}

function openVideoInNewTab(url: string): void {
  try {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // Never throw or replace current page
  }
}

async function fetchOriginalVideoBlob(
  url: string,
  onProgress: (pct: number) => void
): Promise<Blob> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 90_000);

  let lastReportedPct = 5;
  let lastReportedAt = 0;

  const reportThrottled = (pct: number) => {
    const clamped = Math.max(5, Math.min(98, Math.round(pct)));
    const now = Date.now();
    if (clamped >= lastReportedPct + 2 || now - lastReportedAt >= 120) {
      lastReportedPct = clamped;
      lastReportedAt = now;
      onProgress(clamped);
    }
  };

  try {
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }

    const contentType = response.headers.get('content-type') || 'video/mp4';
    if (
      contentType &&
      !contentType.toLowerCase().includes('video/') &&
      !contentType.toLowerCase().includes('octet-stream')
    ) {
      throw new Error('INVALID_VIDEO_MIME');
    }
    const totalHeader = response.headers.get('content-length');
    const totalBytes = totalHeader ? Number(totalHeader) : 0;

    if (!response.body || !Number.isFinite(totalBytes) || totalBytes <= 0) {
      onProgress(45);
      const blob = await response.blob();
      onProgress(98);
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
        const pct = 5 + (loaded / totalBytes) * 93;
        reportThrottled(pct);
      }
    }

    const mergedParts: BlobPart[] = chunks.map(
      (chunk) =>
        chunk.buffer.slice(
          chunk.byteOffset,
          chunk.byteOffset + chunk.byteLength
        ) as ArrayBuffer
    );

    return new Blob(mergedParts, { type: contentType });
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function downloadOriginalVideo(params: {
  videoUrl: string;
  username: string;
  videoId: string;
  onProgress: (pct: number) => void;
}): Promise<DownloadOutcome> {
  const { videoUrl, username, videoId, onProgress } = params;
  const slug = sanitizeFileSlug(username);
  const baseFilename = `medbint_${slug}_${videoId.slice(0, 8)}`;

  onProgress(5);

  try {
    const blob = await fetchOriginalVideoBlob(videoUrl, onProgress);
    if (!blob || blob.size === 0) {
      throw new Error('EMPTY_VIDEO_BLOB');
    }
    const ext = getExtensionFromContentType(blob.type || '', videoUrl);
    onProgress(100);
    triggerBlobDownload(blob, `${baseFilename}.${ext}`);
    return 'downloaded';
  } catch {
    openVideoInNewTab(videoUrl);
    return 'opened_tab';
  }
}
