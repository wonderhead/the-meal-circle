import { type MealPlanTemplate } from "../config/types.js";

export const CURATED_MEAL_PLAN_TEMPLATES: MealPlanTemplate[] = [
  {
    id: "curated-balanced-starter",
    name: "Balanced Starter Week",
    description:
      "A practical week with steady protein, produce-heavy lunches, and simple dinners.",
    source: "curated",
    slots: [
      { day: "monday", mealSlot: "breakfast", groupHint: "breakfast", tagHints: ["high protein"] },
      { day: "monday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["one pan"] },
      { day: "tuesday", mealSlot: "lunch", groupHint: "lunch", tagHints: ["salad", "fiber"] },
      { day: "tuesday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["quick"] },
      { day: "wednesday", mealSlot: "breakfast", groupHint: "breakfast", tagHints: ["prep"] },
      { day: "wednesday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["vegetable"] },
      { day: "thursday", mealSlot: "lunch", groupHint: "lunch", tagHints: ["high protein"] },
      { day: "friday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["comfort"] },
    ],
  },
  {
    id: "curated-protein-focus",
    name: "Protein Focus Week",
    description:
      "Use this template when you want protein-forward meals without complicated prep.",
    source: "curated",
    slots: [
      { day: "monday", mealSlot: "breakfast", groupHint: "breakfast", tagHints: ["eggs", "protein"] },
      { day: "monday", mealSlot: "lunch", groupHint: "lunch", tagHints: ["lean"] },
      { day: "monday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["high protein"] },
      { day: "wednesday", mealSlot: "lunch", groupHint: "lunch", tagHints: ["bowl", "protein"] },
      { day: "wednesday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["meal prep"] },
      { day: "friday", mealSlot: "lunch", groupHint: "lunch", tagHints: ["quick"] },
      { day: "friday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["balanced"] },
      { day: "sunday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["batch cook"] },
    ],
  },
  {
    id: "curated-quick-weeknights",
    name: "Quick Weeknights",
    description:
      "A dinner-first template for busy schedules with low-friction meal decisions.",
    source: "curated",
    slots: [
      { day: "monday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["quick", "30 min"] },
      { day: "tuesday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["one pot"] },
      { day: "wednesday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["sheet pan"] },
      { day: "thursday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["leftovers"] },
      { day: "friday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["comfort"] },
      { day: "saturday", mealSlot: "lunch", groupHint: "lunch", tagHints: ["easy"] },
      { day: "sunday", mealSlot: "dinner", groupHint: "dinner", tagHints: ["prep"] },
    ],
  },
];
