import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatIngredientAmount,
  MEASUREMENT_OPTIONS,
  type IngredientDraft,
  type MeasurementUnit,
  type RecipeDraft,
  type RecipeDraftMethodStep,
} from "../utils/recipe";
import type { IngredientSuggestion, RecipeGroupId } from "../types/recipe";

type AddRecipeWizardProps = {
  availableTags: string[];
  onCancel: () => void;
  onCreate: (draft: RecipeDraft) => Promise<void>;
  onSuggestIngredients: (query: string) => Promise<IngredientSuggestion[]>;
};

const ITEMS_PER_PAGE = 6;

type StepKey = 0 | 1 | 2 | 3;

const stepTitles: Record<StepKey, string> = {
  0: "Recipe name",
  1: "Description & tip",
  2: "Ingredients",
  3: "Method steps",
};

const CATEGORY_OPTIONS: Array<{ id: RecipeGroupId; label: string }> = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
];

const normalizeIngredientText = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export default function AddRecipeWizard({
  availableTags,
  onCancel,
  onCreate,
  onSuggestIngredients,
}: AddRecipeWizardProps) {
  const [step, setStep] = useState<StepKey>(0);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [tip, setTip] = useState("");
  const [servingsInput, setServingsInput] = useState("");
  const [ingredientName, setIngredientName] = useState("");
  const [ingredientAmount, setIngredientAmount] = useState("");
  const [ingredientUnit, setIngredientUnit] = useState<MeasurementUnit>(
    MEASUREMENT_OPTIONS[0].value
  );
  const [selectedIngredientSuggestion, setSelectedIngredientSuggestion] =
    useState<IngredientSuggestion | null>(null);
  const [ingredientSuggestions, setIngredientSuggestions] = useState<IngredientSuggestion[]>([]);
  const [isSuggestionMenuOpen, setIsSuggestionMenuOpen] = useState(false);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<RecipeGroupId[]>([]);
  const [methodStepTitle, setMethodStepTitle] = useState("");
  const [methodStepBody, setMethodStepBody] = useState("");
  const [methodSteps, setMethodSteps] = useState<RecipeDraftMethodStep[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [stepPage, setStepPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const ingredientSuggestionRequestRef = useRef(0);

  const totalPages = Math.max(1, Math.ceil(ingredients.length / ITEMS_PER_PAGE));
  const totalStepPages = Math.max(1, Math.ceil(methodSteps.length / ITEMS_PER_PAGE));
  const stepTitle = stepTitles[step];

  const pagedIngredients = useMemo(() => {
    const start = (page - 1) * ITEMS_PER_PAGE;
    return ingredients.slice(start, start + ITEMS_PER_PAGE);
  }, [ingredients, page]);

  const pagedSteps = useMemo(() => {
    const start = (stepPage - 1) * ITEMS_PER_PAGE;
    return methodSteps.slice(start, start + ITEMS_PER_PAGE);
  }, [methodSteps, stepPage]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  useEffect(() => {
    if (stepPage > totalStepPages) {
      setStepPage(totalStepPages);
    }
  }, [stepPage, totalStepPages]);

  useEffect(() => {
    const query = ingredientName.trim();

    if (query.length < 2) {
      setIngredientSuggestions([]);
      setIsSuggestionMenuOpen(false);
      setIsLoadingSuggestions(false);
      return;
    }

    const requestId = ingredientSuggestionRequestRef.current + 1;
    ingredientSuggestionRequestRef.current = requestId;
    const timeoutId = window.setTimeout(async () => {
      setIsLoadingSuggestions(true);

      try {
        const suggestions = await onSuggestIngredients(query);
        if (ingredientSuggestionRequestRef.current !== requestId) {
          return;
        }
        setIngredientSuggestions(suggestions);
        setIsSuggestionMenuOpen(true);
      } catch {
        if (ingredientSuggestionRequestRef.current !== requestId) {
          return;
        }
        setIngredientSuggestions([]);
        setIsSuggestionMenuOpen(false);
      } finally {
        if (ingredientSuggestionRequestRef.current === requestId) {
          setIsLoadingSuggestions(false);
        }
      }
    }, 200);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [ingredientName, onSuggestIngredients]);

  const handleIngredientNameChange = (value: string) => {
    setIngredientName(value);
    setSelectedIngredientSuggestion((previous) => {
      if (!previous) {
        return null;
      }

      const previousName = normalizeIngredientText(previous.name);
      const nextName = normalizeIngredientText(value);
      return previousName === nextName ? previous : null;
    });
  };

  const handleSelectIngredientSuggestion = (suggestion: IngredientSuggestion) => {
    setIngredientName(suggestion.name);
    setSelectedIngredientSuggestion(suggestion);
    setIngredientSuggestions([]);
    setIsSuggestionMenuOpen(false);
    setError(null);
  };

  const handleNext = () => {
    if (step === 0) {
      if (!name.trim()) {
        setError("Add a recipe name to continue.");
        return;
      }
      setError(null);
      setStep(1);
      return;
    }

    if (step === 1) {
      if (!selectedCategories.length) {
        setError("Select at least one category to continue.");
        return;
      }

      const parsedServings = Number.parseInt(servingsInput, 10);
      if (!Number.isFinite(parsedServings) || parsedServings < 1) {
        setError("Add a whole-number serving count.");
        return;
      }

      setError(null);
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!ingredients.length) {
        setError("Add at least one ingredient before continuing.");
        return;
      }
      setError(null);
      setStep(3);
    }
  };

  const handleBack = () => {
    if (step === 0) {
      return;
    }

    setError(null);
    setStep((prev) => (prev > 0 ? ((prev - 1) as StepKey) : prev));
  };

  const handleAddIngredient = () => {
    const trimmedName = ingredientName.trim();
    const parsedAmount = Number.parseFloat(ingredientAmount);

    if (!trimmedName || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Add an ingredient name and a valid amount.");
      return;
    }

    const selectedName = selectedIngredientSuggestion
      ? normalizeIngredientText(selectedIngredientSuggestion.name)
      : null;
    const nextName = normalizeIngredientText(trimmedName);

    const nextIngredient: IngredientDraft = {
      name: trimmedName,
      amount: parsedAmount,
      unit: ingredientUnit,
      ...(selectedName && selectedName === nextName
        ? { fdcId: selectedIngredientSuggestion?.fdcId }
        : {}),
    };

    const nextPage = Math.ceil((ingredients.length + 1) / ITEMS_PER_PAGE);
    setPage(nextPage);
    setIngredients((prev) => [...prev, nextIngredient]);
    setIngredientName("");
    setSelectedIngredientSuggestion(null);
    setIngredientSuggestions([]);
    setIsSuggestionMenuOpen(false);
    setIngredientAmount("");
    setIngredientUnit(MEASUREMENT_OPTIONS[0].value);
    setError(null);
  };

  const handleAddStep = () => {
    const trimmedTitle = methodStepTitle.trim();
    const trimmedBody = methodStepBody.trim();

    if (!trimmedTitle || !trimmedBody) {
      setError("Add a step title and description before continuing.");
      return;
    }

    const nextPage = Math.ceil((methodSteps.length + 1) / ITEMS_PER_PAGE);
    setStepPage(nextPage);
    setMethodSteps((prev) => [...prev, { title: trimmedTitle, body: trimmedBody }]);
    setMethodStepTitle("");
    setMethodStepBody("");
    setError(null);
  };

  const handleToggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleToggleCategory = (category: RecipeGroupId) => {
    setSelectedCategories((prev) =>
      prev.includes(category)
        ? prev.filter((item) => item !== category)
        : [...prev, category]
    );
  };

  const handleCreate = async () => {
    const trimmedName = name.trim();

    if (!trimmedName) {
      setError("Add a recipe name to continue.");
      setStep(0);
      return;
    }

    if (!ingredients.length) {
      setError("Add at least one ingredient before creating the recipe.");
      setStep(2);
      return;
    }

    if (!selectedCategories.length) {
      setError("Select at least one category before creating the recipe.");
      setStep(1);
      return;
    }

    const parsedServings = Number.parseInt(servingsInput, 10);
    if (!Number.isFinite(parsedServings) || parsedServings < 1) {
      setError("Add a whole-number serving count before creating the recipe.");
      setStep(1);
      return;
    }

    if (!methodSteps.length) {
      setError("Add at least one step with a title and description before creating the recipe.");
      setStep(3);
      return;
    }

    const draft: RecipeDraft = {
      name: trimmedName,
      description,
      tip,
      servings: parsedServings,
      tags: selectedTags,
      ingredients,
      steps: methodSteps,
      categories: selectedCategories,
    };

    setIsSubmitting(true);
    setError(null);

    try {
      await onCreate(draft);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save recipe.";
      setError(message);
      setIsSubmitting(false);
    }
  };

  return (
    <section className="add-recipe-page motion-fade-up">
      <div className="add-recipe-card">
        <div className="add-recipe-header">
          <div className="add-recipe-actions-left">
            <button
              className="add-recipe-close"
              type="button"
              onClick={onCancel}
              aria-label="Exit add recipe"
            >
              <svg className="add-recipe-close-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6l-12 12" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
            {step > 0 && (
              <button
                className="add-recipe-back"
                type="button"
                onClick={handleBack}
                aria-label="Go back"
              >
                <svg className="add-recipe-back-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M15 5l-7 7 7 7"
                    stroke="currentColor"
                    strokeWidth="2"
                    fill="none"
                  />
                </svg>
                Back
              </button>
            )}
          </div>
          <div className="add-recipe-title">
            <p className="ui-section-eyebrow">Add recipe</p>
            <h1 className="add-recipe-heading">{stepTitle}</h1>
          </div>
          <div className="add-recipe-step">Step {step + 1} of 4</div>
        </div>

        {step === 0 && (
          <div className="add-recipe-body">
            <div className="add-recipe-field">
              <label className="add-recipe-field-label" htmlFor="recipe-name">
                Recipe name
              </label>
              <div className="add-recipe-input-row">
                <input
                  id="recipe-name"
                  className="add-recipe-input"
                  type="text"
                  placeholder="Give your recipe a name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleNext();
                    }
                  }}
                />
                <button
                  className="add-recipe-next"
                  type="button"
                  onClick={handleNext}
                  aria-label="Next"
                  disabled={!name.trim()}
                >
                  <svg className="add-recipe-next-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M8 5l8 7-8 7"
                      stroke="currentColor"
                      strokeWidth="2"
                      fill="none"
                    />
                  </svg>
                </button>
              </div>
            </div>
            {error && <p className="add-recipe-error">{error}</p>}
          </div>
        )}

        {step === 1 && (
          <div className="add-recipe-body">
            <div className="add-recipe-field">
              <label className="add-recipe-field-label">Category</label>
              <div className="add-recipe-category-selector">
                {CATEGORY_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`add-recipe-category-option add-recipe-category-option-${option.id} ${
                      selectedCategories.includes(option.id)
                        ? "add-recipe-category-option-selected"
                        : ""
                    }`}
                    onClick={() => handleToggleCategory(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="add-recipe-category-hint">Select all that apply.</p>
            </div>
            <div className="add-recipe-field">
              <label className="add-recipe-field-label" htmlFor="recipe-description">
                Description (optional)
              </label>
              <div className="add-recipe-input-row">
                <textarea
                  id="recipe-description"
                  className="add-recipe-textarea"
                  placeholder="Optional: describe the recipe"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
                <button
                  className="add-recipe-next"
                  type="button"
                  onClick={handleNext}
                  aria-label="Next"
                  disabled={!selectedCategories.length}
                >
                  <svg className="add-recipe-next-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M8 5l8 7-8 7"
                      stroke="currentColor"
                      strokeWidth="2"
                      fill="none"
                    />
                  </svg>
                </button>
              </div>
            </div>
            <div className="add-recipe-tip-servings-row">
              <div className="add-recipe-field add-recipe-tip-field">
                <label className="add-recipe-field-label" htmlFor="recipe-tip">
                  Tip box (optional)
                </label>
                <textarea
                  id="recipe-tip"
                  className="add-recipe-textarea add-recipe-tip-textarea"
                  placeholder="Optional: add a tip that appears above the method"
                  value={tip}
                  onChange={(event) => setTip(event.target.value)}
                />
              </div>
              <div className="add-recipe-field add-recipe-servings-field">
                <label className="add-recipe-field-label" htmlFor="recipe-servings">
                  Servings
                </label>
                <input
                  id="recipe-servings"
                  className="add-recipe-input add-recipe-servings-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="Enter servings"
                  value={servingsInput}
                  onChange={(event) => {
                    const nextValue = event.target.value.replace(/[^\d]/g, "");
                    setServingsInput(nextValue);
                  }}
                />
                <p className="add-recipe-servings-hint">Whole number only</p>
              </div>
            </div>
            {error && <p className="add-recipe-error">{error}</p>}
          </div>
        )}

        {step === 2 && (
          <div className="add-recipe-body">
            <div className="add-recipe-field">
              <label className="add-recipe-field-label" htmlFor="ingredient-name">
                Add ingredients
              </label>
              <div className="add-recipe-ingredient-entry">
                <div className="add-recipe-ingredient-name-field">
                  <input
                    id="ingredient-name"
                    className="add-recipe-input ingredient-name-input"
                    type="text"
                    placeholder="Ingredient"
                    value={ingredientName}
                    onChange={(event) => handleIngredientNameChange(event.target.value)}
                    onFocus={() => {
                      if (ingredientSuggestions.length > 0) {
                        setIsSuggestionMenuOpen(true);
                      }
                    }}
                    onBlur={() => {
                      window.setTimeout(() => {
                        setIsSuggestionMenuOpen(false);
                      }, 120);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        handleAddIngredient();
                      }
                    }}
                  />
                  {isSuggestionMenuOpen && (
                    <div className="add-recipe-ingredient-suggestions-panel" role="listbox">
                      {isLoadingSuggestions ? (
                        <p className="add-recipe-ingredient-suggestion-status">
                          Searching ingredients...
                        </p>
                      ) : ingredientSuggestions.length > 0 ? (
                        <div className="add-recipe-ingredient-suggestion-list">
                          {ingredientSuggestions.map((suggestion) => (
                            <button
                              key={suggestion.fdcId}
                              className="add-recipe-ingredient-suggestion-button"
                              type="button"
                              onMouseDown={(event) => {
                                event.preventDefault();
                              }}
                              onClick={() => handleSelectIngredientSuggestion(suggestion)}
                            >
                              <span className="add-recipe-ingredient-suggestion-name">
                                {suggestion.name}
                              </span>
                              <span className="add-recipe-ingredient-suggestion-meta">
                                {suggestion.nutrientsPer100g.caloriesKcal ?? 0} kcal/100g
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="add-recipe-ingredient-suggestion-status">
                          No USDA matches found for this search.
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <input
                  className="add-recipe-amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.1"
                  placeholder="Amount"
                  value={ingredientAmount}
                  onChange={(event) => setIngredientAmount(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleAddIngredient();
                    }
                  }}
                />
                <select
                  className="add-recipe-select"
                  value={ingredientUnit}
                  onChange={(event) => setIngredientUnit(event.target.value as MeasurementUnit)}
                >
                  {MEASUREMENT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <button
                  className="add-recipe-add-icon-button"
                  type="button"
                  onClick={handleAddIngredient}
                  aria-label="Add ingredient"
                >
                  <span aria-hidden="true">+</span>
                </button>
              </div>
            </div>

            {error && <p className="add-recipe-error">{error}</p>}

            <div className="add-recipe-list-panel">
              {ingredients.length === 0 ? (
                <p className="add-recipe-list-empty">No ingredients added yet.</p>
              ) : (
                pagedIngredients.map((ingredient, index) => (
                  <div
                    key={`${ingredient.name}-${index}`}
                    className="add-recipe-list-item"
                  >
                    <div className="add-recipe-list-name-wrap">
                      <span className="add-recipe-list-name">{ingredient.name}</span>
                      {ingredient.fdcId ? (
                        <span className="add-recipe-linked-badge">USDA linked</span>
                      ) : null}
                    </div>
                    <span className="add-recipe-list-amount">
                      {formatIngredientAmount(ingredient.amount, ingredient.unit)}
                    </span>
                  </div>
                ))
              )}
            </div>

            {totalPages > 1 && (
              <div className="add-recipe-pagination">
                {Array.from({ length: totalPages }, (_, index) => (
                  <button
                    key={`page-${index + 1}`}
                    type="button"
                    className={`add-recipe-pagination-button ${
                      page === index + 1 ? "add-recipe-pagination-button-active" : ""
                    }`}
                    onClick={() => setPage(index + 1)}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            )}

            <div className="add-recipe-next-row">
              <button
                className="add-recipe-next"
                type="button"
                onClick={handleNext}
                aria-label="Next: add steps"
                disabled={!ingredients.length}
              >
                <svg className="add-recipe-next-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M8 5l8 7-8 7"
                    stroke="currentColor"
                    strokeWidth="2"
                    fill="none"
                  />
                </svg>
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="add-recipe-body">
            <div className="add-recipe-field">
              <label className="add-recipe-field-label" htmlFor="method-step-title">
                Add method steps
              </label>
              <div className="add-recipe-method-entry">
                <div className="add-recipe-method-entry-fields">
                  <input
                    id="method-step-title"
                    className="add-recipe-input method-step-title-input"
                    type="text"
                    placeholder="Step title (for example, Simmer and reduce)"
                    value={methodStepTitle}
                    onChange={(event) => setMethodStepTitle(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        handleAddStep();
                      }
                    }}
                  />
                  <textarea
                    id="method-step-body"
                    className="add-recipe-textarea method-step-body-input"
                    placeholder="Describe exactly how to complete this step"
                    value={methodStepBody}
                    onChange={(event) => setMethodStepBody(event.target.value)}
                  />
                </div>
                <button
                  className="add-recipe-add-icon-button"
                  type="button"
                  onClick={handleAddStep}
                  aria-label="Add step"
                >
                  <span aria-hidden="true">+</span>
                </button>
              </div>
            </div>

            {error && <p className="add-recipe-error">{error}</p>}

            <div className="add-recipe-list-panel">
              {methodSteps.length === 0 ? (
                <p className="add-recipe-list-empty">No steps added yet.</p>
              ) : (
                <ol
                  className="add-recipe-method-list"
                  start={(stepPage - 1) * ITEMS_PER_PAGE + 1}
                >
                  {pagedSteps.map((method, index) => (
                    <li
                      key={`${method.title}-${method.body}-${index}`}
                      className="add-recipe-method-list-item"
                    >
                      <p className="add-recipe-method-list-item-title">
                        Step {(stepPage - 1) * ITEMS_PER_PAGE + index + 1}: {method.title}
                      </p>
                      <p className="add-recipe-method-list-item-body">{method.body}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {totalStepPages > 1 && (
              <div className="add-recipe-pagination">
                {Array.from({ length: totalStepPages }, (_, index) => (
                  <button
                    key={`step-page-${index + 1}`}
                    type="button"
                    className={`add-recipe-pagination-button ${
                      stepPage === index + 1 ? "add-recipe-pagination-button-active" : ""
                    }`}
                    onClick={() => setStepPage(index + 1)}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            )}

            <div className="add-recipe-footer">
              <div className="add-recipe-tag-group">
                <p className="add-recipe-tag-label">Tags</p>
                <div className="add-recipe-tag-selector">
                  {availableTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className={`add-recipe-tag-option ${
                        selectedTags.includes(tag) ? "add-recipe-tag-option-selected" : ""
                      }`}
                      onClick={() => handleToggleTag(tag)}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
              <button
                className="add-recipe-submit-button"
                type="button"
                onClick={handleCreate}
                disabled={isSubmitting || !methodSteps.length}
              >
                {isSubmitting && <span className="spinner" aria-hidden="true" />}
                {isSubmitting ? "Creating..." : "Create recipe"}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
