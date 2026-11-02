import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import * as SecureStore from 'expo-secure-store';
import { useAuth } from '@/context/AuthContext';
import { useQueryClient } from '@tanstack/react-query';
import { isDirectorBrowserMode } from '@/lib/directorBrowserMode';
import {
  assertBrowserBoundary, captureBrowserBoundary, lockBrowserVault,
  registerBrowserVaultToken,
} from '@/lib/browserRequestBoundary';

const INACTIVITY_TIMEOUT_MS = 2 * 60 * 1000;
const VAULT_PIN_KEY = 'vault_biometric_pin';

interface VaultContextValue {
  isUnlocked: boolean;
  vaultToken: string | null;
  unlock: (token: string, pin?: string) => Promise<void>;
  lock: () => void;
  resetInactivityTimer: () => void;
  getBiometricPin: () => Promise<string | null>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [vaultToken, setVaultToken] = useState<string | null>(null);
  const [, refreshLockBoundary] = useState(0);
  const boundary = captureBrowserBoundary();
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const latestUserId = useRef(user?.id);
  latestUserId.current = user?.id;
  const prevUserId = useRef<string | null | undefined>(undefined);

  const lock = useCallback(() => {
    if (isDirectorBrowserMode()) {
      lockBrowserVault();
      // Refresh the unlock closure even when a PIN request is pending and the
      // screen was already locked before the tab became hidden.
      refreshLockBoundary(value => value + 1);
    }
    setIsUnlocked(false);
    setVaultToken(null);
    if (Platform.OS === 'web') {
      void queryClient.cancelQueries({ predicate: q => String(q.queryKey[0]).startsWith('vault-') });
      queryClient.removeQueries({ predicate: q => String(q.queryKey[0]).startsWith('vault-') });
    }
    if (inactivityTimer.current) {
      clearTimeout(inactivityTimer.current);
      inactivityTimer.current = null;
    }
  }, [queryClient]);

  // Lock vault whenever the authenticated user changes (logout / account switch)
  useEffect(() => {
    if (prevUserId.current === undefined) {
      // First render — just record the current user id
      prevUserId.current = user?.id ?? null;
      return;
    }
    const currentId = user?.id ?? null;
    if (currentId !== prevUserId.current ||
      (isDirectorBrowserMode() && !['director', 'master'].includes(user?.role ?? ''))) {
      lock();
    }
    prevUserId.current = currentId;
  }, [user?.id, user?.role, lock]);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    inactivityTimer.current = setTimeout(() => {
      lock();
    }, INACTIVITY_TIMEOUT_MS);
  }, [lock]);

  const unlock = useCallback(async (token: string, pin?: string) => {
    if (isDirectorBrowserMode()) {
      try { assertBrowserBoundary(boundary, true); } catch { lock(); return; }
      if (!user?.id || !['director', 'master'].includes(user.role)) { lock(); return; }
    }
    if (latestUserId.current !== user?.id || (Platform.OS === 'web' && typeof document !== 'undefined' && document.hidden)) {
      lock();
      return;
    }
    registerBrowserVaultToken(token);
    setVaultToken(token);
    setIsUnlocked(true);
    if (pin && Platform.OS !== 'web') {
      try {
        // Store PIN plainly — LocalAuthentication.authenticateAsync in the UI
        // is the biometric gate before this value is ever read back.
        await SecureStore.setItemAsync(VAULT_PIN_KEY, pin);
      } catch {
        // SecureStore unavailable — biometric convenience won't work but PIN unlock still succeeds
      }
    }
    resetInactivityTimer();
  }, [resetInactivityTimer, lock, user?.id, user?.role, boundary?.session, boundary?.vault]);

  const getBiometricPin = useCallback(async (): Promise<string | null> => {
    if (Platform.OS === 'web') return null;
    try {
      return await SecureStore.getItemAsync(VAULT_PIN_KEY);
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const hidden = () => { if (document.hidden) lock(); };
    const activity = () => { if (isUnlocked) resetInactivityTimer(); };
    document.addEventListener('visibilitychange', hidden);
    document.addEventListener('pointerdown', activity);
    document.addEventListener('keydown', activity);
    window.addEventListener('pagehide', lock);
    window.addEventListener('butterfield-session-cleared', lock);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      document.removeEventListener('pointerdown', activity);
      document.removeEventListener('keydown', activity);
      window.removeEventListener('pagehide', lock);
      window.removeEventListener('butterfield-session-cleared', lock);
    };
  }, [isUnlocked, lock, resetInactivityTimer]);

  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'background' || nextState === 'inactive') {
        if (isUnlocked) lock();
      }
    };
    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
  }, [isUnlocked, lock]);

  useEffect(() => {
    return () => {
      if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    };
  }, []);

  return (
    <VaultContext.Provider value={{ isUnlocked, vaultToken, unlock, lock, resetInactivityTimer, getBiometricPin }}>
      {children}
    </VaultContext.Provider>
  );
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
