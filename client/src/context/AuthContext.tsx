import { Capacitor } from "@capacitor/core";
import { socket } from "../lib/socket";
import type { Acceptance } from "../components/privacy/Consent";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  loginAccount,
  logoutAccount,
  refreshAuthSession,
  setApiAccessToken,
  setApiUnauthorizedHandler,
  verifyRegistrationOtp,
} from "../lib/api";
import { initializeOrSyncKeys, rotateDeviceKeys } from "../lib/e2ee";
import type { AuthResponse, AuthUser } from "../types/auth";
import type { E2EEStatusState } from "../types/keys";

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  e2eeStatus: E2EEStatusState;
  login: (identifier: string, password: string, acceptance?: Acceptance) => Promise<void>;
  completeRegistration: (email: string, otp: string, acceptance: Acceptance) => Promise<void>;
  logout: () => Promise<void>;
  resetDeviceKeys: () => Promise<void>;
  updateUserState: (nextUser: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [e2eeStatus, setE2eeStatus] = useState<E2EEStatusState>({
    state: "idle",
  });

  const applyAuth = useCallback((auth: AuthResponse | null) => {
    if (auth) {
      setUser(auth.user);
      setAccessToken(auth.accessToken);
      setApiAccessToken(auth.accessToken);
    } else {
      socket.disconnect();
      setUser(null);
      setAccessToken(null);
      setApiAccessToken(null);
      setE2eeStatus({ state: "idle" });
    }
  }, []);

  useEffect(() => {
    setApiUnauthorizedHandler(() => {
      applyAuth(null);
    });
    return () => setApiUnauthorizedHandler(null);
  }, [applyAuth]);

  useEffect(() => {
    // A fresh install has no session. Show the tour even when offline.
    if (Capacitor.isNativePlatform() && !localStorage.getItem("breev.welcomed")) {
      setIsLoading(false);
      return;
    }
    let mounted = true;
    refreshAuthSession()
      .then((res) => {
        if (mounted) {
          applyAuth(res);
        }
      })
      .finally(() => {
        if (mounted) {
          setIsLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [applyAuth]);

  useEffect(() => {
    if (!user || !accessToken) {
      return;
    }

    let active = true;
    setE2eeStatus({ state: "syncing" });

    initializeOrSyncKeys(user.id)
      .then((status) => {
        if (active) setE2eeStatus(status);
      })
      .catch((err) => {
        if (active) {
          setE2eeStatus({
            state: "error",
            message:
              err instanceof Error ? err.message : "Unable to connect chat",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [user, accessToken]);

  const login = useCallback(
    async (identifier: string, password: string, acceptance?: Acceptance) => {
      const res = await loginAccount({ identifier, password, ...(acceptance ? { acceptance } : {}) });
      applyAuth(res);
    },
    [applyAuth]
  );

  const completeRegistration = useCallback(
    async (email: string, otp: string, acceptance: Acceptance) => {
      const res = await verifyRegistrationOtp({ email, otp, acceptance });
      applyAuth(res);
    },
    [applyAuth]
  );

  const logout = useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      applyAuth(null);
    }
  }, [applyAuth]);

  const resetDeviceKeys = useCallback(async () => {
    if (!user) return;
    setE2eeStatus({ state: "syncing" });
    try {
      const status = e2eeStatus.state === "missing_local_keys"
        ? await rotateDeviceKeys(user.id)
        : await initializeOrSyncKeys(user.id);
      setE2eeStatus(status);
    } catch (err) {
      setE2eeStatus({
        state: "error",
        message:
          err instanceof Error ? err.message : "Failed to reset device keys",
      });
    }
  }, [user, e2eeStatus.state]);

  const updateUserState = useCallback((nextUser: AuthUser) => {
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isLoading,
        e2eeStatus,
        login,
        completeRegistration,
        logout,
        resetDeviceKeys,
        updateUserState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
