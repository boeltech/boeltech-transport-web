/**
 * AuthProvider
 * Clean Architecture - UI Layer
 *
 * Provider de autenticación que integra:
 * - Casos de uso de auth (login, logout, verify)
 * - Interceptores de Axios
 * - Sistema de permisos
 *
 * Ubicación: src/features/auth/ui/AuthProvider.tsx
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import {
  User,
  type AuthState,
  type LoginCredentials,
  type UserJSON,
} from "../../domain";

// Application
import {
  LoginUseCase,
  LogoutUseCase,
  VerifyAuthUseCase,
} from "../../application";

// Infrastructure — leaf imports (no barrel) para no ciclar con hooks/AuthContext
import { AuthRepository } from "../../infrastructure/repositories/AuthRepository";
import {
  tokenStorage,
  consumeFreshLoginSession,
} from "../../infrastructure/storage/tokenStorage";
import {
  setTenantUnauthorizedHandler,
  setTenantTokenRefreshedHandler,
} from "../../infrastructure/sessionHandlers";
import {
  persistsAuthTokens,
  usesAuthCookies,
} from "../../infrastructure/sessionMode";
import { clearTenantQueryCache } from "../../infrastructure/clearTenantQueryCache";
import {
  getLastSessionIdentity,
  getStoredSessionIdentity,
  rememberSessionIdentity,
  sessionIdentityOf,
} from "../../infrastructure/sessionIdentity";
import { clearCobrosTodayTray } from "@features/finance/presentation/utils/cobrosFollowThrough";
import { clearSentryUser, setSentryUser } from "@/shared/observability/sentry";
import { AuthContext, type AuthContextType } from "./authContext";

export type { AuthContextType };
export { AuthContext };

// ============================================
// PROVIDER
// ============================================

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const navigate = useNavigate();
  const { key: locationKey } = useLocation();
  const queryClient = useQueryClient();
  const SESSION_STORAGE_KEYS = useMemo(
    () => ["erp_access_token", "erp_refresh_token", "erp_user"] as const,
    [],
  );

  // ==========================================
  // Inicializar casos de uso (DI)
  // ==========================================
  const authRepository = useMemo(() => new AuthRepository(), []);

  const loginUseCase = useMemo(
    () => new LoginUseCase(authRepository, tokenStorage),
    [authRepository],
  );

  const logoutUseCase = useMemo(
    () => new LogoutUseCase(authRepository, tokenStorage),
    [authRepository],
  );

  const verifyAuthUseCase = useMemo(
    () => new VerifyAuthUseCase(authRepository, tokenStorage),
    [authRepository],
  );

  // ==========================================
  // Estado inicial desde localStorage
  // ==========================================
  const [state, setState] = useState<AuthState>(() => {
    const token = tokenStorage.getToken();
    const userData = tokenStorage.getUser();
    const freshLogin = consumeFreshLoginSession();

    let user: User | null = null;
    if (userData) {
      try {
        user = User.fromJSON(userData);
      } catch (error) {
        console.error(
          "[AuthProvider] Error recreating user from storage:",
          error,
        );
        tokenStorage.clear();
      }
    }

    const cookieSession =
      usesAuthCookies() && !persistsAuthTokens() && (!!user || freshLogin);
    const bearerSession = !!token && !!user;

    return {
      token,
      user,
      isAuthenticated: bearerSession || cookieSession,
      isLoading: (bearerSession || cookieSession) && !freshLogin,
    };
  });

  // ==========================================
  // Cambio de cuenta (otra pestaña, o /login en esta)
  // ==========================================
  /** De quién son los datos cargados; se conserva si la sesión termina. */
  const [dataOwner, setDataOwner] = useState(() => {
    const last = getLastSessionIdentity();
    // Lista sin dueño conocido: se borra antes de que una pantalla la lea.
    if (last === null) clearCobrosTodayTray();
    return last;
  });
  /** Ruta en la que empezó el cambio; termina al llegar a otra. */
  const [switchedAt, setSwitchedAt] = useState<string | null>(null);
  const identity = sessionIdentityOf(state.user);
  const isSwitchingAccount =
    identity !== null && dataOwner !== null && identity !== dataOwner;

  if (identity !== null && dataOwner === null) {
    setDataOwner(identity);
  } else if (isSwitchingAccount && switchedAt === null) {
    setSwitchedAt(locationKey);
  } else if (isSwitchingAccount && switchedAt !== locationKey) {
    setSwitchedAt(null);
    setDataOwner(identity);
  }

  // Las cookies ya son de la cuenta nueva: un formulario de la anterior
  // guardaría en la empresa equivocada. Al correr este efecto los hijos ya se
  // desmontaron, y con ellos el aviso de cambios sin guardar que detendría la
  // navegación; vuelven cuando la ruta ya es el tablero.
  useEffect(() => {
    if (!identity) return;
    // Lo guardado en la pestaña puede ser ya de esta persona, si entró en una
    // página posterior a la que «Atrás» restauró.
    if (getLastSessionIdentity() !== identity) {
      clearCobrosTodayTray();
      rememberSessionIdentity(identity);
    }
    if (!isSwitchingAccount) return;
    clearTenantQueryCache(queryClient);
    navigate("/dashboard", { replace: true });
  }, [identity, isSwitchingAccount, navigate, queryClient]);

  // ==========================================
  // Logout Handler
  // ==========================================
  const handleLogout = useCallback(
    async (options?: { sessionExpired?: boolean }) => {
      console.log("[AuthProvider] Logging out...");

      try {
        await logoutUseCase.execute();
      } catch {
        // Refresh/access inválido: el servidor puede responder 401; igual limpiamos cliente
      }

      clearTenantQueryCache(queryClient);

      setState({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      });

      navigate("/login", {
        replace: true,
        ...(options?.sessionExpired ? { state: { sessionExpired: true } } : {}),
      });
    },
    [logoutUseCase, queryClient, navigate],
  );

  // ==========================================
  // Handlers de sesión tenant (interceptores en AxiosAuthSetup / App)
  // ==========================================
  useEffect(() => {
    setTenantUnauthorizedHandler(() => {
      console.log("[AuthProvider] Unauthorized — ending session");
      void handleLogout({ sessionExpired: true });
    });
    setTenantTokenRefreshedHandler((newToken) => {
      console.log("[AuthProvider] Token refreshed");
      setState((prev) => ({ ...prev, token: newToken }));
    });

    return () => {
      setTenantUnauthorizedHandler(() => {});
      setTenantTokenRefreshedHandler(() => {});
    };
  }, [handleLogout]);

  useEffect(() => {
    if (state.user) {
      setSentryUser({
        id: state.user.id,
        tenantId: state.user.tenant.id,
        role: state.user.role,
      });
      return;
    }

    if (!state.isLoading) {
      clearSentryUser();
    }
  }, [state.user, state.isLoading]);

  // ==========================================
  // Sincronizar sesión entre pestañas
  // ==========================================
  /** Pone en pantalla la sesión guardada, sea de quien sea. */
  const syncFromStorage = useCallback(() => {
    const token = tokenStorage.getToken();
    const userJson = tokenStorage.getUser();
    const cookieOnly = usesAuthCookies() && !persistsAuthTokens();

    if (cookieOnly) {
      if (!userJson) {
        setState({
          user: null,
          token: null,
          isAuthenticated: false,
          isLoading: false,
        });
        return;
      }
      try {
        const user = User.fromJSON(userJson);
        setState({
          user,
          token: null,
          isAuthenticated: true,
          isLoading: false,
        });
      } catch {
        tokenStorage.clear();
        setState({
          user: null,
          token: null,
          isAuthenticated: false,
          isLoading: false,
        });
      }
      return;
    }

    if (!token || !userJson) {
      setState({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      });
      return;
    }

    try {
      const user = User.fromJSON(userJson);
      setState({
        user,
        token,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch {
      tokenStorage.clear();
      setState({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (!event.key || !SESSION_STORAGE_KEYS.includes(event.key as (typeof SESSION_STORAGE_KEYS)[number])) {
        return;
      }
      syncFromStorage();
    };
    // Una página restaurada con «Atrás» puede no recibir `storage` (Chromium sí
    // lo entrega). Con la misma persona no se toca nada: conserva lo escrito.
    const onReturn = () => {
      if (getStoredSessionIdentity() !== identity) syncFromStorage();
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [SESSION_STORAGE_KEYS, identity, syncFromStorage]);

  // ==========================================
  // Verificar token al cargar la app
  // ==========================================
  useEffect(() => {
    const verifyAuth = async () => {
      const askedAs = getStoredSessionIdentity();
      try {
        const user = await verifyAuthUseCase.execute();

        if (!user && getStoredSessionIdentity() !== askedAs) {
          // Entró otra persona mientras contestaba: vale la sesión guardada.
          syncFromStorage();
        } else if (user) {
          setState({
            token: tokenStorage.getToken(),
            user,
            isAuthenticated: true,
            isLoading: false,
          });
        } else {
          await handleLogout({ sessionExpired: true });
        }
      } catch (error) {
        console.error("[AuthProvider] Verification failed:", error);
        await handleLogout({ sessionExpired: true });
      }
    };

    if (state.isLoading) {
      verifyAuth();
    }
  }, [state.isLoading, verifyAuthUseCase, handleLogout, syncFromStorage]);

  // ==========================================
  // Login
  // ==========================================
  const login = useCallback(
    async (credentials: LoginCredentials) => {
      setState((prev) => ({ ...prev, isLoading: true }));

      try {
        const { user, accessToken } = await loginUseCase.execute(credentials);

        setState({
          token: accessToken?.toString() ?? null,
          user,
          isAuthenticated: true,
          isLoading: false,
        });
      } catch (error) {
        setState((prev) => ({ ...prev, isLoading: false }));
        throw error;
      }
    },
    [loginUseCase],
  );

  // ==========================================
  // Refrescar perfil (autoservicio lectura / post-login)
  // ==========================================
  const refreshProfile = useCallback(async () => {
    if (persistsAuthTokens() && !tokenStorage.getToken()) {
      return undefined;
    }
    if (!persistsAuthTokens() && !tokenStorage.getUser() && !usesAuthCookies()) {
      return undefined;
    }

    const askedAs = getStoredSessionIdentity();
    const userData = await authRepository.getProfile();
    if (getStoredSessionIdentity() !== askedAs) {
      syncFromStorage();
      return undefined;
    }
    const user = User.create({
      ...userData,
      lastLogin: userData.lastLogin,
    });
    tokenStorage.setUser(user.toJSON());
    setState((prev) => ({
      ...prev,
      user,
      isAuthenticated: true,
    }));
    return user;
  }, [authRepository, syncFromStorage]);

  const replaceSessionUser = useCallback(
    (json: UserJSON, accessToken?: string) => {
      // Respuesta de una cuenta que ya no es la de la sesión guardada.
      if (sessionIdentityOf(json) !== getStoredSessionIdentity()) {
        syncFromStorage();
        return;
      }
      const user = User.fromJSON(json);
      tokenStorage.setUser(user.toJSON());
      if (accessToken && persistsAuthTokens()) {
        tokenStorage.setToken(accessToken);
      }
      setState((prev) => ({
        ...prev,
        token:
          accessToken && persistsAuthTokens()
            ? accessToken
            : persistsAuthTokens()
              ? prev.token
              : null,
        user,
        isAuthenticated: true,
      }));
    },
    [syncFromStorage],
  );

  const applySessionTokens = useCallback(
    (accessToken: string, refreshToken: string) => {
      if (!persistsAuthTokens()) {
        setState((prev) => ({
          ...prev,
          token: null,
          isAuthenticated: true,
        }));
        return;
      }
      tokenStorage.setToken(accessToken);
      tokenStorage.setRefreshToken(refreshToken);
      setState((prev) => ({
        ...prev,
        token: accessToken,
        isAuthenticated: true,
      }));
    },
    [],
  );

  // ==========================================
  // Valor del contexto
  // ==========================================
  const value = useMemo<AuthContextType>(
    () => ({
      ...state,
      login,
      logout: handleLogout,
      refreshProfile,
      replaceSessionUser,
      applySessionTokens,
    }),
    [
      state,
      login,
      handleLogout,
      refreshProfile,
      replaceSessionUser,
      applySessionTokens,
    ],
  );

  // Provider siempre montado: evita "useAuth must be used within an AuthProvider"
  // si algún hijo (p. ej. tras login/logout) renderiza durante la verificación inicial.
  // Mientras isLoading, no se renderizan children (datos sensibles) — PrivateRoute
  // solo pasó un marker optimista; aquí se completa el verify del servidor.
  // Tampoco mientras se cambia de cuenta: serían los datos de la anterior.
  return (
    <AuthContext.Provider value={value}>
      {state.isLoading || isSwitchingAccount ? (
        <div className="flex h-screen items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-4">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <p className="text-sm text-muted-foreground">Verificando sesión...</p>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}
