"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { apiFetch } from "./api";
import { IS_DEMO, TOKEN_KEY, USER_KEY, leaveDemo, restartDemo } from "./demo";

interface UserData {
  id: number;
  username: string;
  email: string;
  bio: string | null;
  avatar_url: string | null;
  community_status: string;
  kudos_points: number;
  follower_count: number;
  following_count: number;
  review_count: number;
  is_verified: boolean;
  is_admin?: boolean;
  created_at: string;
}

interface AuthContextType {
  user: UserData | null;
  token: string | null;
  loading: boolean;
  /**
   * Whether this account is switched on for early access (see
   * /admin/early-access). null while unknown: signed out, or still checking.
   */
  hasAccess: boolean | null;
  /** Ask again whether the account is switched on; also renews the gate cookie. */
  checkAccess: () => Promise<boolean | null>;
  /** Resolves to whether the account has early access. */
  login: (email: string, password: string) => Promise<boolean | null>;
  register: (
    username: string,
    email: string,
    password: string,
    isVerified: boolean,
    invite?: string | null
  ) => Promise<boolean | null>;
  /** Signs out and removes the gate cookie; resolves once both are done. */
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  loading: false,
  hasAccess: null,
  checkAccess: async () => null,
  login: async () => null,
  register: async () => null,
  logout: async () => {},
  refreshUser: async () => {},
});

function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

function getStoredUser(): UserData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Pages that work signed out, so an expired login can stay on them. */
const SIGNED_OUT_PAGES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/welcome",
  "/preview-login",
];

/** Logins last a day; true once the stored one has run out. */
function isExpired(token: string): boolean {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(part));
    return typeof exp === "number" && exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

/**
 * Asks the app's /api/preview-login route whether this account is switched on
 * for early access. That route sets the cookie that gets past the site's gate
 * when it is, and clears it when it isn't. null if it couldn't be checked.
 */
async function syncAccess(token: string): Promise<boolean | null> {
  if (IS_DEMO) return true; // the demo cookie is the way in, and this login isn't a real one
  try {
    const res = await fetch("/api/preview-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (res.status === 401) return false;
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.access === true;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);

  // Hydrate from localStorage after mount to avoid SSR mismatch. Then
  // re-check early access, which renews the gate cookie or, if the account
  // has been switched off, removes it.
  useEffect(() => {
    let stored = getStoredToken();
    if (IS_DEMO && (!stored || isExpired(stored))) {
      void restartDemo().then((ok) => {
        if (!ok) setLoading(false);
      });
      return;
    }
    if (stored && isExpired(stored)) {
      // Batch data needs a live login, so an expired one would show empty
      // pages. Ask them to sign in again and bring them back here.
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      stored = null;
      const { pathname, search } = window.location;
      if (!SIGNED_OUT_PAGES.includes(pathname)) {
        window.location.replace(`/login?redirect=${encodeURIComponent(pathname + search)}`);
        return;
      }
    }
    setToken(stored);
    setUser(getStoredUser());
    setLoading(false);
    if (stored) {
      void syncAccess(stored).then(setHasAccess);
    } else {
      // Signed out: make sure no gate cookie is left behind.
      void fetch("/api/preview-login", { method: "DELETE" }).catch(() => {});
    }
  }, []);

  const checkAccess = useCallback(async () => {
    const t = getStoredToken();
    if (!t) return null;
    const ok = await syncAccess(t);
    setHasAccess(ok);
    return ok;
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{
      access_token: string;
      user: UserData;
    }>("/users/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem(TOKEN_KEY, res.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setToken(res.access_token);
    setUser(res.user);
    const ok = await syncAccess(res.access_token);
    setHasAccess(ok);
    return ok;
  }, []);

  const register = useCallback(
    async (
      username: string,
      email: string,
      password: string,
      isVerified: boolean,
      invite?: string | null
    ) => {
      const res = await apiFetch<{
        access_token: string;
        user: UserData;
      }>("/users/register", {
        method: "POST",
        body: JSON.stringify({
          username,
          email,
          password,
          is_verified: isVerified,
          invite: invite || null,
        }),
      });
      localStorage.setItem(TOKEN_KEY, res.access_token);
      localStorage.setItem(USER_KEY, JSON.stringify(res.user));
      setToken(res.access_token);
      setUser(res.user);
      const ok = await syncAccess(res.access_token);
      setHasAccess(ok);
      return ok;
    },
    []
  );

  const refreshUser = useCallback(async () => {
    try {
      const fresh = await apiFetch<UserData>("/users/me");
      localStorage.setItem(USER_KEY, JSON.stringify(fresh));
      setUser(fresh);
    } catch {
      // silently fail — user will see stale data
    }
  }, []);

  const logout = useCallback(async () => {
    if (IS_DEMO) {
      // Signing out of the demo leaves it. The real login is untouched.
      await leaveDemo();
      return;
    }
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
    setHasAccess(null);
    // Signed out means the landing page: drop the gate cookie too.
    await fetch("/api/preview-login", { method: "DELETE" }).catch(() => {});
  }, []);

  return (
    <AuthContext.Provider value={{
        user,
        token,
        loading,
        hasAccess,
        checkAccess,
        login,
        register,
        logout,
        refreshUser,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
