import type { ReactNode } from "react";
import type { NutritionFacts, Recipe, RecipeDetail as RecipeDetailType } from "../types/recipe";
import { formatNutritionValue } from "../utils/recipe";

type TabKey = "components" | "shopping" | "nutrition";

type RecipeDetailProps = {
  recipe: Recipe;
  detail: RecipeDetailType;
  headerTags: string[];
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  servingsInput: string;
  onServingsInputChange: (value: string) => void;
  hasSplitServings: boolean;
  displayedNutrition: NutritionFacts | null;
  onBack: () => void;
  onTagSelect: (tag: string) => void;
  communitySection?: ReactNode;
};

export default function RecipeDetail({
  recipe,
  detail,
  headerTags,
  activeTab,
  onTabChange,
  servingsInput,
  onServingsInputChange,
  hasSplitServings,
  displayedNutrition,
  onBack,
  onTagSelect,
  communitySection,
}: RecipeDetailProps) {
  const ratingSummary =
    typeof recipe.ratingAverage === "number" && recipe.ratingCount
      ? `${recipe.ratingAverage.toFixed(1)} (${recipe.ratingCount})`
      : "No ratings";

  return (
    <section className="recipe-detail-section">
      <button className="recipe-detail-back-button" type="button" onClick={onBack}>
        Back to recipes
      </button>

      <div className="recipe-detail-hero-card motion-fade-up">
        <div className="recipe-detail-summary">
          <p className="ui-section-eyebrow">Featured recipe</p>
          <h1 className="recipe-detail-title">{recipe.name}</h1>
          {detail.subtitle && <p className="recipe-detail-subtitle">{detail.subtitle}</p>}
          {detail.summary && <p className="recipe-detail-description">{detail.summary}</p>}
          <div className="recipe-detail-meta-row">
            <span className="recipe-detail-meta-item">{detail.servings}</span>
            <span className="ui-separator-dot" aria-hidden="true" />
            <span className="recipe-detail-meta-item">{recipe.time}</span>
            <span className="ui-separator-dot" aria-hidden="true" />
            <span className="recipe-detail-meta-item">{ratingSummary}</span>
            <span className="ui-separator-dot" aria-hidden="true" />
            <span className="recipe-detail-meta-item">{recipe.commentCount ?? 0} comments</span>
          </div>
          {headerTags.length > 0 && (
            <div className="recipe-detail-tag-row">
              {headerTags.map((tag) => (
                <button
                  key={tag}
                  className="recipe-detail-tag-button"
                  type="button"
                  onClick={() => onTagSelect(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
          <div className="recipe-detail-action-row">
            <button className="recipe-detail-primary-cta">Let&apos;s cook</button>
            <button className="recipe-detail-secondary-cta">Save for later</button>
          </div>
          <div className="recipe-detail-credit-row">
            <span className="recipe-detail-credit-avatar" aria-hidden="true" />
            <span className="recipe-detail-credit-item">By {detail.creator}</span>
            <span className="ui-separator-dot" aria-hidden="true" />
            <span className="recipe-detail-credit-item">{detail.photo}</span>
          </div>
        </div>
        <div className="recipe-detail-image-frame">
          <img className="recipe-detail-image-photo" src={recipe.image} alt={recipe.name} />
        </div>
      </div>

      <div className="recipe-detail-layout">
        <aside className="recipe-detail-side-panel motion-fade-up">
          <div className="recipe-detail-ingredient-panel">
            <div className="recipe-detail-ingredient-header">
              <h2 className="recipe-detail-ingredient-title">Ingredients</h2>
              <span className="recipe-detail-ingredient-badge">Discover the aroma profile</span>
            </div>
            <div className="recipe-detail-tab-list" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "components"}
                className={`recipe-detail-tab-button ${
                  activeTab === "components" ? "recipe-detail-tab-button-active" : ""
                }`}
                onClick={() => onTabChange("components")}
              >
                Component view
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "shopping"}
                className={`recipe-detail-tab-button ${
                  activeTab === "shopping" ? "recipe-detail-tab-button-active" : ""
                }`}
                onClick={() => onTabChange("shopping")}
              >
                Shopping view
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "nutrition"}
                className={`recipe-detail-tab-button ${
                  activeTab === "nutrition" ? "recipe-detail-tab-button-active" : ""
                }`}
                onClick={() => onTabChange("nutrition")}
              >
                Nutrition facts
              </button>
            </div>

            {activeTab === "components" && (
              <div className="recipe-detail-tab-panel" role="tabpanel">
                {detail.components.map((section) => (
                  <div key={section.title} className="recipe-detail-component-section">
                    <h4 className="recipe-detail-component-title">{section.title}</h4>
                    <div className="recipe-detail-ingredient-list">
                      {section.items.map((item) => (
                        <div key={item.name} className="recipe-detail-ingredient-item">
                          <div className="recipe-detail-ingredient-info">
                            <p className="recipe-detail-ingredient-name">{item.name}</p>
                            {item.tags && (
                              <div className="recipe-detail-ingredient-tags">
                                {item.tags.map((tag) => (
                                  <span key={tag} className="recipe-detail-ingredient-tag">
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                            {item.note && <p className="recipe-detail-ingredient-note">{item.note}</p>}
                          </div>
                          <div className="recipe-detail-ingredient-amount">{item.amount}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "shopping" && (
              <div className="recipe-detail-tab-panel" role="tabpanel">
                {detail.shopping.map((section) => (
                  <div key={section.title} className="recipe-detail-component-section">
                    <h4 className="recipe-detail-component-title">{section.title}</h4>
                    <div className="recipe-detail-shopping-list">
                      {section.items.map((item) => (
                        <div key={item.name} className="recipe-detail-shopping-item">
                          <span className="recipe-detail-shopping-item-name">{item.name}</span>
                          <span className="recipe-detail-ingredient-amount">{item.amount}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "nutrition" && (
              <div className="recipe-detail-tab-panel" role="tabpanel">
                <div className="recipe-detail-nutrition-card">
                  <div className="recipe-detail-nutrition-header">
                    <div className="recipe-detail-nutrition-heading">
                      <h4 className="recipe-detail-nutrition-title">Nutritional information</h4>
                      <p className="recipe-detail-nutrition-caption">
                        {hasSplitServings ? "Per serving" : "Entire recipe"}
                      </p>
                    </div>
                  </div>
                  <div className="recipe-detail-nutrition-list">
                    <div className="recipe-detail-nutrition-row">
                      <span className="recipe-detail-nutrition-label">Calories</span>
                      <strong className="recipe-detail-nutrition-value">
                        {formatNutritionValue(
                          displayedNutrition?.calories ?? detail.nutrition.calories
                        )}
                      </strong>
                    </div>
                    <div className="recipe-detail-nutrition-row">
                      <span className="recipe-detail-nutrition-label">Carbohydrate</span>
                      <strong className="recipe-detail-nutrition-value">
                        {formatNutritionValue(displayedNutrition?.carbs ?? detail.nutrition.carbs)}
                        g
                      </strong>
                    </div>
                    <div className="recipe-detail-nutrition-row">
                      <span className="recipe-detail-nutrition-label">Fat</span>
                      <strong className="recipe-detail-nutrition-value">
                        {formatNutritionValue(displayedNutrition?.fat ?? detail.nutrition.fat)} g
                      </strong>
                    </div>
                    <div className="recipe-detail-nutrition-row">
                      <span className="recipe-detail-nutrition-label">Protein</span>
                      <strong className="recipe-detail-nutrition-value">
                        {formatNutritionValue(
                          displayedNutrition?.protein ?? detail.nutrition.protein
                        )}
                        g
                      </strong>
                    </div>
                  </div>
                  <div className="recipe-detail-serving-box">
                    <p className="recipe-detail-serving-label">
                      How many servings will you split this recipe into?
                    </p>
                    <input
                      className="recipe-detail-serving-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="--"
                      aria-label="Servings"
                      value={servingsInput}
                      onChange={(event) => {
                        const nextValue = event.target.value.replace(/[^\d]/g, "");
                        onServingsInputChange(nextValue);
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>

        <section className="recipe-detail-main-content motion-fade-up">
          {detail.intro && (
            <div className="recipe-detail-intro-card">
              <p className="recipe-detail-intro-text">{detail.intro}</p>
              <div className="recipe-detail-intro-footer">
                <span className="recipe-detail-credit-avatar" aria-hidden="true" />
                <span className="recipe-detail-credit-item">{detail.creator}</span>
                <span className="recipe-detail-creator-badge">Creator</span>
              </div>
            </div>
          )}

          <div className="recipe-detail-method">
            <h2 className="recipe-detail-method-title">Method</h2>
            <ol className="recipe-detail-method-list">
              {detail.method.map((step, index) => (
                <li key={`method-step-${index + 1}`} className="recipe-detail-method-step">
                  <h3 className="recipe-detail-method-step-title">
                    Step {index + 1}: {step.title?.trim() ? step.title : "Complete this step"}
                  </h3>
                  <p className="recipe-detail-method-step-body">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
          {communitySection}
        </section>
      </div>
    </section>
  );
}
