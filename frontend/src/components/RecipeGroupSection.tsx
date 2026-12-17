import type { Recipe, RecipeGroup, RecipeGroupMeta } from "../types/recipe";
import RecipeCardButton from "./RecipeCardButton";

type RecipeGroupSectionProps = {
  group: RecipeGroup;
  onSeeAll: (group: RecipeGroupMeta) => void;
  onSelectRecipe: (recipe: Recipe) => void;
};

export default function RecipeGroupSection({
  group,
  onSeeAll,
  onSelectRecipe,
}: RecipeGroupSectionProps) {
  const visibleRecipes = group.recipes.slice(0, 4);

  return (
    <section className="recipe-group-section" id={group.id}>
      <div className="recipe-group-heading">
        <div className="recipe-group-heading-copy">
          <h2 className="recipe-group-title">{group.title}</h2>
          <p className="recipe-group-description">{group.description}</p>
        </div>
        <button className="recipe-group-see-all-button" type="button" onClick={() => onSeeAll(group)}>
          See all
        </button>
      </div>
      <div className="recipe-group-grid">
        {visibleRecipes.map((recipe) => (
          <RecipeCardButton key={recipe.id} recipe={recipe} onSelect={onSelectRecipe} />
        ))}
      </div>
    </section>
  );
}
