import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { toast } from "sonner";
import {
  authAPI, api, clearAuthStorage, clearConfirmedLegacyAuth, getAuthToken, getLegacyTransitionCredentials,
  isAuthExemptPath, sanitizeCachedUser, setWebCsrfToken, WEB_COOKIE_AUTH_ENABLED,
} from "@/lib/api";
import { getCurrentPortal, isRoleAllowedOnCurrentPortal, PortalType } from "@/utils/portalConfig";

export type UserRole =
  | "admin"
  | "ops_team"
  | "operation_team"
  | "loan_operations"
  | "manager"
  | "sales_manager"
  | "dsa"
  | "team_leader"
  | "executive"
  | "accountant"
  | "branch_manager";

export interface AppUser {
  id: number;
  phone: string;
  name: string;
  role: UserRole;
  /** Dual role: the user's own role, and the roles this session may switch between. */
  primary_role?: string;
  active_role?: string;
  available_roles?: string[];
  status?: string;
  branch_id?: number;
  reporting_to?: number;
  dsa_id?: number;
  manager_name?: string;
  manager_role?: string;
  refer_code?: string;
  photo_path?: string | null;
  must_change_mpin?: boolean;
  kyc_completed?: boolean;
  pan_verified?: boolean;
  aadhaar_verified?: boolean;
  pan_number?: string | null;
  aadhaar_number?: string | null;
  /** Admin, or a user the server names as a DSA application reviewer. */
  can_review_dsa_applications?: boolean;
}

export interface ReactivationStatus {
  request_status: 'pending' | 'approved' | 'rejected' | 'cancelled' | null;
  request_token: string | null;
  rejoin_preference_required?: boolean;
}

interface AuthContextType {
  user: AppUser | null;
  permissions: Record<string, any> | null;
  session: any;
  isLoading: boolean;
  sessionRestoreError: string | null;
  currentPortal: PortalType | null;
  login: (phone: string, password: string) => Promise<{ error: string | null; reactivation?: ReactivationStatus }>;
  exchangeSso: (ticket: string) => Promise<void>;
  setPermanentMpin: (mpin: string) => Promise<void>;
  changeLoginPhone: (phone: string, proof: string, currentMpin: string) => Promise<void>;
  logout: () => Promise<boolean>;
  signUp: (userData: any) => Promise<{ success: boolean; error?: string; code?: string }>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_TIMEOUT_MS = 12_000;

async function withAuthTimeout<T>(
  request: (signal: AbortSignal) => Promise<T>,
  controller = new AbortController(),
): Promise<T> {
  const timeout = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
  try {
    return await request(controller.signal);
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

async function readCookieSession(signal: AbortSignal) {
  const [profile, permissionData, csrf] = await authAPI.getCookieSession(signal);
  if (!profile?.id || !isRoleAllowedOnCurrentPortal(profile.role)) {
    throw new Error("This account cannot access this portal.");
  }
  if (permissionData?.userId !== profile.id || permissionData?.role !== profile.role ||
    !permissionData.permissions || typeof permissionData.permissions !== "object" ||
    typeof csrf?.csrfToken !== "string" || !csrf.csrfToken) {
    throw new Error("Invalid session response.");
  }
  return { user: profile as AppUser, permissions: permissionData.permissions, csrfToken: csrf.csrfToken as string };
}

async function restoreCookieSession(portal: PortalType, legacyToken: string | null, signal: AbortSignal) {
  try {
    return await readCookieSession(signal);
  } catch (error: any) {
    if (error?.status !== 401 || error?.code !== "NO_TOKEN" || !legacyToken ||
        isAuthExemptPath(window.location.pathname)) throw error;
  }

  signal.throwIfAborted();
  let issued: { userId?: number; token?: string };
  try {
    issued = await authAPI.transitionWebSession(legacyToken, portal, signal);
  } catch (error: any) {
    if (error?.status === 409 && error?.code === "WEB_SESSION_ALREADY_PRESENT") {
      return readCookieSession(signal);
    }
    throw new Error("Could not migrate your session. Please sign in again.");
  }
  if (!issued?.userId || issued.token) throw new Error("Invalid web session transition response.");

  const confirmed = await readCookieSession(signal);
  if (confirmed.user.id !== issued.userId) throw new Error("Could not confirm the migrated session.");
  return confirmed;
}

async function confirmNewCookieSession(data: { token?: string; user?: AppUser }, signal: AbortSignal) {
  if (!data?.user?.id || data.token || !isRoleAllowedOnCurrentPortal(data.user.role)) {
    throw new Error("Invalid cookie login response.");
  }
  const confirmed = await readCookieSession(signal);
  if (confirmed.user.id !== data.user.id) {
    throw new Error("Could not confirm the new session. Please sign in again.");
  }
  return confirmed;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [session, setSession] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionRestoreError, setSessionRestoreError] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<Record<string, any> | null>(null);

  function applyCookieSession({ user, permissions, csrfToken }: Awaited<ReturnType<typeof readCookieSession>>) {
    setWebCsrfToken(csrfToken, user?.id);
    setUser(user);
    setPermissions(permissions);
    setSession({ user, permissions });
  }

  useEffect(() => {
    if (WEB_COOKIE_AUTH_ENABLED) {
      const portal = getCurrentPortal();
      if (!portal) {
        setIsLoading(false);
        return;
      }
      const controller = new AbortController();
      const legacyCredentials = getLegacyTransitionCredentials();
      let mounted = true;
      void withAuthTimeout((signal) => restoreCookieSession(portal, legacyCredentials.token, signal), controller)
        .then((restored) => {
          if (mounted) {
            clearConfirmedLegacyAuth(legacyCredentials);
            applyCookieSession(restored);
          }
        })
        .catch((error) => {
          if (!mounted) return;
          setWebCsrfToken(null);
          if (error?.status !== 401) {
            setSessionRestoreError("Could not restore your session. Refresh the page or sign in again.");
          }
        })
        .finally(() => {
          if (mounted) setIsLoading(false);
        });
      return () => {
        mounted = false;
        controller.abort();
      };
    }

    const initializeAuth = async () => {
      try {
        const token = getAuthToken();
        if (token) {
          api.setToken(token);
          
          // OPTIMISTIC LOADING: Check cache and dismiss loading screen instantly
          const cachedUser = localStorage.getItem("cached_user");
          const cachedPermissions = localStorage.getItem("cached_permissions");
          if (cachedUser) {
            const parsedUser = JSON.parse(cachedUser);
            if (!isRoleAllowedOnCurrentPortal(parsedUser.role)) {
              clearAuthStorage();
              setUser(null);
              setPermissions(null);
              setIsLoading(false);
              return;
            }
            setUser(parsedUser);
            if (cachedPermissions) {
              const parsedPerms = JSON.parse(cachedPermissions);
              setPermissions(parsedPerms);
              setSession({ user: parsedUser, permissions: parsedPerms });
            }
            setIsLoading(false); // Hide loading screen instantly!
          }

          // Fetch fresh data in the background
          const [userData, permissionData] = await Promise.all([
            authAPI.getProfile(),
            api.get("/permissions")
          ]);

          if (!isRoleAllowedOnCurrentPortal(userData.role)) {
            clearAuthStorage();
            setUser(null);
            setPermissions(null);
            setIsLoading(false);
            return;
          }
          
          setUser(userData);
          setPermissions(permissionData.permissions);
          
          setSession({ 
            user: userData,
            permissions: permissionData.permissions
          });
          
          // Store minimal non-PII profile fields for optimistic loading
          localStorage.setItem("cached_user", JSON.stringify(sanitizeCachedUser(userData)));
          localStorage.setItem("cached_permissions", JSON.stringify(permissionData.permissions));
        }
      } catch (error: any) {
        if (error?.status === 401) {
          clearAuthStorage();
          setUser(null);
          setPermissions(null);
        } else {
          console.error("Server error during auth initialization, falling back to cached user.");
          const cachedUser = localStorage.getItem("cached_user");
          if (cachedUser && !user) {
            setUser(JSON.parse(cachedUser));
          }
        }
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = async (phone: string, password: string) => {
    try {
      const currentPortal = getCurrentPortal();
      if (!currentPortal) {
        return {
          error: "Unauthorized subdomain: This domain is not a valid Finonest portal.",
        };
      }

      if (WEB_COOKIE_AUTH_ENABLED) {
        const legacyCredentials = getLegacyTransitionCredentials();
        setSessionRestoreError(null);
        setWebCsrfToken(null);
        const restored = await withAuthTimeout(async (signal) => {
          const data = await authAPI.login(phone, password, currentPortal, signal);
          return confirmNewCookieSession(data, signal);
        });
        clearConfirmedLegacyAuth(legacyCredentials);
        applyCookieSession(restored);
        return { error: null };
      }

      const data = await authAPI.login(phone, password, currentPortal);

      if (data.token && data.user) {
        if (!isRoleAllowedOnCurrentPortal(data.user.role)) {
          return {
            error: "Invalid credentials",
          };
        }
        api.setToken(data.token);

        setUser(data.user);

        // 👇 Permission API call
        const permissionData = await api.get("/permissions");
        setPermissions(permissionData.permissions);

        setSession({
          user: data.user,
          permissions: permissionData.permissions,
        });

        // Store minimal non-PII profile fields for optimistic loading on next visit
        localStorage.setItem("cached_user", JSON.stringify(sanitizeCachedUser(data.user)));
        localStorage.setItem("cached_permissions", JSON.stringify(permissionData.permissions));

        return { error: null };
      }

      return { error: "Invalid login response" };
    } catch (error: any) {
      return {
        error: error.message,
        reactivation: error.data?.code === 'ACCOUNT_INACTIVE' ? error.data.reactivation : undefined,
      };
    }
  };

  const exchangeSso = useCallback(async (ticket: string) => {
    const portal = getCurrentPortal();
    if (!portal) throw new Error("This is not a valid Finonest portal.");
    const legacyCredentials = getLegacyTransitionCredentials();
    await withAuthTimeout(async (signal) => {
      const data = await authAPI.exchangeSsoTicket(ticket, portal, signal);
      if (WEB_COOKIE_AUTH_ENABLED) {
        await confirmNewCookieSession(data, signal);
        clearConfirmedLegacyAuth(legacyCredentials);
        return; // The destination reload bootstraps from the new cookie.
      }
      if (!data?.token) throw new Error(data?.error || "Authentication exchange failed");
      api.setToken(data.token);
      if (data.user) localStorage.setItem("cached_user", JSON.stringify(sanitizeCachedUser(data.user)));
      if (data.permissions) localStorage.setItem("cached_permissions", JSON.stringify(data.permissions));
    });
  }, []);

  const changeLoginPhone = async (phone: string, proof: string, currentMpin: string) => {
    if (!user) throw new Error('Sign in to change your mobile number.');
    if (WEB_COOKIE_AUTH_ENABLED) {
      const confirmed = await withAuthTimeout(async (signal) => {
        const result = await authAPI.changeLoginPhone(phone, proof, currentMpin, signal);
        if (!result?.success || result.token) throw new Error('Could not confirm the mobile number change.');
        setWebCsrfToken(null);
        const updated = await readCookieSession(signal).catch(() => {
          throw new Error('Mobile number changed. Refresh the page to confirm your session.');
        });
        if (updated.user.id !== user.id || updated.user.phone !== phone) {
          throw new Error('Mobile number changed. Refresh the page to confirm your session.');
        }
        return updated;
      });
      applyCookieSession(confirmed);
      return;
    }

    const previousToken = getAuthToken();
    if (!previousToken) throw new Error('Sign in to change your mobile number.');
    const result = await withAuthTimeout(signal => authAPI.changeLoginPhone(phone, proof, currentMpin, signal));
    if (!result?.success) throw new Error('Could not update your mobile number.');
    if (typeof result.token !== 'string' || !result.token || getAuthToken() !== previousToken) {
      throw new Error('Mobile number changed. Sign in again with your new number.');
    }
    api.setToken(result.token);
    const updatedUser = { ...user, phone };
    setUser(updatedUser);
    setSession(previous => previous ? { ...previous, user: updatedUser } : previous);
    try {
      localStorage.setItem('cached_user', JSON.stringify(sanitizeCachedUser(updatedUser)));
    } catch {
      // The session stays active when the optional profile cache is unavailable.
    }
  };

  const setPermanentMpin = async (mpin: string) => {
    if (!WEB_COOKIE_AUTH_ENABLED || !user?.must_change_mpin) {
      throw new Error("No MPIN setup session is active.");
    }
    const expectedUser = user.id;
    let saved = false;
    try {
      const restored = await withAuthTimeout(async (signal) => {
        const data = await authAPI.setPermanentMpin(mpin, signal);
        if (!data?.success || data.token) throw new Error("Invalid MPIN setup response.");
        saved = true;
        setWebCsrfToken(null);
        const confirmed = await readCookieSession(signal);
        if (confirmed.user.id !== expectedUser || confirmed.user.must_change_mpin !== false) {
          throw new Error("Could not confirm the updated session.");
        }
        return confirmed;
      });
      applyCookieSession(restored);
    } catch (error) {
      if (saved) throw new Error("MPIN saved. Refresh the page to confirm your new session.");
      throw error;
    }
  };

  const signUp = async (
    userData: any,
  ): Promise<{ success: boolean; error?: string; code?: string }> => {
    try {
      const signupData = {
        name: userData.name,
        phone: userData.phone,
        password: userData.mpin,
        email: userData.email,
        address: userData.address,
        role: userData.role,
        refer_code: userData.refer_code,
        pan_number: userData.pan_number,
        aadhaar_number: userData.aadhaar_number,
        pan_data: userData.pan_data,
        aadhaar_data: userData.aadhaar_data,
        photo_path: userData.photo_path,
        bank_account_number: userData.bank_account_number,
        bank_ifsc_code: userData.bank_ifsc_code,
        bank_name: userData.bank_name,
        bank_account_holder: userData.bank_account_holder,
        bank_verified: userData.bank_verified,
        bank_data: userData.bank_data,
        digilocker_client_id: userData.digilocker_client_id,
        signup_kyc_proof: userData.signup_kyc_proof,
        pan_upload_id: userData.pan_upload_id,
        aadhaar_upload_id: userData.aadhaar_upload_id,
        invite_token: userData.invite_token,
        portal: getCurrentPortal(),
      };

      const { name, phone, password, ...details } = signupData;
      await authAPI.signup(name, phone, password, details);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message, code: error.code };
    }
  };

  const logout = async () => {
    try {
      if (WEB_COOKIE_AUTH_ENABLED) {
        await withAuthTimeout((signal) => authAPI.logout(signal));
      } else {
        await authAPI.logout();
      }
    } catch (error) {
      if (WEB_COOKIE_AUTH_ENABLED && (error as { status?: number })?.status !== 401) {
        toast.error("Could not sign out. Please try again.");
        return false;
      }
    }
    clearAuthStorage();
    setUser(null);
    setPermissions(null);
    setSession(null);
    return true;
  };

  const refreshUser = async () => {
    try {
      const userData = await authAPI.getProfile();
      setUser(userData);
      localStorage.setItem('cached_user', JSON.stringify(sanitizeCachedUser(userData)));
    } catch {
      // Keep existing user state if refresh fails
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        session,
        isLoading,
        sessionRestoreError,
        currentPortal: getCurrentPortal(),
        login,
        exchangeSso,
        setPermanentMpin,
        changeLoginPhone,
        logout,
        signUp,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
