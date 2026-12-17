import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { IngredientSuggestion } from "../types/recipe";
import type { RecipeDraft } from "../utils/recipe";
import AddRecipeWizard from "./AddRecipeWizard";

const setupWizard = (overrides?: {
  onCreate?: (draft: RecipeDraft) => Promise<void>;
  onSuggestIngredients?: (query: string) => Promise<IngredientSuggestion[]>;
}) => {
  const onCreate = overrides?.onCreate ?? vi.fn(async () => {});
  const onSuggestIngredients = overrides?.onSuggestIngredients ?? vi.fn(async () => []);

  render(
    <AddRecipeWizard
      availableTags={["High Protein", "Meal Prep"]}
      onCancel={vi.fn()}
      onCreate={onCreate}
      onSuggestIngredients={onSuggestIngredients}
    />
  );

  return {
    onCreate,
    onSuggestIngredients,
  };
};

const advanceToMethodStep = () => {
  fireEvent.change(screen.getByLabelText("Recipe name"), {
    target: { value: "Butter Chicken Wrap" },
  });
  fireEvent.click(screen.getByLabelText("Next"));

  fireEvent.click(screen.getByRole("button", { name: "Breakfast" }));
  fireEvent.change(screen.getByLabelText("Servings"), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getByLabelText("Next"));

  fireEvent.change(screen.getByPlaceholderText("Ingredient"), {
    target: { value: "Chicken breast" },
  });
  fireEvent.change(screen.getByPlaceholderText("Amount"), {
    target: { value: "1" },
  });
  fireEvent.click(screen.getByLabelText("Add ingredient"));
  fireEvent.click(screen.getByLabelText("Next: add steps"));
};

describe("AddRecipeWizard method steps", () => {
  it("requires both method title and description before adding a step", () => {
    setupWizard();
    advanceToMethodStep();

    fireEvent.change(screen.getByPlaceholderText("Step title (for example, Simmer and reduce)"), {
      target: { value: "Marinate and broil the chicken" },
    });
    fireEvent.click(screen.getByLabelText("Add step"));

    expect(
      screen.getByText("Add a step title and description before continuing.")
    ).not.toBeNull();
  });

  it("adds a titled method step and preserves multiline body preview", () => {
    setupWizard();
    advanceToMethodStep();

    fireEvent.change(screen.getByPlaceholderText("Step title (for example, Simmer and reduce)"), {
      target: { value: "Marinate and broil the chicken" },
    });
    fireEvent.change(screen.getByPlaceholderText("Describe exactly how to complete this step"), {
      target: {
        value:
          "Season the chicken with yogurt and spices.\nBroil on the top rack until charred in spots.",
      },
    });
    fireEvent.click(screen.getByLabelText("Add step"));

    expect(screen.getByText("Step 1: Marinate and broil the chicken")).not.toBeNull();
    expect(
      screen.getByText(
        "Season the chicken with yogurt and spices. Broil on the top rack until charred in spots."
      )
    ).not.toBeNull();
  });

  it("submits structured method steps in the create payload", async () => {
    const onCreate = vi.fn(async () => {});
    setupWizard({ onCreate });
    advanceToMethodStep();

    fireEvent.change(screen.getByPlaceholderText("Step title (for example, Simmer and reduce)"), {
      target: { value: "Marinate and broil the chicken" },
    });
    fireEvent.change(screen.getByPlaceholderText("Describe exactly how to complete this step"), {
      target: {
        value:
          "Season the chicken with yogurt and spices.\nBroil on the top rack until charred in spots.",
      },
    });
    fireEvent.click(screen.getByLabelText("Add step"));
    fireEvent.click(screen.getByRole("button", { name: "Create recipe" }));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledTimes(1);
    });

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Butter Chicken Wrap",
        steps: [
          {
            title: "Marinate and broil the chicken",
            body:
              "Season the chicken with yogurt and spices.\nBroil on the top rack until charred in spots.",
          },
        ],
      })
    );
  });
});
