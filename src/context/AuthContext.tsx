import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { collection, doc, onSnapshot, query, limit } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { leaveMatchQueue } from '../services/strngrService';
import type { BlockedUser, UserProfile } from '../types/strngr';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  blockedUsers: BlockedUser[];
  blockedUidSet: Set<string>;
  authReady: boolean;
  profileLoaded: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileTick, setProfileTick] = useState(0);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setProfile(null);
        setBlockedUsers([]);
        setProfileLoaded(true);
      } else {
        setProfileLoaded(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    const profilePath = `users/${uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'users', uid),
      (snapshot) => {
        if (snapshot.exists()) {
          setProfile(snapshot.data() as UserProfile);
        } else {
          setProfile(null);
        }
        setProfileLoaded(true);
      },
      (error) => {
        setProfileLoaded(true);
        handleFirestoreError(error, OperationType.GET, profilePath);
      }
    );
    return unsubscribe;
  }, [authReady, uid, profileTick]);

  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    const blocksPath = `users/${uid}/blocks`;
    const q = query(collection(db, 'users', uid, 'blocks'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setBlockedUsers(snapshot.docs.map((d) => d.data() as BlockedUser));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, blocksPath);
      }
    );
    return unsubscribe;
  }, [authReady, uid, profile?.uid]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 32) });
    }
  }, []);

  const logout = useCallback(async () => {
    if (auth.currentUser?.uid) {
      await leaveMatchQueue(auth.currentUser.uid);
    }
    await signOut(auth);
  }, []);

  const refreshProfile = useCallback(() => {
    setProfileTick((t) => t + 1);
  }, []);

  const blockedUidSet = useMemo(() => new Set(blockedUsers.map((b) => b.blockedUid)), [blockedUsers]);
  const isAdmin = useMemo(
    () =>
      Boolean(
        profile?.role === 'admin' ||
          (user?.email === 'apexsyndicategr@gmail.com' && user?.emailVerified)
      ),
    [profile?.role, user?.email, user?.emailVerified]
  );

  const value = useMemo(
    () => ({
      user,
      profile,
      blockedUsers,
      blockedUidSet,
      authReady,
      profileLoaded,
      isAdmin,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      logout,
      refreshProfile,
    }),
    [
      user,
      profile,
      blockedUsers,
      blockedUidSet,
      authReady,
      profileLoaded,
      isAdmin,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      logout,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider.');
  return ctx;
}
