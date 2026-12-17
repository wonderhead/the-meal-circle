import type { Recipe, RecipeFilter } from "../types/recipe";
import RecipeCardButton from "./RecipeCardButton";
import StatusCard from "./StatusCard";

type FilteredRecipesProps = {
  filter: RecipeFilter;
  recipes: Recipe[];
  onClearFilter: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  backLabel?: string;
};

export default function FilteredRecipes({
  filter,
  recipes,
  onClearFilter,
  onSelectRecipe,
  backLabel,
}: FilteredRecipesProps) {
  const eyebrow =
    filter.kind === "category"
      ? "Browse category"
      : filter.kind === "tag"
        ? "See all by tag"
        : filter.kind === "recipeTag"
          ? "Browse tag"
          : "Search results";

  const description =
    filter.description ??
    (filter.kind === "category"
      ? "Explore every recipe in this category."
      : filter.kind === "tag"
        ? "Explore every recipe in this collection."
        : filter.kind === "recipeTag"
          ? "Explore every recipe with this tag."
          : "Showing recipes that match your search.");

  return (
    <section className="filtered-recipes-section" id="filtered-recipes">
      <button className="filtered-recipes-back-button" type="button" onClick={onClearFilter}>
        {backLabel ?? "Back to recipes"}
      </button>
      <div className="filtered-recipes-heading">
        <div className="filtered-recipes-heading-copy">
          <p className="ui-section-eyebrow">{eyebrow}</p>
          <h2 className="filtered-recipes-title">{filter.label}</h2>
          <p className="filtered-recipes-description">{description}</p>
        </div>
        <span className="filtered-recipes-count-pill">{recipes.length} recipes</span>
      </div>
      {recipes.length ? (
        <div className="filtered-recipes-grid">
          {recipes.map((recipe) => (
            <RecipeCardButton key={recipe.id} recipe={recipe} onSelect={onSelectRecipe} />
          ))}
        </div>
      ) : (
        <StatusCard
          as="div"
          title="No recipes found"
          description="Try another filter or check back later."
        />
      )}
    </section>
  );
}
