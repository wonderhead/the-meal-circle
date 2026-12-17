import { useAuth } from "@clerk/clerk-react";
import { useCallback, useEffect, useState } from "react";
import { setAccessTokenProvider } from "../../api/fetchJson";
import { healthAppApi } from "../../api/healthAppApi";
import type { AuthMutationResponse, AuthSessionResponse, AuthUser } from "../../types/recipe";

export type AuthMode = "login" | "register";

const IS_CLERK_CONFIGURED =
  import.meta.env.MODE !== "test" && Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

export const useAuthSession = () => {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const { isLoaded: isClerkLoaded, isSignedIn, getToken, signOut } = useAuth();

  const loadSession = useCallback(async () => {
    const session = await healthAppApi.getSession();
    setAuthUser(session.user);
    return session;
  }, []);

  useEffect(() => {
    if (!isClerkLoaded || !isSignedIn) {
      setAccessTokenProvider(null);
      return;
    }

    setAccessTokenProvider(async () => {
      const token = await getToken();
      return token ?? null;
    });

    return () => {
      setAccessTokenProvider(null);
    };
  }, [getToken, isClerkLoaded, isSignedIn]);

  useEffect(() => {
    if (!IS_CLERK_CONFIGURED || !isClerkLoaded) {
      return;
    }

    if (!isSignedIn) {
      setAuthUser(null);
      return;
    }

    void loadSession().catch((sessionError) => {
      const message =
        sessionError instanceof Error ? sessionError.message : "Unable to load session";
      setAuthError(message);
    });
  }, [isClerkLoaded, isSignedIn, loadSession]);

  useEffect(() => {
    if (!IS_CLERK_CONFIGURED || !isClerkLoaded || !isSignedIn) {
      return;
    }

    setAuthError(null);
    setIsAuthModalOpen(false);
  }, [isClerkLoaded, isSignedIn]);

  const openAuthModal = useCallback((mode: AuthMode) => {
    setAuthMode(mode);
    setAuthError(null);
    setIsAuthModalOpen(true);
  }, []);

  const submitLegacyAuth = useCallback(
    async (payload: {
      mode: AuthMode;
      email: string;
      password: string;
      displayName: string;
    }) => {
      const response: AuthMutationResponse =
        payload.mode === "login"
          ? await healthAppApi.login({
              email: payload.email,
              password: payload.password,
            })
          : await healthAppApi.register({
              email: payload.email,
              password: payload.password,
              displayName: payload.displayName,
            });

      setAuthUser(response.user);
      setIsAuthModalOpen(false);
      setAuthError(null);
      return response;
    },
    []
  );

  const submitAuth = useCallback(
    async (payload: {
      mode: AuthMode;
      email: string;
      password: string;
      displayName: string;
    }) => {
      if (IS_CLERK_CONFIGURED) {
        const session = await loadSession();
        if (!session.user) {
          throw new Error("Complete sign-in with Clerk.");
        }

        return {
          user: session.user,
        } satisfies AuthMutationResponse;
      }

      setIsAuthSubmitting(true);
      setAuthError(null);

      try {
        return await submitLegacyAuth(payload);
      } catch (submitError) {
        const message =
          submitError instanceof Error ? submitError.message : "Unable to authenticate";
        setAuthError(message);
        throw submitError;
      } finally {
        setIsAuthSubmitting(false);
      }
    },
    [loadSession, submitLegacyAuth]
  );

  const logout = useCallback(async () => {
    if (IS_CLERK_CONFIGURED && isClerkLoaded) {
      await signOut();
    }

    await healthAppApi.logout().catch(() => undefined);
    setAccessTokenProvider(null);
    setAuthUser(null);
  }, [isClerkLoaded, signOut]);

  const setAuthModeAndResetError = useCallback((mode: AuthMode) => {
    setAuthMode(mode);
    setAuthError(null);
  }, []);

  return {
    authUser,
    setAuthUser,
    isAuthModalOpen,
    setIsAuthModalOpen,
    authMode,
    setAuthMode: setAuthModeAndResetError,
    isAuthSubmitting,
    authError,
    setAuthError,
    loadSession,
    openAuthModal,
    submitAuth,
    logout,
  };
};
