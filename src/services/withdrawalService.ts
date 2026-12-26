import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  UserProfile,
  WithdrawalOperator,
  WithdrawalRequest,
  WithdrawalStatus,
} from '../types';
import {
  roundTo,
  WITHDRAWAL_MAX_CFA,
  WITHDRAWAL_MIN_CFA,
} from '../utils/monetization';

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function mapWithdrawalDoc(
  id: string,
  data: Record<string, unknown>
): WithdrawalRequest {
  const statusRaw = String(data.status ?? 'pending');
  const status: WithdrawalStatus =
    statusRaw === 'paid' || statusRaw === 'rejected' ? statusRaw : 'pending';
  const operatorRaw = String(data.operator ?? 'MTN');
  const operator: WithdrawalOperator =
    operatorRaw === 'Airtel' ? 'Airtel' : 'MTN';

  return {
    id,
    userId: String(data.userId ?? ''),
    username: String(data.username ?? ''),
    amountCfa: Number(data.amountCfa ?? 0),
    operator,
    phoneNumber: String(data.phoneNumber ?? ''),
    accountHolderName: String(data.accountHolderName ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    status,
    transferReference: String(data.transferReference ?? ''),
    rejectionReason: String(data.rejectionReason ?? ''),
    processedAt: toDate(data.processedAt),
    processedBy: String(data.processedBy ?? ''),
  };
}

export function sanitizePhoneNumber(raw: string): string {
  return raw.replace(/[^+0-9\s-]/g, '').trim().slice(0, 24);
}

/**
 * Live listener for the signed-in creator's withdrawal history (sorted newest first client-side
 * to avoid requiring a composite Firestore index).
 */
export function subscribeUserWithdrawals(
  userId: string,
  onChange: (items: WithdrawalRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'retraits'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) =>
          mapWithdrawalDoc(d.id, d.data() as Record<string, unknown>)
        )
        .sort(
          (a, b) =>
            (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
        );
      onChange(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'retraits');
    }
  );
}

/**
 * Live listener for all withdrawal requests (admin panel only).
 * Sorted with pending requests first, then newest first inside each group.
 */
export function subscribeAllWithdrawalsForAdmin(
  onChange: (items: WithdrawalRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'retraits'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) =>
          mapWithdrawalDoc(d.id, d.data() as Record<string, unknown>)
        )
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
      handleFirestoreError(error, OperationType.LIST, 'retraits');
    }
  );
}

/**
 * Atomically creates a pending withdrawal request in `/retraits/{id}`,
 * immediately reserves (subtracts) the amount from `/users/{uid}.balanceCfa`,
 * and sets `pendingWithdrawalId` to prevent a second concurrent request.
 */
export async function createWithdrawalRequestAtomic(params: {
  profile: UserProfile;
  amountCfa: number;
  operator: WithdrawalOperator;
  phoneNumber: string;
  accountHolderName: string;
}): Promise<WithdrawalRequest> {
  const { profile, operator } = params;
  const amount = Math.floor(params.amountCfa);
  const phoneNumber = sanitizePhoneNumber(params.phoneNumber);
  const accountHolderName = params.accountHolderName.trim().slice(0, 80);

  if (
    !Number.isInteger(amount) ||
    amount < WITHDRAWAL_MIN_CFA ||
    amount > WITHDRAWAL_MAX_CFA
  ) {
    throw new Error('INVALID_AMOUNT');
  }
  if (phoneNumber.length < 6) {
    throw new Error('INVALID_PHONE');
  }
  if (accountHolderName.length < 2) {
    throw new Error('INVALID_HOLDER');
  }

  const userRef = doc(db, 'users', profile.uid);
  const withdrawalRef = doc(collection(db, 'retraits'));

  try {
    return await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('USER_NOT_FOUND');
      }
      const userData = userSnap.data();
      if (!userData.withdrawalsUnlocked) {
        throw new Error('WITHDRAWALS_LOCKED');
      }
      if (userData.pendingWithdrawalId) {
        throw new Error('ALREADY_PENDING');
      }
      const currentBalance = Number(userData.balanceCfa ?? 0);
      if (amount > currentBalance + 0.001) {
        throw new Error('INSUFFICIENT_BALANCE');
      }
      const nextBalance = Math.max(0, roundTo(currentBalance - amount, 2));

      const payload = {
        userId: profile.uid,
        username: String(userData.username ?? profile.username),
        amountCfa: amount,
        operator,
        phoneNumber,
        accountHolderName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        status: 'pending' as const,
        transferReference: '',
        rejectionReason: '',
        processedAt: null,
        processedBy: '',
      };

      tx.set(withdrawalRef, payload);
      tx.update(userRef, {
        balanceCfa: nextBalance,
        pendingWithdrawalId: withdrawalRef.id,
        updatedAt: serverTimestamp(),
      });

      return mapWithdrawalDoc(withdrawalRef.id, {
        ...payload,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `retraits/${withdrawalRef.id}`
    );
  }
}

/**
 * Admin action: marks a pending withdrawal as paid with the transfer reference
 * and clears `pendingWithdrawalId` on the creator's user doc (balance remains deducted).
 */
export async function markWithdrawalPaidAtomic(params: {
  withdrawalId: string;
  adminUid: string;
  transferReference: string;
}): Promise<void> {
  const { withdrawalId, adminUid } = params;
  const transferReference = params.transferReference.trim().slice(0, 100);
  if (!transferReference) {
    throw new Error('REFERENCE_REQUIRED');
  }

  const withdrawalRef = doc(db, 'retraits', withdrawalId);

  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(withdrawalRef);
      if (!wSnap.exists()) throw new Error('WITHDRAWAL_NOT_FOUND');
      const wData = wSnap.data();
      if (String(wData.status ?? '') !== 'pending') {
        throw new Error('ALREADY_PROCESSED');
      }
      const userRef = doc(db, 'users', String(wData.userId));
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('USER_NOT_FOUND');

      const currentBalance = Number(userSnap.data().balanceCfa ?? 0);

      tx.update(withdrawalRef, {
        status: 'paid',
        transferReference,
        rejectionReason: '',
        processedAt: serverTimestamp(),
        processedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      tx.update(userRef, {
        balanceCfa: currentBalance,
        pendingWithdrawalId: null,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `retraits/${withdrawalId}`
    );
  }
}

/**
 * Admin action: rejects a pending withdrawal with a mandatory reason,
 * automatically refunds the reserved amount back into the creator's balanceCfa,
 * and clears `pendingWithdrawalId`.
 */
export async function rejectWithdrawalAtomic(params: {
  withdrawalId: string;
  adminUid: string;
  rejectionReason: string;
}): Promise<{ userId: string; refundedAmount: number }> {
  const { withdrawalId, adminUid } = params;
  const rejectionReason = params.rejectionReason.trim().slice(0, 300);
  if (!rejectionReason) {
    throw new Error('REASON_REQUIRED');
  }

  const withdrawalRef = doc(db, 'retraits', withdrawalId);

  try {
    return await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(withdrawalRef);
      if (!wSnap.exists()) throw new Error('WITHDRAWAL_NOT_FOUND');
      const wData = wSnap.data();
      if (String(wData.status ?? '') !== 'pending') {
        throw new Error('ALREADY_PROCESSED');
      }
      const userId = String(wData.userId);
      const amount = Number(wData.amountCfa ?? 0);
      const userRef = doc(db, 'users', userId);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('USER_NOT_FOUND');

      const currentBalance = Number(userSnap.data().balanceCfa ?? 0);
      const refundedBalance = roundTo(currentBalance + amount, 2);

      tx.update(withdrawalRef, {
        status: 'rejected',
        rejectionReason,
        transferReference: '',
        processedAt: serverTimestamp(),
        processedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      tx.update(userRef, {
        balanceCfa: refundedBalance,
        pendingWithdrawalId: null,
        updatedAt: serverTimestamp(),
      });

      return { userId, refundedAmount: amount };
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `retraits/${withdrawalId}`
    );
  }
}
