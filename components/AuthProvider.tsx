"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { type Permission, type Role } from "@/lib/permissions";

export type AuthUser = {
  id: number;
  email: string;
  name: string;
  role: Role;
};

type AuthContextValue = {
  user: AuthUser | null;
  permissions: Permission[];
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

type AuthState = {
  user: AuthUser | null;
  permissions: Permission[];
  loading: boolean;
};

const initialState: AuthState = {
  user: null,
  permissions: [],
  loading: true,
};

// Auth lives in a small external store so async session reads never call a
// React state setter directly from an effect body. Every provider and hook
// subscribes to the same snapshot, which keeps the header, guards and pages
// in sync after login, logout and permission changes.
const AuthContext = createContext<AuthContextValue | null>(null);

let state: AuthState = initialState;
const listeners = new Set<() => void>();
let inFlightRefresh: Promise<void> | null = null;
let inFlightToken = 0;
let generation = 0;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AuthState {
  return state;
}

function getServerSnapshot(): AuthState {
  return initialState;
}

function publish(next: AuthState): void {
  state = next;
  for (const listener of listeners) listener();
}

function emptyState(): AuthState {
  return { user: null, permissions: [], loading: false };
}

function refreshAuth(force = false): Promise<void> {
  // Initial mounts share one request. Explicit refreshes (login, sign out)
  // must re-read the session because the cookie may have just changed.
  if (!force && inFlightRefresh) return inFlightRefresh;

  const requestId = ++generation;
  const token = ++inFlightToken;
  const pending = (async () => {
    let next: AuthState;

    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      if (!response.ok) {
        next = emptyState();
      } else {
        const data = (await response.json()) as {
          user: AuthUser | null;
          permissions: Permission[];
        };
        next = {
          user: data.user ?? null,
          permissions: Array.isArray(data.permissions) ? data.permissions : [],
          loading: false,
        };
      }
    } catch {
      next = emptyState();
    }

    if (requestId === generation) publish(next);
  })().finally(() => {
    if (inFlightToken === token) inFlightRefresh = null;
  });

  inFlightRefresh = pending;
  return pending;
}

async function logoutAuth(): Promise<void> {
  // Ignore any session read that was already in flight when sign out started.
  generation += 1;

  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {
    // Clear the local session even when the network request cannot complete.
  }

  publish(emptyState());
}

export function AuthProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    // Start the session read after the effect body so no state is set
    // synchronously during commit. refreshAuth deduplicates concurrent calls.
    queueMicrotask(() => {
      void refreshAuth();
    });
  }, []);

  const authState = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
  const { user, permissions, loading } = authState;

  const refresh = useCallback(() => refreshAuth(true), []);
  const logout = useCallback(() => logoutAuth(), []);

  const value = useMemo(
    () => ({ user, permissions, loading, refresh, logout }),
    [user, permissions, loading, refresh, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

export function useCan(): (permission: Permission) => boolean {
  const { permissions } = useAuth();
  return useCallback(
    (permission: Permission) => permissions.includes(permission),
    [permissions]
  );
}
