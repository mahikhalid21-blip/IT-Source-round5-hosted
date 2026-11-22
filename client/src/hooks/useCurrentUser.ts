import { useSyncExternalStore } from "react";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: string;
  tenantId: string | null;
  isSystemAdmin: boolean;
  isEngineer?: boolean;
}

function getUserFromStorage(): CurrentUser | null {
  try {
    const userStr = localStorage.getItem("currentUser");
    if (!userStr) return null;
    return JSON.parse(userStr) as CurrentUser;
  } catch {
    return null;
  }
}

let currentUserCache: CurrentUser | null = getUserFromStorage();
let sessionFetchAttempted = false;
const listeners = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  if (!currentUserCache && !sessionFetchAttempted) {
    sessionFetchAttempted = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then(res => {
        if (res.ok) return res.json();
        return null;
      })
      .then(data => {
        if (data?.user) {
          localStorage.setItem("currentUser", JSON.stringify(data.user));
          currentUserCache = data.user as CurrentUser;
          listeners.forEach(l => l());
        }
      })
      .catch(() => {});
  }
  return () => listeners.delete(callback);
}

function getSnapshot(): CurrentUser | null {
  return currentUserCache;
}

export function refreshCurrentUser(): void {
  currentUserCache = getUserFromStorage();
  sessionFetchAttempted = false;
  listeners.forEach(listener => listener());
}

export function useCurrentUser(): CurrentUser | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getCurrentUser(): CurrentUser | null {
  return getUserFromStorage();
}
