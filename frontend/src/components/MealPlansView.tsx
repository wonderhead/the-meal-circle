import { useEffect, useMemo, useRef, useState } from "react";
import {
  dedupePantryStaples,
  formatGroceryListForClipboard,
  normalizePantryStaple,
} from "../features/mealPlans/groceryListFormatting";
import { buildTemplatePrefill } from "../features/mealPlans/templateMatching";
import type {
  AuthUser,
  MealPlan,
  MealPlanDay,
  MealPlanEntry,
  MealPlanGroceryList,
  MealPlanSlot,
  MealPlanTemplate,
  Recipe,
} from "../types/recipe";

type MealPlansViewProps = {
  currentUser: AuthUser | null;
  recipes: Recipe[];
  publicPlans: MealPlan[];
  myPlans: MealPlan[];
  nextPublicCursor: string | null;
  nextMyCursor: string | null;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  onCreatePlan: (payload: {
    title: string;
    description: string;
    weekStartDate: string;
    entries: MealPlanEntry[];
  }) => Promise<void>;
  onPublishPlan: (planId: string) => Promise<void>;
  onUnpublishPlan: (planId: string) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
  onLoadMorePublic: () => Promise<void>;
  onLoadMoreMine: () => Promise<void>;
  pantryStaples: string[];
  pantryUpdatedAt: string | null;
  isPantryLoading: boolean;
  isPantrySaving: boolean;
  pantryError: string | null;
  onSavePantryProfile: (staples: string[]) => Promise<unknown>;
  templates: MealPlanTemplate[];
  isTemplatesLoading: boolean;
  templatesError: string | null;
  groceryListsByPlanId: Record<string, MealPlanGroceryList | undefined>;
  groceryLoadingByPlanId: Record<string, boolean | undefined>;
  groceryErrorsByPlanId: Record<string, string | undefined>;
  onLoadGroceryList: (planId: string, excludePantry: boolean) => Promise<void>;
  onSuggestPantryStaples: (query: string) => Promise<string[]>;
  onRequireAuth: () => void;
};

const DAY_OPTIONS: Array<{ value: MealPlanDay; label: string }> = [
  { value: "monday", label: "Monday" },
  { value: "tuesday", label: "Tuesday" },
  { value: "wednesday", label: "Wednesday" },
  { value: "thursday", label: "Thursday" },
  { value: "friday", label: "Friday" },
  { value: "saturday", label: "Saturday" },
  { value: "sunday", label: "Sunday" },
];

const SLOT_OPTIONS: Array<{ value: MealPlanSlot; label: string }> = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

const toWeekStartDefault = () => {
  const now = new Date();
  const day = now.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  const monday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset)
  );
  const iso = monday.toISOString();
  return iso.slice(0, 10);
};

const formatPlanDate = (value: string) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const formatDateTime = (value: string) => {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

const labelForDay = (value: MealPlanDay) =>
  DAY_OPTIONS.find((option) => option.value === value)?.label ?? value;

const labelForSlot = (value: MealPlanSlot) =>
  SLOT_OPTIONS.find((option) => option.value === value)?.label ?? value;

const PANTRY_SUGGESTION_MIN_LENGTH = 2;
const PANTRY_SUGGESTION_DEBOUNCE_MS = 200;

export default function MealPlansView({
  currentUser,
  recipes,
  publicPlans,
  myPlans,
  nextPublicCursor,
  nextMyCursor,
  isLoading,
  isMutating,
  error,
  onCreatePlan,
  onPublishPlan,
  onUnpublishPlan,
  onDeletePlan,
  onLoadMorePublic,
  onLoadMoreMine,
  pantryStaples,
  pantryUpdatedAt,
  isPantryLoading,
  isPantrySaving,
  pantryError,
  onSavePantryProfile,
  templates,
  isTemplatesLoading,
  templatesError,
  groceryListsByPlanId,
  groceryLoadingByPlanId,
  groceryErrorsByPlanId,
  onLoadGroceryList,
  onSuggestPantryStaples,
  onRequireAuth,
}: MealPlansViewProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [weekStartDate, setWeekStartDate] = useState(toWeekStartDefault);
  const [entries, setEntries] = useState<MealPlanEntry[]>([]);
  const [selectedDay, setSelectedDay] = useState<MealPlanDay>("monday");
  const [selectedSlot, setSelectedSlot] = useState<MealPlanSlot>("dinner");
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [templateMissingSlots, setTemplateMissingSlots] = useState<MealPlanTemplate["slots"]>(
    []
  );
  const [pantryDraft, setPantryDraft] = useState<string[]>([]);
  const [pantryInput, setPantryInput] = useState("");
  const [pantrySuggestions, setPantrySuggestions] = useState<string[]>([]);
  const [isPantrySuggestionListOpen, setIsPantrySuggestionListOpen] = useState(false);
  const [isPantrySuggestionsLoading, setIsPantrySuggestionsLoading] = useState(false);
  const [pantryDraftError, setPantryDraftError] = useState<string | null>(null);
  const [pantrySaveNotice, setPantrySaveNotice] = useState<string | null>(null);
  const [excludePantryByPlanId, setExcludePantryByPlanId] = useState<
    Record<string, boolean | undefined>
  >({});
  const [copyStatusByPlanId, setCopyStatusByPlanId] = useState<
    Record<string, string | undefined>
  >({});
  const pantrySuggestionRequestRef = useRef(0);

  const recipesById = useMemo(
    () => new Map(recipes.map((recipe) => [recipe.id, recipe])),
    [recipes]
  );

  const ownRecipes = useMemo(
    () => recipes.filter((recipe) => recipe.authorUserId === currentUser?.id),
    [recipes, currentUser?.id]
  );

  useEffect(() => {
    setPantryDraft(pantryStaples);
  }, [pantryStaples]);

  useEffect(() => {
    if (!currentUser) {
      setPantrySuggestions([]);
      setIsPantrySuggestionListOpen(false);
      setIsPantrySuggestionsLoading(false);
      return;
    }

    const query = pantryInput.trim();
    if (query.length < PANTRY_SUGGESTION_MIN_LENGTH) {
      setPantrySuggestions([]);
      setIsPantrySuggestionListOpen(false);
      setIsPantrySuggestionsLoading(false);
      return;
    }

    const requestId = pantrySuggestionRequestRef.current + 1;
    pantrySuggestionRequestRef.current = requestId;
    const timeoutId = window.setTimeout(async () => {
      setIsPantrySuggestionsLoading(true);

      try {
        const suggestions = await onSuggestPantryStaples(query);
        if (pantrySuggestionRequestRef.current !== requestId) {
          return;
        }

        const dedupedSuggestions = Array.from(
          new Set(
            suggestions
              .map((suggestion) => normalizePantryStaple(suggestion))
              .filter(
                (suggestion) =>
                  suggestion.length > 0 && !pantryDraft.includes(suggestion)
              )
          )
        ).slice(0, 6);

        setPantrySuggestions(dedupedSuggestions);
        setIsPantrySuggestionListOpen(true);
      } catch {
        if (pantrySuggestionRequestRef.current !== requestId) {
          return;
        }
        setPantrySuggestions([]);
        setIsPantrySuggestionListOpen(false);
      } finally {
        if (pantrySuggestionRequestRef.current === requestId) {
          setIsPantrySuggestionsLoading(false);
        }
      }
    }, PANTRY_SUGGESTION_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [currentUser, onSuggestPantryStaples, pantryDraft, pantryInput]);

  const handleAddEntry = () => {
    if (!selectedRecipeId) {
      setCreateError("Choose a recipe for this meal slot.");
      return;
    }

    setEntries((previous) => [
      ...previous,
      {
        day: selectedDay,
        mealSlot: selectedSlot,
        recipeId: selectedRecipeId,
      },
    ]);
    setSelectedRecipeId("");
    setCreateError(null);
  };

  const handleCreatePlan = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setCreateError("Add a title for your meal plan.");
      return;
    }

    if (!entries.length) {
      setCreateError("Add at least one meal entry.");
      return;
    }

    if (!weekStartDate) {
      setCreateError("Choose a week start date.");
      return;
    }

    setCreateError(null);

    try {
      await onCreatePlan({
        title: trimmedTitle,
        description: description.trim(),
        weekStartDate,
        entries,
      });

      setTitle("");
      setDescription("");
      setEntries([]);
      setWeekStartDate(toWeekStartDefault());
      setTemplateMissingSlots([]);
    } catch (createPlanError) {
      const message =
        createPlanError instanceof Error ? createPlanError.message : "Failed to create plan.";
      setCreateError(message);
    }
  };

  const addPantryStapleValue = (inputValue: string) => {
    const normalized = normalizePantryStaple(inputValue);
    if (!normalized) {
      setPantryDraftError("Enter a pantry staple before adding.");
      return false;
    }

    if (pantryDraft.includes(normalized)) {
      setPantryDraftError("That pantry staple is already added.");
      return false;
    }

    setPantryDraft((previous) => [...previous, normalized]);
    setPantryInput("");
    setPantrySuggestions([]);
    setIsPantrySuggestionListOpen(false);
    setPantryDraftError(null);
    setPantrySaveNotice(null);
    return true;
  };

  const handleAddPantryStaple = () => {
    addPantryStapleValue(pantryInput);
  };

  const handleSavePantry = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const dedupedStaples = dedupePantryStaples(pantryDraft);
    setPantryDraft(dedupedStaples);
    setPantryDraftError(null);
    setPantrySaveNotice(null);

    try {
      await onSavePantryProfile(dedupedStaples);
      setPantrySaveNotice("Pantry staples saved.");
    } catch {
      // The hook surfaces API error state via pantryError.
    }
  };

  const handleApplyTemplate = (template: MealPlanTemplate) => {
    const result = buildTemplatePrefill(template, ownRecipes);

    setTitle(template.name);
    setDescription(template.description);
    setEntries(result.entries);
    setTemplateMissingSlots(result.missingSlots);
    setCreateError(
      result.entries.length > 0
        ? null
        : "No matching owned recipes were found for this template."
    );
  };

  const handleGenerateGroceryList = async (planId: string) => {
    const excludePantry = excludePantryByPlanId[planId] ?? true;
    try {
      await onLoadGroceryList(planId, excludePantry);
    } catch {
      // Error state is surfaced by groceryErrorsByPlanId.
    }
  };

  const handleCopyGroceryList = async (planId: string) => {
    const groceryList = groceryListsByPlanId[planId];
    if (!groceryList) {
      return;
    }

    const clipboardText = formatGroceryListForClipboard(groceryList);
    if (!clipboardText) {
      setCopyStatusByPlanId((previous) => ({
        ...previous,
        [planId]: "No grocery-list content available to copy.",
      }));
      return;
    }

    if (!navigator?.clipboard?.writeText) {
      setCopyStatusByPlanId((previous) => ({
        ...previous,
        [planId]: "Clipboard is unavailable in this browser.",
      }));
      return;
    }

    try {
      await navigator.clipboard.writeText(clipboardText);
      setCopyStatusByPlanId((previous) => ({
        ...previous,
        [planId]: "Copied grocery list.",
      }));
    } catch {
      setCopyStatusByPlanId((previous) => ({
        ...previous,
        [planId]: "Unable to copy grocery list.",
      }));
    }
  };

  return (
    <section className="meal-plans-view motion-fade-up">
      <div className="meal-plans-intro-card">
        <h1 className="meal-plans-title">Meal Plans</h1>
        <p className="meal-plans-subtitle">
          Build weekly plans from your own recipes, apply one-click templates, and generate grocery
          lists in one flow.
        </p>
      </div>

      <div className="meal-plans-pantry-card meal-plans-section-card">
        <h2 className="meal-plans-card-title">Pantry profile</h2>
        {!currentUser ? (
          <div className="meal-plans-auth-box">
            <p className="meal-plans-auth-text">
              Log in to save pantry staples and filter grocery lists automatically.
            </p>
            <button className="meal-plans-auth-button" type="button" onClick={onRequireAuth}>
              Log in for pantry
            </button>
          </div>
        ) : (
          <div className="meal-plans-pantry-content">
            <p className="meal-plans-pantry-description">
              Add staples you usually keep at home. Grocery lists can exclude these items.
            </p>

            <div className="meal-plans-pantry-input-row">
              <input
                id="meal-plan-pantry-input"
                className="meal-plans-input meal-plans-pantry-input"
                type="text"
                value={pantryInput}
                placeholder="olive oil"
                onChange={(event) => {
                  setPantryInput(event.target.value);
                  setPantryDraftError(null);
                  setPantrySaveNotice(null);
                }}
                onFocus={() => {
                  if (pantrySuggestions.length > 0) {
                    setIsPantrySuggestionListOpen(true);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleAddPantryStaple();
                  }
                }}
              />
              <button
                className="meal-plans-inline-button"
                type="button"
                onClick={handleAddPantryStaple}
              >
                Add staple
              </button>
            </div>

            {(isPantrySuggestionsLoading || isPantrySuggestionListOpen) && (
              <div className="meal-plans-pantry-suggestion-box">
                {isPantrySuggestionsLoading ? (
                  <p className="meal-plans-loading">Loading pantry suggestions...</p>
                ) : pantrySuggestions.length > 0 ? (
                  <ul className="meal-plans-pantry-suggestion-list">
                    {pantrySuggestions.map((suggestion) => (
                      <li
                        key={suggestion}
                        className="meal-plans-pantry-suggestion-item"
                      >
                        <button
                          className="meal-plans-pantry-suggestion-button"
                          type="button"
                          onMouseDown={(event) => {
                            event.preventDefault();
                          }}
                          onClick={() => {
                            addPantryStapleValue(suggestion);
                          }}
                        >
                          {suggestion}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="meal-plans-empty-text">
                    No pantry suggestions found for "{pantryInput.trim()}".
                  </p>
                )}
              </div>
            )}

            {pantryDraft.length > 0 ? (
              <ul className="meal-plans-pantry-chip-list">
                {pantryDraft.map((staple) => (
                  <li key={staple} className="meal-plans-pantry-chip-item">
                    <span className="meal-plans-pantry-chip-label">{staple}</span>
                    <button
                      className="meal-plans-pantry-chip-remove"
                      type="button"
                      aria-label={`Remove ${staple}`}
                      onClick={() => {
                        setPantryDraft((previous) =>
                          previous.filter((candidate) => candidate !== staple)
                        );
                        setPantryDraftError(null);
                        setPantrySaveNotice(null);
                      }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="meal-plans-empty-text">No pantry staples saved yet.</p>
            )}

            {pantryUpdatedAt && (
              <p className="meal-plans-pantry-meta">Last updated: {formatDateTime(pantryUpdatedAt)}</p>
            )}

            {isPantryLoading && <p className="meal-plans-loading">Loading pantry profile...</p>}
            {pantryDraftError && <p className="meal-plans-error">{pantryDraftError}</p>}
            {pantryError && <p className="meal-plans-error">{pantryError}</p>}
            {pantrySaveNotice && <p className="meal-plans-success">{pantrySaveNotice}</p>}

            <button
              className="meal-plans-create-submit"
              type="button"
              onClick={() => {
                void handleSavePantry();
              }}
              disabled={isPantrySaving}
            >
              Save pantry staples
            </button>
          </div>
        )}
      </div>

      <div className="meal-plans-template-card meal-plans-section-card">
        <h2 className="meal-plans-card-title">One-click templates</h2>
        <p className="meal-plans-template-description">
          Prefill your plan editor from curated and community-inspired weekly patterns.
        </p>

        {isTemplatesLoading ? (
          <p className="meal-plans-loading">Loading templates...</p>
        ) : templates.length === 0 ? (
          <p className="meal-plans-empty-text">No templates are available yet.</p>
        ) : (
          <div className="meal-plans-template-list">
            {templates.map((template) => (
              <article key={template.id} className="meal-plans-template-item">
                <div className="meal-plans-template-header">
                  <h3 className="meal-plans-template-title">{template.name}</h3>
                  <span
                    className={`meal-plans-template-source meal-plans-template-source-${template.source}`}
                  >
                    {template.source}
                  </span>
                </div>
                <p className="meal-plans-template-text">{template.description}</p>
                <p className="meal-plans-template-meta">{template.slots.length} slots</p>
                <button
                  className="meal-plans-inline-button"
                  type="button"
                  onClick={() => handleApplyTemplate(template)}
                >
                  Use template
                </button>
              </article>
            ))}
          </div>
        )}

        {templatesError && <p className="meal-plans-error">{templatesError}</p>}
        {templateMissingSlots.length > 0 && (
          <div className="meal-plans-template-warning">
            <p className="meal-plans-template-warning-text">
              Template applied with {templateMissingSlots.length} slot
              {templateMissingSlots.length === 1 ? "" : "s"} still empty. Add recipes manually for
              these slots:
            </p>
            <ul className="meal-plans-template-missing-list">
              {templateMissingSlots.map((slot, index) => (
                <li
                  key={`${slot.day}-${slot.mealSlot}-${slot.groupHint}-${index}`}
                  className="meal-plans-template-missing-item"
                >
                  {labelForDay(slot.day)} · {labelForSlot(slot.mealSlot)} ({slot.groupHint})
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="meal-plans-create-card">
        <h2 className="meal-plans-card-title">Create a plan</h2>
        {!currentUser ? (
          <div className="meal-plans-auth-box">
            <p className="meal-plans-auth-text">Log in to build and publish meal plans.</p>
            <button className="meal-plans-auth-button" type="button" onClick={onRequireAuth}>
              Log in to create
            </button>
          </div>
        ) : ownRecipes.length === 0 ? (
          <p className="meal-plans-empty-text">Create recipes first, then add them to meal plans.</p>
        ) : (
          <div className="meal-plans-create-form">
            <label className="meal-plans-field" htmlFor="meal-plan-title">
              <span className="meal-plans-label">Title</span>
              <input
                id="meal-plan-title"
                className="meal-plans-input"
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Weeknight protein focus"
              />
            </label>

            <label className="meal-plans-field" htmlFor="meal-plan-description">
              <span className="meal-plans-label">Description</span>
              <textarea
                id="meal-plan-description"
                className="meal-plans-textarea"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Goal for this week"
              />
            </label>

            <label className="meal-plans-field" htmlFor="meal-plan-week-start">
              <span className="meal-plans-label">Week start</span>
              <input
                id="meal-plan-week-start"
                className="meal-plans-input"
                type="date"
                value={weekStartDate}
                onChange={(event) => setWeekStartDate(event.target.value)}
              />
            </label>

            <div className="meal-plans-entry-editor">
              <label className="meal-plans-field" htmlFor="meal-plan-day">
                <span className="meal-plans-label">Day</span>
                <select
                  id="meal-plan-day"
                  className="meal-plans-select"
                  value={selectedDay}
                  onChange={(event) => setSelectedDay(event.target.value as MealPlanDay)}
                >
                  {DAY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="meal-plans-field" htmlFor="meal-plan-slot">
                <span className="meal-plans-label">Meal slot</span>
                <select
                  id="meal-plan-slot"
                  className="meal-plans-select"
                  value={selectedSlot}
                  onChange={(event) => setSelectedSlot(event.target.value as MealPlanSlot)}
                >
                  {SLOT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="meal-plans-field" htmlFor="meal-plan-recipe">
                <span className="meal-plans-label">Recipe</span>
                <select
                  id="meal-plan-recipe"
                  className="meal-plans-select"
                  value={selectedRecipeId}
                  onChange={(event) => setSelectedRecipeId(event.target.value)}
                >
                  <option value="">Select a recipe</option>
                  {ownRecipes.map((recipe) => (
                    <option key={recipe.id} value={recipe.id}>
                      {recipe.name}
                    </option>
                  ))}
                </select>
              </label>

              <button className="meal-plans-add-entry" type="button" onClick={handleAddEntry}>
                Add entry
              </button>
            </div>

            {entries.length > 0 && (
              <ul className="meal-plans-entry-list">
                {entries.map((entry, index) => (
                  <li
                    key={`${entry.day}-${entry.mealSlot}-${entry.recipeId}-${index}`}
                    className="meal-plans-entry-item"
                  >
                    <span className="meal-plans-entry-label">
                      {labelForDay(entry.day)} · {labelForSlot(entry.mealSlot)}
                    </span>
                    <span className="meal-plans-entry-recipe">
                      {recipesById.get(entry.recipeId)?.name ?? "Unknown recipe"}
                    </span>
                    <button
                      className="meal-plans-entry-remove"
                      type="button"
                      onClick={() => {
                        setEntries((previous) =>
                          previous.filter((_, itemIndex) => itemIndex !== index)
                        );
                      }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {createError && <p className="meal-plans-error">{createError}</p>}

            <button
              className="meal-plans-create-submit"
              type="button"
              onClick={() => {
                void handleCreatePlan();
              }}
              disabled={isMutating}
            >
              Create meal plan
            </button>
          </div>
        )}
      </div>

      {currentUser && (
        <div className="meal-plans-section-card">
          <div className="meal-plans-section-header">
            <h2 className="meal-plans-card-title">My plans</h2>
          </div>
          {myPlans.length === 0 ? (
            <p className="meal-plans-empty-text">You have not created any meal plans yet.</p>
          ) : (
            <div className="meal-plans-card-list">
              {myPlans.map((plan) => {
                const excludePantry = excludePantryByPlanId[plan.id] ?? true;
                const groceryList = groceryListsByPlanId[plan.id];
                const isGroceryLoading = groceryLoadingByPlanId[plan.id] ?? false;
                const groceryError = groceryErrorsByPlanId[plan.id];
                const copyStatus = copyStatusByPlanId[plan.id];

                return (
                  <article key={plan.id} className="meal-plans-plan-card">
                    <div className="meal-plans-plan-header">
                      <h3 className="meal-plans-plan-title">{plan.title}</h3>
                      <span className="meal-plans-plan-visibility">{plan.visibility}</span>
                    </div>
                    <p className="meal-plans-plan-meta">
                      Week of {formatPlanDate(plan.weekStartDate)} · {plan.entries.length} entries
                    </p>
                    {plan.description && (
                      <p className="meal-plans-plan-description">{plan.description}</p>
                    )}
                    <div className="meal-plans-plan-actions">
                      {plan.visibility === "public" ? (
                        <button
                          className="meal-plans-inline-button"
                          type="button"
                          disabled={isMutating}
                          onClick={() => {
                            void onUnpublishPlan(plan.id);
                          }}
                        >
                          Unpublish
                        </button>
                      ) : (
                        <button
                          className="meal-plans-inline-button"
                          type="button"
                          disabled={isMutating}
                          onClick={() => {
                            void onPublishPlan(plan.id);
                          }}
                        >
                          Publish
                        </button>
                      )}
                      <button
                        className="meal-plans-inline-button meal-plans-inline-button-danger"
                        type="button"
                        disabled={isMutating}
                        onClick={() => {
                          void onDeletePlan(plan.id);
                        }}
                      >
                        Delete
                      </button>
                    </div>

                    <div className="meal-plans-grocery-panel">
                      <div className="meal-plans-grocery-header">
                        <h4 className="meal-plans-grocery-title">Auto grocery list</h4>
                        <button
                          className="meal-plans-inline-button"
                          type="button"
                          disabled={isGroceryLoading}
                          onClick={() => {
                            void handleGenerateGroceryList(plan.id);
                          }}
                        >
                          {isGroceryLoading ? "Generating..." : "Generate list"}
                        </button>
                      </div>

                      <label
                        className="meal-plans-grocery-toggle"
                        htmlFor={`meal-plan-exclude-pantry-${plan.id}`}
                      >
                        <input
                          id={`meal-plan-exclude-pantry-${plan.id}`}
                          className="meal-plans-grocery-checkbox"
                          type="checkbox"
                          checked={excludePantry}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setExcludePantryByPlanId((previous) => ({
                              ...previous,
                              [plan.id]: checked,
                            }));
                          }}
                        />
                        Exclude pantry staples
                      </label>

                      {groceryError && <p className="meal-plans-error">{groceryError}</p>}

                      {groceryList && (
                        <div className="meal-plans-grocery-content">
                          <div className="meal-plans-grocery-copy-row">
                            <p className="meal-plans-grocery-summary">
                              {groceryList.summary.totalItems} items from{" "}
                              {groceryList.summary.totalSourceItems} recipe lines
                            </p>
                            <button
                              className="meal-plans-inline-button"
                              type="button"
                              onClick={() => {
                                void handleCopyGroceryList(plan.id);
                              }}
                            >
                              Copy list
                            </button>
                          </div>

                          {groceryList.excludedPantryItems.length > 0 && (
                            <p className="meal-plans-grocery-excluded">
                              Excluded pantry staples: {groceryList.excludedPantryItems.join(", ")}
                            </p>
                          )}

                          <div className="meal-plans-grocery-sections">
                            {groceryList.sections.map((section) => (
                              <div key={`${plan.id}-${section.title}`} className="meal-plans-grocery-section">
                                <p className="meal-plans-grocery-section-title">{section.title}</p>
                                <ul className="meal-plans-grocery-list">
                                  {section.items.map((item, index) => (
                                    <li
                                      key={`${section.title}-${item.name}-${item.unit ?? "raw"}-${index}`}
                                      className="meal-plans-grocery-item"
                                    >
                                      <span className="meal-plans-grocery-item-name">{item.name}</span>
                                      <span className="meal-plans-grocery-item-amount">
                                        {item.amount}
                                        {item.sourceCount > 1 ? ` (x${item.sourceCount})` : ""}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                          {copyStatus && <p className="meal-plans-loading">{copyStatus}</p>}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {nextMyCursor && (
            <button
              className="meal-plans-load-more"
              type="button"
              onClick={() => {
                void onLoadMoreMine();
              }}
              disabled={isMutating}
            >
              Load more of my plans
            </button>
          )}
        </div>
      )}

      <div className="meal-plans-section-card">
        <div className="meal-plans-section-header">
          <h2 className="meal-plans-card-title">Public plans</h2>
        </div>
        {publicPlans.length === 0 ? (
          <p className="meal-plans-empty-text">No public plans have been shared yet.</p>
        ) : (
          <div className="meal-plans-card-list">
            {publicPlans.map((plan) => (
              <article key={plan.id} className="meal-plans-plan-card">
                <div className="meal-plans-plan-header">
                  <h3 className="meal-plans-plan-title">{plan.title}</h3>
                  <span className="meal-plans-plan-owner">By {plan.ownerDisplayName}</span>
                </div>
                <p className="meal-plans-plan-meta">
                  Week of {formatPlanDate(plan.weekStartDate)} · {plan.entries.length} entries
                </p>
                {plan.description && <p className="meal-plans-plan-description">{plan.description}</p>}
                <ul className="meal-plans-public-entry-list">
                  {plan.entries.slice(0, 6).map((entry, index) => (
                    <li
                      key={`${entry.day}-${entry.mealSlot}-${entry.recipeId}-${index}`}
                      className="meal-plans-public-entry-item"
                    >
                      <span className="meal-plans-entry-label">
                        {labelForDay(entry.day)} · {labelForSlot(entry.mealSlot)}
                      </span>
                      <span className="meal-plans-entry-recipe">
                        {recipesById.get(entry.recipeId)?.name ?? "Recipe unavailable"}
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        )}
        {nextPublicCursor && (
          <button
            className="meal-plans-load-more"
            type="button"
            onClick={() => {
              void onLoadMorePublic();
            }}
            disabled={isMutating}
          >
            Load more public plans
          </button>
        )}
      </div>

      {(isLoading || isMutating) && <p className="meal-plans-loading">Syncing meal plans...</p>}
      {error && <p className="meal-plans-error">{error}</p>}
    </section>
  );
}
