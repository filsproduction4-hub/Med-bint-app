import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { UserProfile, VideoItem } from '../types';
import { OFFLINE_ERROR_FR, VIDEO_TOO_LARGE_FR } from '../utils/errorMessages';

export const CLOUDINARY_CLOUD_NAME = 'vlsr8a4a';
export const CLOUDINARY_UPLOAD_PRESET = 'medbint_videos';
export const MAX_VIDEO_DURATION_SEC = 30;
export const MAX_VIDEO_FILE_SIZE_BYTES = 100 * 1024 * 1024;
export const MAX_CAPTION_LENGTH = 150;
export const MAX_LINK_LENGTH = 500;

const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`;

export interface CloudinaryUploadResult {
  videoUrl: string;
  thumbnailUrl: string;
  publicId: string;
  duration: number;
}

function formatCloudinarySec(value: number): string {
  const safe = Math.max(0, Math.round(value * 10) / 10);
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

export function buildCloudinaryTrimmedVideoUrl(
  secureUrl: string,
  startSec: number,
  durationSec: number
): string {
  const safeStart = Math.max(0, startSec);
  const safeDuration = Math.min(
    MAX_VIDEO_DURATION_SEC,
    Math.max(0.5, durationSec)
  );
  const transform = `so_${formatCloudinarySec(safeStart)},du_${formatCloudinarySec(safeDuration)}`;
  if (!secureUrl.includes('/video/upload/')) return secureUrl;
  return secureUrl.replace('/video/upload/', `/video/upload/${transform}/`);
}

export function buildCloudinaryThumbnailUrl(
  secureUrl: string,
  publicId?: string,
  startSec = 0
): string {
  const soParam = `so_${formatCloudinarySec(startSec)}`;
  if (publicId) {
    return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/video/upload/${soParam},f_jpg,q_auto,w_720/${publicId}.jpg`;
  }
  const transformed = secureUrl.replace(
    '/video/upload/',
    `/video/upload/${soParam},f_jpg,q_auto,w_720/`
  );
  return transformed.replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg');
}

export function validateOptionalHttpsLink(raw: string): {
  valid: boolean;
  normalized: string;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: '', error: null };
  }
  if (!trimmed.startsWith('https://')) {
    return {
      valid: false,
      normalized: '',
      error: 'Lien invalide : il doit commencer par https://',
    };
  }
  if (trimmed.length > MAX_LINK_LENGTH) {
    return {
      valid: false,
      normalized: '',
      error: `Lien invalide : trop long (${MAX_LINK_LENGTH} caractères maximum).`,
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'Lien invalide : il ne doit pas contenir d’espaces.',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
      return {
        valid: false,
        normalized: '',
        error: 'Lien invalide. Exemple : https://monsite.com',
      };
    }
    return { valid: true, normalized: trimmed, error: null };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'Lien invalide : saisis une adresse complète commençant par https://',
    };
  }
}

export function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const el = document.createElement('video');
    el.preload = 'metadata';
    el.muted = true;
    el.playsInline = true;

    let settled = false;
    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(objectUrl);
      cb();
    };

    const timeoutId = window.setTimeout(() => {
      finish(() =>
        reject(new Error('Impossible de lire la durée de cette vidéo.'))
      );
    }, 10000);

    el.onloadedmetadata = () => {
      const dur = el.duration;
      if (!Number.isFinite(dur) || dur <= 0) {
        finish(() =>
          reject(new Error('Impossible de lire la durée de cette vidéo.'))
        );
        return;
      }
      finish(() => resolve(dur));
    };

    el.onerror = () => {
      finish(() =>
        reject(new Error("Ce fichier vidéo n'est pas pris en charge."))
      );
    };

    el.src = objectUrl;
  });
}

export function uploadVideoToCloudinary(
  file: File,
  onProgress: (percent: number) => void
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      reject(new Error(OFFLINE_ERROR_FR));
      return;
    }
    if (file.size > MAX_VIDEO_FILE_SIZE_BYTES) {
      reject(new Error(VIDEO_TOO_LARGE_FR));
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', CLOUDINARY_UPLOAD_URL, true);
    xhr.timeout = 120000;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onerror = () => {
      reject(new Error(OFFLINE_ERROR_FR));
    };

    xhr.ontimeout = () => {
      reject(
        new Error(
          'L’envoi de la vidéo a pris trop de temps. Vérifie ta connexion et réessaie.'
        )
      );
    };

    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        let serverDetail = '';
        try {
          const errJson = JSON.parse(xhr.responseText);
          serverDetail = String(errJson?.error?.message || '').toLowerCase();
        } catch {
          // ignore parse error
        }

        if (
          xhr.status === 413 ||
          serverDetail.includes('file size too large') ||
          serverDetail.includes('too large') ||
          serverDetail.includes('maximum')
        ) {
          reject(new Error(VIDEO_TOO_LARGE_FR));
          return;
        }
        if (
          serverDetail.includes('unsupported') ||
          serverDetail.includes('invalid video') ||
          serverDetail.includes('format')
        ) {
          reject(
            new Error(
              'Format vidéo non pris en charge. Choisis une vidéo MP4 ou MOV.'
            )
          );
          return;
        }
        reject(new Error("Impossible d'envoyer la vidéo. Réessaie."));
        return;
      }

      try {
        const data = JSON.parse(xhr.responseText) as {
          secure_url?: string;
          public_id?: string;
          duration?: number;
        };
        if (!data.secure_url) {
          reject(
            new Error("Impossible de finaliser l'envoi de la vidéo. Réessaie.")
          );
          return;
        }
        const thumbnailUrl = buildCloudinaryThumbnailUrl(
          data.secure_url,
          data.public_id
        );
        resolve({
          videoUrl: data.secure_url,
          thumbnailUrl,
          publicId: data.public_id || '',
          duration: Number(data.duration || 0),
        });
      } catch {
        reject(new Error("Impossible d'envoyer la vidéo. Réessaie."));
      }
    };

    xhr.send(formData);
  });
}

function splitCaptionAndTags(caption: string): {
  body: string;
  tags: string;
} {
  const trimmed = caption.trim();
  const hashtags = trimmed.match(/#[\p{L}\p{N}_-]+/gu) ?? [];
  return {
    body: trimmed,
    tags: hashtags.slice(0, 6).join(' '),
  };
}

function mapFirestoreVideoDoc(id: string, data: Record<string, unknown>): VideoItem {
  const rawUsername = String(data.authorUsername ?? 'membre').replace(/^@+/, '');
  const displayName = String(data.authorDisplayName ?? rawUsername);
  const fullCaption = String(data.caption ?? '');
  const { tags } = splitCaptionAndTags(fullCaption);
  const toDate = (v: unknown): Date | null => {
    if (v instanceof Timestamp) return v.toDate();
    if (v instanceof Date) return v;
    return null;
  };
  const createdAt = toDate(data.createdAt);

  return {
    id,
    isPublished: true,
    authorId: String(data.authorId ?? ''),
    username: `@${rawUsername}`,
    displayName,
    avatarInitials: displayName.slice(0, 2).toUpperCase() || 'MB',
    avatarBg: 'linear-gradient(135deg, #FF3D47 0%, #8f1a24 100%)',
    avatarUrl: String(data.authorPhotoURL ?? '') || undefined,
    caption: fullCaption,
    tags: tags || '',
    category: 'Nouveau',
    audioTitle: `Son original — ${displayName}`,
    posterUrl: String(data.thumbnailUrl ?? ''),
    videoUrl: String(data.videoUrl ?? ''),
    fallbackGradient: 'linear-gradient(180deg, #16161d 0%, #050507 100%)',
    ambientHex: '#3a1a1f',
    durationSec: Number(data.duration ?? 15) || 15,
    atmosphere: 'dust',
    motion: 'dolly-in',
    likes: Number(data.likesCount ?? 0) || 0,
    comments: [],
    bookmarks: Number(data.bookmarksCount ?? 0) || 0,
    shares: Number(data.sharesCount ?? 0) || 0,
    location: 'Med-bint',
    createdAt,
    viewsCount: Number(data.viewsCount ?? 0) || 0,
    commentsCount: Number(data.commentsCount ?? 0) || 0,
    totalWatchSeconds: Number(data.totalWatchSeconds ?? 0) || 0,
    earningsCfa: Number(data.earningsCfa ?? 0) || 0,
    sponsored: Boolean(data.sponsored),
    boostedUntil: toDate(data.boostedUntil),
    linkUrl: String(data.linkUrl ?? ''),
    linkClicks: Number(data.linkClicks ?? 0) || 0,
    allowDownload:
      data.allowDownload === undefined ? true : Boolean(data.allowDownload),
  };
}

export async function createPublishedVideoDoc(params: {
  profile: UserProfile;
  videoUrl: string;
  thumbnailUrl: string;
  caption: string;
  duration: number;
  linkUrl?: string;
  allowDownload?: boolean;
}): Promise<VideoItem> {
  const { profile, videoUrl, thumbnailUrl } = params;
  const caption = params.caption.trim().slice(0, MAX_CAPTION_LENGTH);
  const roundedDuration = Math.min(
    MAX_VIDEO_DURATION_SEC,
    Math.max(0.1, Math.round(params.duration * 100) / 100)
  );
  const linkCheck = validateOptionalHttpsLink(params.linkUrl ?? '');
  if (!linkCheck.valid) {
    throw new Error(
      linkCheck.error || 'Lien invalide : il doit commencer par https://'
    );
  }
  const allowDownload = params.allowDownload ?? true;

  const videosCol = collection(db, 'videos');
  const videoRef = doc(videosCol);
  const docId = videoRef.id;

  const payload = {
    authorId: profile.uid,
    authorUsername: profile.username,
    authorDisplayName: profile.displayName.slice(0, 60),
    authorPhotoURL:
      profile.photoURL && profile.photoURL.startsWith('https://')
        ? profile.photoURL.slice(0, 500)
        : '',
    videoUrl,
    thumbnailUrl,
    caption,
    duration: roundedDuration,
    createdAt: serverTimestamp(),
    viewsCount: 0,
    likesCount: 0,
    commentsCount: 0,
    bookmarksCount: 0,
    sharesCount: 0,
    totalWatchSeconds: 0,
    earningsCfa: 0,
    sponsored: false,
    boostedUntil: null,
    linkUrl: linkCheck.normalized,
    linkClicks: 0,
    allowDownload,
  };

  try {
    await setDoc(videoRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `videos/${docId}`);
  }

  return mapFirestoreVideoDoc(docId, {
    ...payload,
    createdAt: new Date(),
  });
}

export async function fetchPublishedVideos(maxCount = 30): Promise<VideoItem[]> {
  const safeLimit = Math.min(50, Math.max(1, maxCount));
  const path = 'videos';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapFirestoreVideoDoc(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribePublishedVideos(
  maxCount: number,
  onChange: (videos: VideoItem[]) => void
): Unsubscribe {
  const safeLimit = Math.min(50, Math.max(1, maxCount));
  const path = 'videos';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(safeLimit)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) =>
        mapFirestoreVideoDoc(d.id, d.data() as Record<string, unknown>)
      );
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

