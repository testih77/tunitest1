import { createContext, PropsWithChildren, useContext, useMemo, useState } from "react";
import { apiFetch } from "./api";

type User = {
  id: string;
  role: "DONOR" | "ASSOCIATION" | "ADMIN" | "COMPANY";
  fullName: string;
  email: string;
};

type AuthState = {
  token: string | null;
  refreshToken: string | null;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { email: string; fullName: string; password: string; role: User["role"] }) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

const storageKey = "tunidons_auth";

export function AuthProvider({ children }: PropsWithChildren) {
  const [token, setToken] = useState<string | null>(() => {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw).token : null;
  });
  const [refreshToken, setRefreshToken] = useState<string | null>(() => {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw).refreshToken : null;
  });
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw).user : null;
  });

  const persist = (next: { token: string | null; refreshToken: string | null; user: User | null }) => {
    if (!next.token || !next.user) {
      localStorage.removeItem(storageKey);
      return;
    }
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  const value = useMemo<AuthState>(
    () => ({
      token,
      refreshToken,
      user,
      async login(email, password) {
        const response = await apiFetch<{ accessToken: string; refreshToken: string; user: User }>("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        setToken(response.accessToken);
        setRefreshToken(response.refreshToken);
        setUser(response.user);
        persist({ token: response.accessToken, refreshToken: response.refreshToken, user: response.user });
      },
      async register(input) {
        await apiFetch("/auth/register", {
          method: "POST",
          body: JSON.stringify(input)
        });
      },
      logout() {
        setToken(null);
        setRefreshToken(null);
        setUser(null);
        persist({ token: null, refreshToken: null, user: null });
      }
    }),
    [token, refreshToken, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
