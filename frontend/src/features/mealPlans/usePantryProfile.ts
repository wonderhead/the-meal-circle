import { useCallback, useState } from "react";
import { healthAppApi } from "../../api/healthAppApi";
import type { AuthUser } from "../../types/recipe";

type UsePantryProfileOptions = {
  authUser: AuthUser | null;
  onRequireAuth: () => void;
};

const EMPTY_PANTRY_PROFILE = {
  staples: [],
  updatedAt: null,
} as const;

export const usePantryProfile = (options: UsePantryProfileOptions) => {
  const { authUser, onRequireAuth } = options;

  const [pantryStaples, setPantryStaples] = useState<string[]>([]);
  const [pantryUpdatedAt, setPantryUpdatedAt] = useState<string | null>(null);
  const [isPantryLoading, setIsPantryLoading] = useState(false);
  const [isPantrySaving, setIsPantrySaving] = useState(false);
  const [pantryError, setPantryError] = useState<string | null>(null);

  const resetPantryProfile = useCallback(() => {
    setPantryStaples([...EMPTY_PANTRY_PROFILE.staples]);
    setPantryUpdatedAt(EMPTY_PANTRY_PROFILE.updatedAt);
    setPantryError(null);
    setIsPantryLoading(false);
    setIsPantrySaving(false);
  }, []);

  const loadPantryProfile = useCallback(async () => {
    if (!authUser) {
      resetPantryProfile();
      return;
    }

    setIsPantryLoading(true);
    setPantryError(null);

    try {
      const payload = await healthAppApi.getPantryProfile();
      const profile = payload.pantryProfile ?? EMPTY_PANTRY_PROFILE;
      setPantryStaples(profile.staples ?? []);
      setPantryUpdatedAt(profile.updatedAt ?? null);
    } catch (loadError) {
      const message =
        loadError instanceof Error ? loadError.message : "Unable to load pantry profile";
      setPantryError(message);
      throw loadError;
    } finally {
      setIsPantryLoading(false);
    }
  }, [authUser, resetPantryProfile]);

  const savePantryProfile = useCallback(
    async (staples: string[]) => {
      if (!authUser) {
        onRequireAuth();
        throw new Error("Log in to save pantry staples.");
      }

      setIsPantrySaving(true);
      setPantryError(null);

      try {
        const payload = await healthAppApi.updatePantryProfile({ staples });
        const profile = payload.pantryProfile ?? EMPTY_PANTRY_PROFILE;
        setPantryStaples(profile.staples ?? []);
        setPantryUpdatedAt(profile.updatedAt ?? null);
        return profile;
      } catch (saveError) {
        const message =
          saveError instanceof Error ? saveError.message : "Unable to save pantry profile";
        setPantryError(message);
        throw saveError;
      } finally {
        setIsPantrySaving(false);
      }
    },
    [authUser, onRequireAuth]
  );

  return {
    pantryStaples,
    pantryUpdatedAt,
    isPantryLoading,
    isPantrySaving,
    pantryError,
    setPantryError,
    loadPantryProfile,
    savePantryProfile,
    resetPantryProfile,
  };
};
