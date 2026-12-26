import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  createUserProfileAtomic,
  ensureGoogleUserProfile,
  fetchUserProfile,
  updateUserProfileFields,
} from '../services/userService';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  profileLoading: boolean;
  signInWithGoogle: () => Promise<UserProfile>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (params: {
    username: string;
    displayName?: string;
    email: string;
    password: string;
  }) => Promise<UserProfile>;
  signOutUser: () => Promise<void>;
  saveProfileEdits: (patch: {
    displayName: string;
    bio: string;
    photoURL: string;
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadProfileForUser = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }
    setProfileLoading(true);
    try {
      const existing = await fetchUserProfile(firebaseUser.uid);
      if (existing) {
        setProfile(existing);
      } else {
        // Only auto-create if Google provider (email signup creates atomically in signUpWithEmail)
        const isGoogle = firebaseUser.providerData.some(
          (p) => p.providerId === 'google.com'
        );
        if (isGoogle) {
          const created = await ensureGoogleUserProfile(firebaseUser);
          setProfile(created);
        } else {
          setProfile(null);
        }
      }
    } catch (err) {
      console.error('Failed to load user profile:', err);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void loadProfileForUser(firebaseUser);
    });
    return unsubscribe;
  }, [loadProfileForUser]);

  // Live sync of profile metrics (Points Fils, Abonnés, Abonnements, J'aime reçus)
  const currentUid = user?.uid;
  useEffect(() => {
    if (!authReady || !currentUid) return;
    const path = `users/${currentUid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'users', currentUid),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const toDate = (v: unknown): Date | null => {
          if (v instanceof Timestamp) return v.toDate();
          if (v instanceof Date) return v;
          return null;
        };
        setProfile({
          uid: String(data.uid ?? currentUid),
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
            typeof data.pendingWithdrawalId === 'string' &&
            data.pendingWithdrawalId
              ? data.pendingWithdrawalId
              : null,
          allowDownloads:
            data.allowDownloads === undefined
              ? true
              : Boolean(data.allowDownloads),
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
    return unsubscribe;
  }, [authReady, currentUid]);

  const signInWithGoogle = useCallback(async (): Promise<UserProfile> => {
    const cred = await signInWithPopup(auth, googleProvider);
    setProfileLoading(true);
    try {
      const userProfile = await ensureGoogleUserProfile(cred.user);
      setUser(cred.user);
      setProfile(userProfile);
      return userProfile;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<void> => {
      const cred = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      setUser(cred.user);
      const existing = await fetchUserProfile(cred.user.uid);
      setProfile(existing);
    },
    []
  );

  const signUpWithEmail = useCallback(
    async ({
      username,
      displayName,
      email,
      password,
    }: {
      username: string;
      displayName?: string;
      email: string;
      password: string;
    }): Promise<UserProfile> => {
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      const cleanDisplay = (displayName?.trim() || username.trim()).slice(0, 60);
      try {
        await updateProfile(cred.user, { displayName: cleanDisplay });
      } catch {
        // Non-fatal; Firestore profile holds canonical displayName
      }
      try {
        const created = await createUserProfileAtomic(
          cred.user,
          username,
          cleanDisplay
        );
        setUser(cred.user);
        setProfile(created);
        return created;
      } catch (err) {
        // If username claim failed right after auth creation, clean up the orphan auth user
        try {
          await cred.user.delete();
        } catch {
          await signOut(auth).catch(() => {});
        }
        throw err;
      }
    },
    []
  );

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setUser(null);
    setProfile(null);
  }, []);

  const saveProfileEdits = useCallback(
    async (patch: { displayName: string; bio: string; photoURL: string }) => {
      if (!user) throw new Error('NOT_AUTHENTICATED');
      const updated = await updateUserProfileFields(user.uid, patch);
      if (updated) {
        setProfile(updated);
      }
    },
    [user]
  );

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const fresh = await fetchUserProfile(user.uid);
    if (fresh) setProfile(fresh);
  }, [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      profileLoading,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signOutUser,
      saveProfileEdits,
      refreshProfile,
    }),
    [
      user,
      profile,
      authReady,
      profileLoading,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signOutUser,
      saveProfileEdits,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
