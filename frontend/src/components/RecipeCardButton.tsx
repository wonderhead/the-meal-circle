import type { Recipe } from "../types/recipe";

type RecipeCardButtonProps = {
  recipe: Recipe;
  onSelect: (recipe: Recipe) => void;
  className?: string;
};

export default function RecipeCardButton({
  recipe,
  onSelect,
  className = "recipe-card-button motion-fade-up",
}: RecipeCardButtonProps) {
  const ratingLabel =
    typeof recipe.ratingAverage === "number" && recipe.ratingCount
      ? `${recipe.ratingAverage.toFixed(1)} (${recipe.ratingCount})`
      : "No ratings";
  const commentCount = recipe.commentCount ?? 0;

  return (
    <button
      className={className}
      type="button"
      onClick={() => onSelect(recipe)}
    >
      <img
        className="recipe-card-image"
        src={recipe.image}
        alt={recipe.name}
        loading="lazy"
      />
      <div className="recipe-card-body">
        <h3 className="recipe-card-title">{recipe.name}</h3>
        <div className="recipe-card-meta-row">
          <span className="recipe-card-meta-item">{recipe.time}</span>
          <span className="ui-separator-dot" aria-hidden="true" />
          <span className="recipe-card-meta-item">{recipe.tag}</span>
        </div>
        <div className="recipe-card-community-row">
          <span className="recipe-card-rating">Rating: {ratingLabel}</span>
          <span className="recipe-card-comments">{commentCount} comments</span>
        </div>
      </div>
    </button>
  );
}
