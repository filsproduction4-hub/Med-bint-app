import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ConversationItem,
  ConversationParticipantInfo,
  DirectMessageItem,
  UserProfile,
} from '../types';
import { isUserBlockedByAuthor } from './moderationService';

const CONVERSATIONS_COL = 'conversations';
export const MAX_MESSAGE_LENGTH = 500;

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

export function getConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

function normalizeParticipantInfo(
  raw: unknown
): Record<string, ConversationParticipantInfo> {
  const result: Record<string, ConversationParticipantInfo> = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [uid, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const rec = value as Record<string, unknown>;
    result[uid] = {
      username: String(rec.username ?? 'membre').replace(/^@+/, ''),
      displayName: String(rec.displayName ?? rec.username ?? 'Membre'),
      photoURL: String(rec.photoURL ?? ''),
    };
  }
  return result;
}

function normalizeUnreadMap(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [uid, value] of Object.entries(raw as Record<string, unknown>)) {
    const num = Number(value ?? 0);
    result[uid] = Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  }
  return result;
}

function mapConversationDoc(
  id: string,
  data: Record<string, unknown>
): ConversationItem {
  const participants = Array.isArray(data.participants)
    ? data.participants.filter((p): p is string => typeof p === 'string')
    : [];
  return {
    id,
    participants,
    participantInfo: normalizeParticipantInfo(data.participantInfo),
    lastMessage: String(data.lastMessage ?? ''),
    lastSenderId: String(data.lastSenderId ?? ''),
    lastMessageAt: toDate(data.lastMessageAt),
    unreadCountByUser: normalizeUnreadMap(data.unreadCountByUser),
    createdAt: toDate(data.createdAt),
  };
}

function mapMessageDoc(
  id: string,
  data: Record<string, unknown>
): DirectMessageItem {
  return {
    id,
    conversationId: String(data.conversationId ?? ''),
    senderId: String(data.senderId ?? ''),
    recipientId: String(data.recipientId ?? ''),
    text: String(data.text ?? ''),
    createdAt: toDate(data.createdAt),
  };
}

export function subscribeConversations(
  uid: string,
  onChange: (list: ConversationItem[]) => void
): Unsubscribe {
  const q = query(
    collection(db, CONVERSATIONS_COL),
    where('participants', 'array-contains', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapConversationDoc(d.id, d.data() as Record<string, unknown>))
        .sort(
          (a, b) =>
            (b.lastMessageAt?.getTime() ?? 0) -
            (a.lastMessageAt?.getTime() ?? 0)
        );
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, CONVERSATIONS_COL);
    }
  );
}

export function subscribeMessages(
  conversationId: string,
  onChange: (list: DirectMessageItem[]) => void
): Unsubscribe {
  const path = `${CONVERSATIONS_COL}/${conversationId}/messages`;
  const q = query(
    collection(db, CONVERSATIONS_COL, conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) =>
          mapMessageDoc(d.id, d.data() as Record<string, unknown>)
        )
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function markConversationRead(
  conversationId: string,
  uid: string,
  currentUnreadMap: Record<string, number>
): Promise<void> {
  if ((currentUnreadMap[uid] ?? 0) <= 0) return;
  const nextUnread = { ...currentUnreadMap, [uid]: 0 };
  try {
    await updateDoc(doc(db, CONVERSATIONS_COL, conversationId), {
      unreadCountByUser: nextUnread,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${CONVERSATIONS_COL}/${conversationId}`
    );
  }
}

export interface MessageRecipientInput {
  userId: string;
  username: string;
  displayName: string;
  photoURL?: string;
}

export async function sendDirectMessage(params: {
  sender: UserProfile;
  recipient: MessageRecipientInput;
  text: string;
}): Promise<{ conversationId: string }> {
  const { sender, recipient } = params;
  const cleaned = params.text.trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!cleaned) {
    throw new Error('MESSAGE_EMPTY');
  }
  if (!sender.uid || !recipient.userId || sender.uid === recipient.userId) {
    throw new Error('INVALID_RECIPIENT');
  }

  // Enforce bidirectional blocking before attempting write
  const [blockedByRecipient, blockedBySender] = await Promise.all([
    isUserBlockedByAuthor(recipient.userId, sender.uid),
    isUserBlockedByAuthor(sender.uid, recipient.userId),
  ]);
  if (blockedByRecipient) {
    throw new Error('BLOCKED_BY_RECIPIENT');
  }
  if (blockedBySender) {
    throw new Error('BLOCKED_BY_SENDER');
  }

  const conversationId = getConversationId(sender.uid, recipient.userId);
  const participants = [sender.uid, recipient.userId].sort();
  const convRef = doc(db, CONVERSATIONS_COL, conversationId);
  const msgRef = doc(collection(db, CONVERSATIONS_COL, conversationId, 'messages'));

  const safePhoto = (url?: string) =>
    url && url.startsWith('https://') ? url.slice(0, 500) : '';

  const senderInfo: ConversationParticipantInfo = {
    username: sender.username.replace(/^@+/, '').slice(0, 60),
    displayName: (sender.displayName || sender.username).slice(0, 60),
    photoURL: safePhoto(sender.photoURL),
  };
  const recipientInfo: ConversationParticipantInfo = {
    username: recipient.username.replace(/^@+/, '').slice(0, 60),
    displayName: (recipient.displayName || recipient.username).slice(0, 60),
    photoURL: safePhoto(recipient.photoURL),
  };

  const convSnap = await getDoc(convRef);
  const batch = writeBatch(db);

  if (!convSnap.exists()) {
    batch.set(convRef, {
      id: conversationId,
      participants,
      participantInfo: {
        [sender.uid]: senderInfo,
        [recipient.userId]: recipientInfo,
      },
      lastMessage: cleaned,
      lastSenderId: sender.uid,
      lastMessageAt: serverTimestamp(),
      unreadCountByUser: {
        [sender.uid]: 0,
        [recipient.userId]: 1,
      },
      createdAt: serverTimestamp(),
    });
  } else {
    const existingData = convSnap.data() as Record<string, unknown>;
    const existingUnread = normalizeUnreadMap(existingData.unreadCountByUser);
    batch.update(convRef, {
      participantInfo: {
        [sender.uid]: senderInfo,
        [recipient.userId]: recipientInfo,
      },
      lastMessage: cleaned,
      lastSenderId: sender.uid,
      lastMessageAt: serverTimestamp(),
      unreadCountByUser: {
        [sender.uid]: 0,
        [recipient.userId]: (existingUnread[recipient.userId] ?? 0) + 1,
      },
    });
  }

  batch.set(msgRef, {
    conversationId,
    senderId: sender.uid,
    recipientId: recipient.userId,
    text: cleaned,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${CONVERSATIONS_COL}/${conversationId}/messages/${msgRef.id}`
    );
  }

  return { conversationId };
}
