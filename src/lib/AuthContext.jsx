import { createContext, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);

const AUTH_TAB_SESSION_KEY = "aasu_authenticated_tab";

const apiBase = () => {
  const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const protocol = typeof window !== "undefined" ? window.location.protocol : "http:";
  return import.meta.env.VITE_LOCAL_API_URL || `${protocol}//${host}:3001`;
};

async function loadCurrentUser() {
  const response = await fetch(`${apiBase()}/api/auth/me`, { credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Unable to validate your session.");
  const result = await response.json();
  return result.user || null;
}

export const authQuery = {
  queryKey: ["auth", "me"],
  queryFn: async () => ({ user: await loadCurrentUser(), error: null }),
  staleTime: 30000,
  retry: false
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoadingAuth, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    try {
      const current = await loadCurrentUser();
      setUser(current);
      return current;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const hasTabSession =
      typeof window !== "undefined" &&
      window.sessionStorage.getItem(AUTH_TAB_SESSION_KEY) === "active";

    if (!hasTabSession) {
      setUser(null);
      setLoading(false);
      return;
    }

    refresh().catch(() => {
      window.sessionStorage.removeItem(AUTH_TAB_SESSION_KEY);
      setUser(null);
      setLoading(false);
    });
  }, []);

  const logout = async () => {
    window.sessionStorage.removeItem(AUTH_TAB_SESSION_KEY);
    try {
      await fetch(`${apiBase()}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
    } finally {
      setUser(null);
      window.location.assign("/login");
    }
  };

  const navigateToLogin = () => window.location.assign("/login");

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: Boolean(user),
      isLoadingAuth,
      authError: null,
      refresh,
      logout,
      navigateToLogin
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext) ?? {
    user: null,
    isAuthenticated: false,
    isLoadingAuth: true,
    authError: null,
    refresh: async () => loadCurrentUser(),
    logout: async () => {},
    navigateToLogin: () => {
      if (typeof window !== "undefined") window.location.assign("/login");
    }
  };
}
