import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import {
  type CsmProfile,
  type CsmProfileFormInput,
  type CsmProfilePrivate,
} from '../lib/csmProfileSchema';
import {
  createCsmProfile,
  deleteCsmProfile,
  fetchCsmAccount,
  setCsmGateStatus,
  updateCsmProfile,
} from '../lib/csmProfileService';

interface CsmAuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: CsmProfile | null;
  privateInfo: CsmProfilePrivate | null;
  loadingAccount: boolean;
  busy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithCsmId: () => Promise<boolean>;
  signOutCsmId: () => Promise<void>;
  createProfile: (input: CsmProfileFormInput) => Promise<void>;
  saveProfile: (input: CsmProfileFormInput) => Promise<void>;
  toggleGateCheckIn: () => Promise<boolean>;
  removeProfile: () => Promise<void>;
}

const CsmAuthContext = createContext<CsmAuthContextValue | null>(null);

function formatAuthError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? '';
  if (code === 'auth/popup-closed-by-user') {
    return 'ログイン画面が閉じられました。もう一度お試しください。';
  }
  if (code === 'auth/popup-blocked') {
    return 'ポップアップがブロックされました。ブラウザ設定でポップアップを許可してください。';
  }
  if (code === 'auth/network-request-failed') {
    return 'ネットワーク接続エラーが発生しました。接続状態をご確認ください。';
  }
  if (error instanceof Error && error.message) {
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        if (parsed.error.includes('Quota exceeded')) {
          return '本日のデータベース利用上限に達しました。翌日のリセット後に再度お試しください。';
        }
        return `処理に失敗しました: ${parsed.error}`;
      }
    } catch {
      return error.message;
    }
  }
  return 'CSM-IDの認証・保存処理中にエラーが発生しました。';
}

export function CsmAuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CsmProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<CsmProfilePrivate | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);

      if (!nextUser) {
        setProfile(null);
        setPrivateInfo(null);
        setLoadingAccount(false);
        return;
      }

      setLoadingAccount(true);
      try {
        const loaded = await fetchCsmAccount(nextUser.uid);
        if (!active) return;
        setProfile(loaded.profile);
        setPrivateInfo(loaded.privateInfo);
      } catch (error) {
        if (!active) return;
        setAuthError(formatAuthError(error));
      } finally {
        if (active) setLoadingAccount(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithCsmId = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (error) {
      setAuthError(formatAuthError(error));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const signOutCsmId = useCallback(async (): Promise<void> => {
    setAuthError(null);
    setBusy(true);
    try {
      await signOut(auth);
      setProfile(null);
      setPrivateInfo(null);
    } catch (error) {
      setAuthError(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  }, []);

  const createProfile = useCallback(
    async (input: CsmProfileFormInput): Promise<void> => {
      if (!user) throw new Error('Googleアカウント（CSM-ID）でログインしてください。');
      setAuthError(null);
      setBusy(true);
      try {
        const loaded = await createCsmProfile(user, input);
        setProfile(loaded.profile);
        setPrivateInfo(loaded.privateInfo);
      } catch (error) {
        const msg = formatAuthError(error);
        setAuthError(msg);
        throw error;
      } finally {
        setBusy(false);
      }
    },
    [user]
  );

  const saveProfile = useCallback(
    async (input: CsmProfileFormInput): Promise<void> => {
      if (!user) throw new Error('Googleアカウント（CSM-ID）でログインしてください。');
      setAuthError(null);
      setBusy(true);
      try {
        const updated = await updateCsmProfile(user.uid, input);
        if (updated) setProfile(updated);
      } catch (error) {
        const msg = formatAuthError(error);
        setAuthError(msg);
        throw error;
      } finally {
        setBusy(false);
      }
    },
    [user]
  );

  const toggleGateCheckIn = useCallback(async (): Promise<boolean> => {
    if (!user || !profile) return false;
    const nextState = !profile.isGateCheckedIn;
    setAuthError(null);
    setBusy(true);
    try {
      await setCsmGateStatus(user.uid, nextState);
      setProfile((prev) => (prev ? { ...prev, isGateCheckedIn: nextState } : prev));
      return nextState;
    } catch (error) {
      setAuthError(formatAuthError(error));
      throw error;
    } finally {
      setBusy(false);
    }
  }, [user, profile]);

  const removeProfile = useCallback(async (): Promise<void> => {
    if (!user) return;
    setAuthError(null);
    setBusy(true);
    try {
      await deleteCsmProfile(user.uid);
      setProfile(null);
      setPrivateInfo(null);
    } catch (error) {
      const msg = formatAuthError(error);
      setAuthError(msg);
      throw error;
    } finally {
      setBusy(false);
    }
  }, [user]);

  const value = useMemo<CsmAuthContextValue>(
    () => ({
      authReady,
      user,
      profile,
      privateInfo,
      loadingAccount,
      busy,
      authError,
      clearAuthError,
      signInWithCsmId,
      signOutCsmId,
      createProfile,
      saveProfile,
      toggleGateCheckIn,
      removeProfile,
    }),
    [
      authReady,
      user,
      profile,
      privateInfo,
      loadingAccount,
      busy,
      authError,
      clearAuthError,
      signInWithCsmId,
      signOutCsmId,
      createProfile,
      saveProfile,
      toggleGateCheckIn,
      removeProfile,
    ]
  );

  return <CsmAuthContext.Provider value={value}>{children}</CsmAuthContext.Provider>;
}

export function useCsmAuth(): CsmAuthContextValue {
  const ctx = useContext(CsmAuthContext);
  if (!ctx) {
    throw new Error('useCsmAuth must be used within CsmAuthProvider');
  }
  return ctx;
}
