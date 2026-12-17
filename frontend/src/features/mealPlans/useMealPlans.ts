import { useCallback, useEffect, useState } from "react";
import { healthAppApi } from "../../api/healthAppApi";
import type { AuthUser, MealPlan, MealPlanGroceryList } from "../../types/recipe";
import type { AppView } from "../navigation/useAppNavigation";
import { useMealPlanTemplates } from "./useMealPlanTemplates";
import { usePantryProfile } from "./usePantryProfile";

export const useMealPlans = (options: {
  authUser: AuthUser | null;
  view: AppView;
  onRequireAuth: () => void;
}) => {
  const { authUser, view, onRequireAuth } = options;

  const [publicPlans, setPublicPlans] = useState<MealPlan[]>([]);
  const [myPlans, setMyPlans] = useState<MealPlan[]>([]);
  const [nextPublicPlanCursor, setNextPublicPlanCursor] = useState<string | null>(null);
  const [nextMyPlanCursor, setNextMyPlanCursor] = useState<string | null>(null);
  const [isPlansLoading, setIsPlansLoading] = useState(false);
  const [isPlansMutating, setIsPlansMutating] = useState(false);
  const [plansError, setPlansError] = useState<string | null>(null);

  const [groceryListsByPlanId, setGroceryListsByPlanId] = useState<
    Record<string, MealPlanGroceryList | undefined>
  >({});
  const [groceryLoadingByPlanId, setGroceryLoadingByPlanId] = useState<
    Record<string, boolean | undefined>
  >({});
  const [groceryErrorsByPlanId, setGroceryErrorsByPlanId] = useState<
    Record<string, string | undefined>
  >({});

  const {
    pantryStaples,
    pantryUpdatedAt,
    isPantryLoading,
    isPantrySaving,
    pantryError,
    setPantryError,
    loadPantryProfile,
    savePantryProfile,
    resetPantryProfile,
  } = usePantryProfile({
    authUser,
    onRequireAuth,
  });

  const {
    mealPlanTemplates,
    isTemplatesLoading,
    templatesError,
    setTemplatesError,
    loadMealPlanTemplates,
    resetMealPlanTemplates,
  } = useMealPlanTemplates();

  const clearGroceryState = useCallback(() => {
    setGroceryListsByPlanId({});
    setGroceryLoadingByPlanId({});
    setGroceryErrorsByPlanId({});
  }, []);

  const loadPublicMealPlans = useCallback(async (options?: { cursor?: string; append?: boolean }) => {
    const payload = await healthAppApi.listPublicMealPlans(options?.cursor);

    setPublicPlans((previous) =>
      options?.append ? [...previous, ...(payload.plans ?? [])] : payload.plans ?? []
    );
    setNextPublicPlanCursor(payload.nextCursor ?? null);
  }, []);

  const loadMyMealPlans = useCallback(
    async (options?: { cursor?: string; append?: boolean }) => {
      if (!authUser) {
        setMyPlans([]);
        setNextMyPlanCursor(null);
        return;
      }

      const payload = await healthAppApi.listMyMealPlans(options?.cursor);

      setMyPlans((previous) =>
        options?.append ? [...previous, ...(payload.plans ?? [])] : payload.plans ?? []
      );
      setNextMyPlanCursor(payload.nextCursor ?? null);
    },
    [authUser]
  );

  useEffect(() => {
    if (view !== "plans") {
      return;
    }

    let isMounted = true;

    const loadPlans = async () => {
      setIsPlansLoading(true);
      setPlansError(null);
      setTemplatesError(null);
      setPantryError(null);

      try {
        await Promise.all([
          loadPublicMealPlans(),
          loadMyMealPlans(),
          loadMealPlanTemplates(),
          loadPantryProfile(),
        ]);
      } catch (loadError) {
        if (!isMounted) {
          return;
        }
        const message =
          loadError instanceof Error ? loadError.message : "Unable to load meal plans";
        setPlansError(message);
      } finally {
        if (isMounted) {
          setIsPlansLoading(false);
        }
      }
    };

    void loadPlans();

    return () => {
      isMounted = false;
    };
  }, [
    view,
    authUser?.id,
    loadMealPlanTemplates,
    loadMyMealPlans,
    loadPantryProfile,
    loadPublicMealPlans,
    setPantryError,
    setTemplatesError,
  ]);

  const withMealPlanMutation = useCallback(
    async (action: () => Promise<void>) => {
      try {
        setIsPlansMutating(true);
        setPlansError(null);
        await action();
        clearGroceryState();
        await Promise.all([loadPublicMealPlans(), loadMyMealPlans()]);
      } catch (mutationError) {
        const message =
          mutationError instanceof Error ? mutationError.message : "Meal plan update failed";
        setPlansError(message);
        throw mutationError;
      } finally {
        setIsPlansMutating(false);
      }
    },
    [clearGroceryState, loadMyMealPlans, loadPublicMealPlans]
  );

  const handleCreateMealPlan = useCallback(
    async (payload: {
      title: string;
      description: string;
      weekStartDate: string;
      entries: MealPlan["entries"];
    }) => {
      if (!authUser) {
        onRequireAuth();
        throw new Error("Log in to create meal plans.");
      }

      await withMealPlanMutation(async () => {
        await healthAppApi.createMealPlan(payload);
      });
    },
    [authUser, onRequireAuth, withMealPlanMutation]
  );

  const handlePublishMealPlan = useCallback(
    async (planId: string) => {
      await withMealPlanMutation(async () => {
        await healthAppApi.publishMealPlan(planId);
      });
    },
    [withMealPlanMutation]
  );

  const handleUnpublishMealPlan = useCallback(
    async (planId: string) => {
      await withMealPlanMutation(async () => {
        await healthAppApi.unpublishMealPlan(planId);
      });
    },
    [withMealPlanMutation]
  );

  const handleDeleteMealPlan = useCallback(
    async (planId: string) => {
      await withMealPlanMutation(async () => {
        await healthAppApi.deleteMealPlan(planId);
      });
    },
    [withMealPlanMutation]
  );

  const handleLoadMorePublicPlans = useCallback(async () => {
    if (!nextPublicPlanCursor) {
      return;
    }

    try {
      setIsPlansMutating(true);
      await loadPublicMealPlans({ cursor: nextPublicPlanCursor, append: true });
    } finally {
      setIsPlansMutating(false);
    }
  }, [loadPublicMealPlans, nextPublicPlanCursor]);

  const handleLoadMoreMyPlans = useCallback(async () => {
    if (!nextMyPlanCursor) {
      return;
    }

    try {
      setIsPlansMutating(true);
      await loadMyMealPlans({ cursor: nextMyPlanCursor, append: true });
    } finally {
      setIsPlansMutating(false);
    }
  }, [loadMyMealPlans, nextMyPlanCursor]);

  const handleLoadMealPlanGroceryList = useCallback(
    async (planId: string, excludePantry: boolean) => {
      setGroceryLoadingByPlanId((previous) => ({ ...previous, [planId]: true }));
      setGroceryErrorsByPlanId((previous) => ({ ...previous, [planId]: undefined }));

      try {
        const payload = await healthAppApi.getMealPlanGroceryList(planId, excludePantry);
        setGroceryListsByPlanId((previous) => ({ ...previous, [planId]: payload }));
      } catch (loadError) {
        const message =
          loadError instanceof Error ? loadError.message : "Unable to generate grocery list";
        setGroceryErrorsByPlanId((previous) => ({ ...previous, [planId]: message }));
        throw loadError;
      } finally {
        setGroceryLoadingByPlanId((previous) => ({ ...previous, [planId]: false }));
      }
    },
    []
  );

  const suggestPantryStaples = useCallback(async (query: string) => {
    const payload = await healthAppApi.suggestIngredients(query, "8");
    return (payload.suggestions ?? []).map((suggestion) => suggestion.name);
  }, []);

  const resetMyPlans = useCallback(() => {
    setMyPlans([]);
    setNextMyPlanCursor(null);
    resetPantryProfile();
    resetMealPlanTemplates();
    clearGroceryState();
  }, [clearGroceryState, resetMealPlanTemplates, resetPantryProfile]);

  return {
    publicPlans,
    myPlans,
    nextPublicPlanCursor,
    nextMyPlanCursor,
    isPlansLoading,
    isPlansMutating,
    plansError,
    setPlansError,
    loadMyMealPlans,
    handleCreateMealPlan,
    handlePublishMealPlan,
    handleUnpublishMealPlan,
    handleDeleteMealPlan,
    handleLoadMorePublicPlans,
    handleLoadMoreMyPlans,
    resetMyPlans,
    pantryStaples,
    pantryUpdatedAt,
    isPantryLoading,
    isPantrySaving,
    pantryError,
    savePantryProfile,
    mealPlanTemplates,
    isTemplatesLoading,
    templatesError,
    groceryListsByPlanId,
    groceryLoadingByPlanId,
    groceryErrorsByPlanId,
    handleLoadMealPlanGroceryList,
    suggestPantryStaples,
  };
};
