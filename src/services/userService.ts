import { signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { UserProfile } from '../types';
import { isOfflineError, OFFLINE_ERROR_FR } from '../utils/errorMessages';

export const USERNAME_PATTERN = /^[a-z0-9_\-]{3,24}$/;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;
export const DISPLAY_NAME_MAX = 60;
export const BIO_MAX = 160;
export const PHOTO_URL_MAX = 500;

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_\-]/g, '');
}

export function sanitizePhotoUrl(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('https://')) return '';
  return trimmed.slice(0, PHOTO_URL_MAX);
}

function mapDocToProfile(data: Record<string, unknown>): UserProfile {
  const toDate = (v: unknown): Date | null => {
    if (v instanceof Timestamp) return v.toDate();
    if (v instanceof Date) return v;
    return null;
  };
  return {
    uid: String(data.uid ?? ''),
    username: String(data.username ?? ''),
    displayName: String(data.displayName ?? ''),
    photoURL: String(data.photoURL ?? ''),
    bio: String(data.bio ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    followersCount: Number(data.followersCount ?? 0),
    followingCount: Number(data.followingCount ?? 0),
    likesReceived: Number(data.likesReceived ?? 0),
    balanceCfa: Number(data.balanceCfa ?? 0),
    pointsFils: Number(data.pointsFils ?? 0),
    watchHours: Number(data.watchHours ?? 0),
    withdrawalsUnlocked: Boolean(data.withdrawalsUnlocked),
    pendingWithdrawalId:
      typeof data.pendingWithdrawalId === 'string' && data.pendingWithdrawalId
        ? data.pendingWithdrawalId
        : null,
    allowDownloads:
      data.allowDownloads === undefined ? true : Boolean(data.allowDownloads),
  };
}

export async function isUsernameAvailable(rawUsername: string): Promise<boolean> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_PATTERN.test(username)) {
    return false;
  }
  const path = `usernames/${username}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapDocToProfile(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfileAtomic(
  user: User,
  rawUsername: string,
  rawDisplayName?: string
): Promise<UserProfile> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error('USERNAME_INVALID');
  }

  const displayName = (rawDisplayName?.trim() || username).slice(
    0,
    DISPLAY_NAME_MAX
  );
  const photoURL = sanitizePhotoUrl(user.photoURL);

  const userRef = doc(db, 'users', user.uid);
  const usernameRef = doc(db, 'usernames', username);

  // Double-check uniqueness just before atomic batch write
  const existingUsername = await getDoc(usernameRef);
  if (existingUsername.exists()) {
    throw new Error('USERNAME_TAKEN');
  }

  const batch = writeBatch(db);
  batch.set(userRef, {
    uid: user.uid,
    username,
    displayName,
    photoURL,
    bio: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    followersCount: 0,
    followingCount: 0,
    likesReceived: 0,
    balanceCfa: 0,
    pointsFils: 0,
    watchHours: 0,
    withdrawalsUnlocked: false,
    allowDownloads: true,
  });

  batch.set(usernameRef, {
    uid: user.uid,
    username,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    // Re-check if race condition took the username
    try {
      const check = await getDoc(usernameRef);
      if (check.exists() && check.data()?.uid !== user.uid) {
        throw new Error('USERNAME_TAKEN');
      }
    } catch (inner) {
      if (inner instanceof Error && inner.message === 'USERNAME_TAKEN') {
        throw inner;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  const fresh = await fetchUserProfile(user.uid);
  if (fresh) return fresh;

  return {
    uid: user.uid,
    username,
    displayName,
    photoURL,
    bio: '',
    createdAt: new Date(),
    updatedAt: new Date(),
    followersCount: 0,
    followingCount: 0,
    likesReceived: 0,
    balanceCfa: 0,
    pointsFils: 0,
    watchHours: 0,
    withdrawalsUnlocked: false,
    allowDownloads: true,
  };
}

export async function ensureGoogleUserProfile(user: User): Promise<UserProfile> {
  const existing = await fetchUserProfile(user.uid);
  if (existing) return existing;

  const seedRaw =
    user.displayName || user.email?.split('@')[0] || `membre_${user.uid.slice(0, 6)}`;
  let base = normalizeUsername(seedRaw);
  if (base.length < USERNAME_MIN) {
    base = `medbint_${user.uid.slice(0, 5).toLowerCase()}`;
  }
  base = base.slice(0, 18);

  let chosen = base;
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate =
      attempt === 0
        ? base
        : `${base.slice(0, 18)}${Math.floor(100 + Math.random() * 899)}`.slice(
            0,
            USERNAME_MAX
          );
    const available = await isUsernameAvailable(candidate);
    if (available) {
      chosen = candidate;
      break;
    }
  }

  return createUserProfileAtomic(user, chosen, user.displayName || chosen);
}

export async function updateUserProfileFields(
  uid: string,
  patch: { displayName: string; bio: string; photoURL: string }
): Promise<UserProfile | null> {
  const displayName = patch.displayName.trim().slice(0, DISPLAY_NAME_MAX);
  if (!displayName) {
    throw new Error('DISPLAY_NAME_REQUIRED');
  }
  const bio = patch.bio.trim().slice(0, BIO_MAX);
  const rawPhoto = patch.photoURL.trim();
  if (rawPhoto) {
    try {
      const parsed = new URL(rawPhoto);
      if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
        throw new Error('PHOTO_URL_INVALID');
      }
    } catch {
      throw new Error('PHOTO_URL_INVALID');
    }
  }
  const photoURL = rawPhoto.slice(0, PHOTO_URL_MAX);

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName,
      bio,
      photoURL,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return fetchUserProfile(uid);
}

export async function updateUserDownloadSetting(
  uid: string,
  allowDownloads: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      allowDownloads,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Apply the creator's general preference to their existing videos (max 50 per list rule)
  try {
    const videosSnap = await getDocs(
      query(collection(db, 'videos'), where('authorId', '==', uid), limit(50))
    );
    if (!videosSnap.empty) {
      const batch = writeBatch(db);
      videosSnap.docs.forEach((videoDoc) => {
        batch.update(videoDoc.ref, { allowDownload: allowDownloads });
      });
      await batch.commit();
    }
  } catch (err) {
    console.warn('Could not sync allowDownload across existing videos:', err);
  }
}

export type SessionCheckResult =
  | { ok: true; uid: string }
  | { ok: false; reason: 'expired' | 'offline'; message: string };

/**
 * Verifies the active Firebase Auth session and refreshes the ID token if
 * expired or close to expiration. If refresh fails (non-network), signs out
 * cleanly so the UI can redirect the user to sign-in with a clear message.
 */
export async function ensureFreshAuthSession(): Promise<SessionCheckResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      ok: false,
      reason: 'expired',
      message: 'Ta session a expiré. Connecte-toi pour continuer.',
    };
  }

  try {
    const tokenResult = await currentUser.getIdTokenResult(false);
    const expiresAtMs = Date.parse(tokenResult.expirationTime);
    const needsRefresh =
      !Number.isFinite(expiresAtMs) || expiresAtMs - Date.now() < 60_000;

    if (needsRefresh) {
      await currentUser.getIdToken(true);
    }
    return { ok: true, uid: currentUser.uid };
  } catch (err) {
    if (isOfflineError(err)) {
      return {
        ok: false,
        reason: 'offline',
        message: OFFLINE_ERROR_FR,
      };
    }

    try {
      await currentUser.getIdToken(true);
      return { ok: true, uid: currentUser.uid };
    } catch (refreshErr) {
      if (isOfflineError(refreshErr)) {
        return {
          ok: false,
          reason: 'offline',
          message: OFFLINE_ERROR_FR,
        };
      }
      await signOut(auth).catch(() => {});
      return {
        ok: false,
        reason: 'expired',
        message: 'Ta session a expiré. Reconnecte-toi pour continuer.',
      };
    }
  }
}

export async function forceRefreshAuthSession(): Promise<SessionCheckResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      ok: false,
      reason: 'expired',
      message: 'Ta session a expiré. Connecte-toi pour continuer.',
    };
  }

  try {
    await currentUser.getIdToken(true);
    return { ok: true, uid: currentUser.uid };
  } catch (err) {
    if (isOfflineError(err)) {
      return {
        ok: false,
        reason: 'offline',
        message: OFFLINE_ERROR_FR,
      };
    }
    await signOut(auth).catch(() => {});
    return {
      ok: false,
      reason: 'expired',
      message: 'Ta session a expiré. Reconnecte-toi pour continuer.',
    };
  }
}

export function getAuthErrorMessageFR(error: unknown): string {
  if (isOfflineError(error)) {
    return OFFLINE_ERROR_FR;
  }

  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  if (msg === 'USERNAME_TAKEN') {
    return "Ce nom d'utilisateur est déjà pris. Choisis-en un autre.";
  }
  if (msg === 'USERNAME_INVALID') {
    return "Le nom d'utilisateur doit contenir entre 3 et 24 caractères (lettres, chiffres, _ ou -).";
  }
  if (msg === 'DISPLAY_NAME_REQUIRED') {
    return 'Le nom affiché ne peut pas être vide.';
  }
  if (msg === 'PHOTO_URL_INVALID') {
    return "Lien invalide : l'adresse de la photo doit commencer par https://.";
  }

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cette adresse e-mail.';
    case 'auth/invalid-email':
      return "Cette adresse e-mail n'est pas valide.";
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-mail ou mot de passe incorrect.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Réessaie dans quelques instants.';
    case 'auth/popup-closed-by-user':
      return 'Connexion annulée.';
    case 'auth/popup-blocked':
      return 'La fenêtre Google a été bloquée par ton navigateur. Autorise les fenêtres contextuelles et réessaie.';
    case 'auth/operation-not-allowed':
      return "La connexion par e-mail n'est pas encore activée dans les réglages du projet.";
    case 'auth/network-request-failed':
      return OFFLINE_ERROR_FR;
    default:
      return "Une erreur est survenue lors de l'authentification. Réessaie.";
  }
}
