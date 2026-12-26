import {
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type {
  BlockedUser,
  ReportItem,
  ReportReasonId,
  ReportStatus,
  ReportTargetType,
  UserProfile,
} from '../types';

export interface ReportReasonOption {
  id: ReportReasonId;
  label: string;
}

export const REPORT_REASONS: readonly ReportReasonOption[] = [
  { id: 'violence', label: 'Contenu violent ou choquant' },
  { id: 'harassment', label: 'Harcèlement' },
  { id: 'sexual', label: 'Contenu sexuel' },
  { id: 'spam', label: 'Arnaque ou spam' },
  { id: 'copyright', label: 'Droits d’auteur' },
  { id: 'other', label: 'Autre' },
] as const;

export const REPORT_CONFIRMATION_FR =
  'Merci, notre équipe va examiner ce contenu';

function toDate(v: unknown): Date | null {
  if (v instanceof Timestamp) return v.toDate();
  if (v instanceof Date) return v;
  return null;
}

function mapReportDoc(id: string, data: Record<string, unknown>): ReportItem {
  const statusRaw = String(data.status ?? 'pending');
  const status: ReportStatus =
    statusRaw === 'removed' || statusRaw === 'ignored' ? statusRaw : 'pending';
  const typeRaw = String(data.targetType ?? 'video');
  const targetType: ReportTargetType =
    typeRaw === 'comment' || typeRaw === 'user' ? typeRaw : 'video';

  return {
    id,
    targetType,
    targetId: String(data.targetId ?? ''),
    parentVideoId: String(data.parentVideoId ?? ''),
    isSponsoredParent: Boolean(data.isSponsoredParent),
    contentAuthorId: String(data.contentAuthorId ?? ''),
    contentAuthorUsername: String(data.contentAuthorUsername ?? ''),
    contentPreview: String(data.contentPreview ?? ''),
    contentThumbnailUrl: String(data.contentThumbnailUrl ?? ''),
    reporterId: String(data.reporterId ?? ''),
    reporterUsername: String(data.reporterUsername ?? ''),
    reason: (String(data.reason ?? 'other') as ReportReasonId),
    reasonLabel: String(data.reasonLabel ?? 'Autre'),
    details: String(data.details ?? ''),
    status,
    createdAt: toDate(data.createdAt),
    resolvedAt: toDate(data.resolvedAt),
    resolvedBy: String(data.resolvedBy ?? ''),
  };
}

function mapBlockedDoc(data: Record<string, unknown>): BlockedUser {
  return {
    userId: String(data.userId ?? ''),
    blockedUserId: String(data.blockedUserId ?? ''),
    blockedUsername: String(data.blockedUsername ?? ''),
    blockedDisplayName: String(data.blockedDisplayName ?? ''),
    blockedPhotoURL: String(data.blockedPhotoURL ?? ''),
    createdAt: toDate(data.createdAt),
  };
}

export async function createReport(params: {
  reporter: UserProfile;
  targetType: ReportTargetType;
  targetId: string;
  parentVideoId?: string;
  isSponsoredParent?: boolean;
  contentAuthorId?: string;
  contentAuthorUsername?: string;
  contentPreview?: string;
  contentThumbnailUrl?: string;
  reason: ReportReasonId;
  details?: string;
}): Promise<ReportItem> {
  const reasonOption =
    REPORT_REASONS.find((r) => r.id === params.reason) ?? REPORT_REASONS[5];
  const reportRef = doc(collection(db, 'signalements'));
  const safeThumb =
    params.contentThumbnailUrl &&
    params.contentThumbnailUrl.startsWith('https://')
      ? params.contentThumbnailUrl.slice(0, 600)
      : '';

  const payload = {
    targetType: params.targetType,
    targetId: String(params.targetId).slice(0, 128),
    parentVideoId: String(params.parentVideoId ?? '').slice(0, 128),
    isSponsoredParent: Boolean(params.isSponsoredParent),
    contentAuthorId: String(params.contentAuthorId ?? '').slice(0, 128),
    contentAuthorUsername: String(params.contentAuthorUsername ?? '').slice(0, 60),
    contentPreview: String(params.contentPreview ?? '').trim().slice(0, 300),
    contentThumbnailUrl: safeThumb,
    reporterId: params.reporter.uid,
    reporterUsername: params.reporter.username,
    reason: reasonOption.id,
    reasonLabel: reasonOption.label,
    details: String(params.details ?? '').trim().slice(0, 500),
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    resolvedAt: null,
    resolvedBy: '',
  };

  try {
    await setDoc(reportRef, payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `signalements/${reportRef.id}`
    );
  }

  return mapReportDoc(reportRef.id, {
    ...payload,
    createdAt: new Date(),
  });
}

export function subscribeReportsForAdmin(
  onChange: (reports: ReportItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'signalements'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapReportDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          const aPending = a.status === 'pending' ? 0 : 1;
          const bPending = b.status === 'pending' ? 0 : 1;
          if (aPending !== bPending) return aPending - bPending;
          return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);
        });
      onChange(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'signalements');
    }
  );
}

export async function resolveReport(
  reportId: string,
  adminUid: string,
  decision: 'removed' | 'ignored'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'signalements', reportId), {
      status: decision,
      resolvedAt: serverTimestamp(),
      resolvedBy: adminUid,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `signalements/${reportId}`
    );
  }
}

/**
 * Permanently deletes a published video document and cleans up all attached
 * comments, likes, and bookmarks across users.
 * Throws if deleting the video document itself fails.
 */
export async function purgeVideoAndRelatedData(videoId: string): Promise<void> {
  if (!videoId) return;
  const videoRef = doc(db, 'videos', videoId);
  const videoSnap = await getDoc(videoRef);

  // 1. Delete the video doc first so all open clients remove it immediately
  //    and Firestore rules allow cascading comment cleanup.
  if (videoSnap.exists()) {
    try {
      await deleteDoc(videoRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `videos/${videoId}`);
    }
  }

  // 2. Delete all comments attached to the video (paginated in batches <= 100 read / 400 delete)
  let hasMoreComments = true;
  while (hasMoreComments) {
    try {
      const commentsSnap = await getDocs(
        query(collection(db, 'videos', videoId, 'comments'), limit(100))
      );
      if (commentsSnap.empty) {
        hasMoreComments = false;
        break;
      }
      const batch = writeBatch(db);
      for (const cDoc of commentsSnap.docs) {
        batch.delete(cDoc.ref);
      }
      await batch.commit();
      if (commentsSnap.size < 100) {
        hasMoreComments = false;
      }
    } catch (err) {
      console.warn('Could not clean up video comments:', err);
      hasMoreComments = false;
    }
  }

  // 3. Delete all user likes & bookmarks pointing to this video
  let lastUserDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  let hasMoreUsers = true;
  while (hasMoreUsers) {
    try {
      const usersQuery: Query<DocumentData> = lastUserDoc
        ? query(collection(db, 'users'), startAfter(lastUserDoc), limit(200))
        : query(collection(db, 'users'), limit(200));
      const usersSnap: QuerySnapshot<DocumentData> = await getDocs(usersQuery);
      if (usersSnap.empty) {
        hasMoreUsers = false;
        break;
      }

      const refsToDelete: DocumentReference<DocumentData>[] = [];
      const userIds: string[] = usersSnap.docs.map((d) => d.id);
      const checks = await Promise.all(
        userIds.flatMap((uid) => [
          getDoc(doc(db, 'users', uid, 'likes', videoId)).catch(() => null),
          getDoc(doc(db, 'users', uid, 'bookmarks', videoId)).catch(() => null),
        ])
      );
      for (const snap of checks) {
        if (snap && snap.exists()) {
          refsToDelete.push(snap.ref);
        }
      }

      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }

      lastUserDoc = usersSnap.docs[usersSnap.docs.length - 1];
      if (usersSnap.size < 200) {
        hasMoreUsers = false;
      }
    } catch (err) {
      console.warn('Could not clean up user likes/bookmarks:', err);
      hasMoreUsers = false;
    }
  }
}

export async function deleteReportedContentAndResolve(
  report: ReportItem,
  adminUid: string
): Promise<void> {
  if (report.targetType === 'video' && report.targetId) {
    await purgeVideoAndRelatedData(report.targetId);
  } else if (
    report.targetType === 'comment' &&
    report.parentVideoId &&
    report.targetId
  ) {
    const colName = report.isSponsoredParent
      ? 'sponsored_campaigns'
      : 'videos';
    const parentRef = doc(db, colName, report.parentVideoId);
    const commentRef = doc(
      db,
      colName,
      report.parentVideoId,
      'comments',
      report.targetId
    );
    const [commentSnap, parentSnap] = await Promise.all([
      getDoc(commentRef),
      getDoc(parentRef),
    ]);
    if (commentSnap.exists()) {
      const currentCount = parentSnap.exists()
        ? Math.max(0, Math.floor(Number(parentSnap.data()?.commentsCount ?? 0)))
        : 0;
      if (parentSnap.exists() && currentCount > 0) {
        const batch = writeBatch(db);
        batch.delete(commentRef);
        batch.update(parentRef, { commentsCount: increment(-1) });
        try {
          await batch.commit();
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.DELETE,
            `${colName}/${report.parentVideoId}/comments/${report.targetId}`
          );
        }
      } else {
        try {
          await deleteDoc(commentRef);
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.DELETE,
            `${colName}/${report.parentVideoId}/comments/${report.targetId}`
          );
        }
      }
    }
  } else if (report.targetType === 'user' && report.contentAuthorId) {
    // Purge all published videos (and their comments/likes/bookmarks) by this reported user
    const videosSnap = await getDocs(
      query(
        collection(db, 'videos'),
        where('authorId', '==', report.contentAuthorId),
        limit(50)
      )
    );
    for (const vDoc of videosSnap.docs) {
      await purgeVideoAndRelatedData(vDoc.id);
    }
  }

  await resolveReport(report.id, adminUid, 'removed');
}

// ---- Blocking ----

export function subscribeBlockedUsers(
  userId: string,
  onChange: (list: BlockedUser[]) => void
): Unsubscribe {
  const path = `users/${userId}/blocked`;
  const q = query(collection(db, 'users', userId, 'blocked'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapBlockedDoc(d.data() as Record<string, unknown>))
        .sort(
          (a, b) =>
            (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
        );
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function blockUser(params: {
  blockerUid: string;
  targetUid: string;
  targetUsername: string;
  targetDisplayName?: string;
  targetPhotoURL?: string;
}): Promise<void> {
  const { blockerUid, targetUid } = params;
  if (!blockerUid || !targetUid || blockerUid === targetUid) return;
  const safePhoto =
    params.targetPhotoURL && params.targetPhotoURL.startsWith('https://')
      ? params.targetPhotoURL.slice(0, 500)
      : '';
  const path = `users/${blockerUid}/blocked/${targetUid}`;
  try {
    await setDoc(doc(db, 'users', blockerUid, 'blocked', targetUid), {
      userId: blockerUid,
      blockedUserId: targetUid,
      blockedUsername: params.targetUsername.replace(/^@+/, '').slice(0, 60),
      blockedDisplayName: (params.targetDisplayName || params.targetUsername).slice(
        0,
        60
      ),
      blockedPhotoURL: safePhoto,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUser(
  blockerUid: string,
  targetUid: string
): Promise<void> {
  const path = `users/${blockerUid}/blocked/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'users', blockerUid, 'blocked', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function isUserBlockedByAuthor(
  authorId: string,
  commenterUid: string
): Promise<boolean> {
  if (!authorId || !commenterUid || authorId === commenterUid) return false;
  try {
    const snap = await getDoc(
      doc(db, 'users', authorId, 'blocked', commenterUid)
    );
    return snap.exists();
  } catch {
    return false;
  }
}

// ---- Full Account Deletion (Play Store Compliance) ----

export async function reauthenticateUserForDeletion(
  firebaseUser: User,
  password?: string
): Promise<void> {
  const usesPassword = firebaseUser.providerData.some(
    (p) => p.providerId === 'password'
  );
  if (usesPassword) {
    if (!firebaseUser.email || !password) {
      throw new Error('PASSWORD_REQUIRED');
    }
    const credential = EmailAuthProvider.credential(
      firebaseUser.email,
      password
    );
    await reauthenticateWithCredential(firebaseUser, credential);
    return;
  }
  await reauthenticateWithPopup(firebaseUser, googleProvider);
}

/**
 * Deletes the user's Firestore data (likes, bookmarks, blocked list, follows,
 * points_historique, published videos, comments, username reservation, user doc)
 * and finally deletes the Firebase Auth account.
 * Call `reauthenticateUserForDeletion` FIRST so auth never blocks mid-deletion.
 */
export async function deleteAccountCompletely(params: {
  firebaseUser: User;
  profile: UserProfile | null;
  knownVideoIds: string[];
}): Promise<void> {
  const { firebaseUser, profile, knownVideoIds } = params;
  const uid = firebaseUser.uid;

  // 1. Delete user's comments on known published videos (atomic count decrement)
  const uniqueVideoIds = Array.from(new Set(knownVideoIds));
  for (const videoId of uniqueVideoIds) {
    try {
      const commentsSnap = await getDocs(
        query(
          collection(db, 'videos', videoId, 'comments'),
          where('authorId', '==', uid),
          limit(100)
        )
      );
      if (!commentsSnap.empty) {
        const videoRef = doc(db, 'videos', videoId);
        const videoSnap = await getDoc(videoRef);
        if (videoSnap.exists()) {
          for (const cDoc of commentsSnap.docs) {
            const batch = writeBatch(db);
            batch.delete(cDoc.ref);
            batch.update(videoRef, { commentsCount: increment(-1) });
            await batch.commit().catch(() => {});
          }
        }
      }
    } catch {
      // Continue wiping remaining data even if one video was already deleted
    }
  }

  // 2. Delete user's own likes (and decrement likesCount on surviving videos)
  try {
    const likesSnap = await getDocs(
      query(collection(db, 'users', uid, 'likes'), limit(100))
    );
    for (const likeDoc of likesSnap.docs) {
      const videoId = likeDoc.id;
      try {
        const vRef = doc(db, 'videos', videoId);
        const vSnap = await getDoc(vRef);
        if (vSnap.exists()) {
          const batch = writeBatch(db);
          batch.delete(likeDoc.ref);
          batch.update(vRef, { likesCount: increment(-1) });
          await batch.commit();
        } else {
          await deleteDoc(likeDoc.ref);
        }
      } catch {
        await deleteDoc(likeDoc.ref).catch(() => {});
      }
    }
  } catch {
    // Non-fatal
  }

  // 3. Delete user's bookmarks
  try {
    const bmSnap = await getDocs(
      query(collection(db, 'users', uid, 'bookmarks'), limit(100))
    );
    for (const d of bmSnap.docs) {
      await deleteDoc(d.ref).catch(() => {});
    }
  } catch {
    // Non-fatal
  }

  // 4. Delete user's blocked list
  try {
    const blockedSnap = await getDocs(
      query(collection(db, 'users', uid, 'blocked'), limit(200))
    );
    for (const d of blockedSnap.docs) {
      await deleteDoc(d.ref).catch(() => {});
    }
  } catch {
    // Non-fatal
  }

  // 5. Delete user's outgoing follows
  try {
    const followsSnap = await getDocs(
      query(collection(db, 'follows'), where('followerId', '==', uid), limit(100))
    );
    for (const d of followsSnap.docs) {
      await deleteDoc(d.ref).catch(() => {});
    }
  } catch {
    // Non-fatal
  }

  // 6. Delete user's points_historique (both received & given)
  for (const field of ['authorId', 'likerId'] as const) {
    try {
      const ptsSnap = await getDocs(
        query(
          collection(db, 'points_historique'),
          where(field, '==', uid),
          limit(200)
        )
      );
      for (const d of ptsSnap.docs) {
        await deleteDoc(d.ref).catch(() => {});
      }
    } catch {
      // Non-fatal
    }
  }

  // 7. Delete user's published videos (and any comments underneath them)
  try {
    const myVideosSnap = await getDocs(
      query(collection(db, 'videos'), where('authorId', '==', uid), limit(50))
    );
    for (const vDoc of myVideosSnap.docs) {
      try {
        const subComments = await getDocs(
          query(collection(db, 'videos', vDoc.id, 'comments'), limit(100))
        );
        for (const cDoc of subComments.docs) {
          const batch = writeBatch(db);
          batch.delete(cDoc.ref);
          batch.update(vDoc.ref, { commentsCount: increment(-1) });
          await batch.commit().catch(() => {});
        }
      } catch {
        // Ignore subcomment cleanup failure
      }
      await deleteDoc(vDoc.ref).catch(() => {});
    }
  } catch {
    // Non-fatal
  }

  // 8. Delete username claim
  if (profile?.username) {
    await deleteDoc(doc(db, 'usernames', profile.username)).catch(() => {});
  }

  // 9. Delete user document
  await deleteDoc(doc(db, 'users', uid)).catch(() => {});

  // 10. Finally delete the Firebase Authentication account
  await deleteUser(firebaseUser);
}
