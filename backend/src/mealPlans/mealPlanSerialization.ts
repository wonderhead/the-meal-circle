import { type MealPlanRecord, type UserRecord } from "../config/types.js";

export const serializeMealPlan = (
  mealPlan: MealPlanRecord,
  ownerDisplayName: string,
  viewer: UserRecord | null
) => {
  const canEdit = Boolean(
    viewer && (viewer.role === "admin" || viewer.id === mealPlan.ownerUserId)
  );

  return {
    id: mealPlan.id,
    ownerUserId: mealPlan.ownerUserId,
    ownerDisplayName,
    title: mealPlan.title,
    description: mealPlan.description,
    weekStartDate: mealPlan.weekStartDate,
    entries: mealPlan.entries,
    visibility: mealPlan.visibility,
    createdAt: mealPlan.createdAt.toISOString(),
    updatedAt: mealPlan.updatedAt.toISOString(),
    canEdit,
  };
};
