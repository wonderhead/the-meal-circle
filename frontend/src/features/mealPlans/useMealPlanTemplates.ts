import { useCallback, useState } from "react";
import { healthAppApi } from "../../api/healthAppApi";
import type { MealPlanTemplate } from "../../types/recipe";

export const useMealPlanTemplates = () => {
  const [mealPlanTemplates, setMealPlanTemplates] = useState<MealPlanTemplate[]>([]);
  const [isTemplatesLoading, setIsTemplatesLoading] = useState(false);
  const [templatesError, setTemplatesError] = useState<string | null>(null);

  const resetMealPlanTemplates = useCallback(() => {
    setMealPlanTemplates([]);
    setIsTemplatesLoading(false);
    setTemplatesError(null);
  }, []);

  const loadMealPlanTemplates = useCallback(async () => {
    setIsTemplatesLoading(true);
    setTemplatesError(null);

    try {
      const payload = await healthAppApi.listMealPlanTemplates();
      setMealPlanTemplates(payload.templates ?? []);
    } catch (loadError) {
      const message =
        loadError instanceof Error ? loadError.message : "Unable to load meal-plan templates";
      setTemplatesError(message);
      throw loadError;
    } finally {
      setIsTemplatesLoading(false);
    }
  }, []);

  return {
    mealPlanTemplates,
    isTemplatesLoading,
    templatesError,
    setTemplatesError,
    loadMealPlanTemplates,
    resetMealPlanTemplates,
  };
};
