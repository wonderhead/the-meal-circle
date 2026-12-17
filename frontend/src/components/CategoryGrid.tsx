import type { Category } from "../types/recipe";

type CategoryGridProps = {
  categories: Category[];
  onBrowseCategory: (category: Category) => void;
};

export default function CategoryGrid({ categories, onBrowseCategory }: CategoryGridProps) {
  return (
    <section className="category-grid-section" id="categories">
      {categories.map((category) => (
        <article
          key={category.name}
          className={`category-card category-card-tone-${category.tone} motion-fade-up`}
        >
          <div className="category-card-collage">
            {category.images.map((image, index) => (
              <img
                key={`${category.name}-${index}`}
                className="category-card-collage-image"
                src={image}
                alt="Recipe"
                loading="lazy"
              />
            ))}
          </div>
          <div className="category-card-footer">
            <div className="category-card-copy">
              <h3 className="category-title">{category.name}</h3>
              <p className="category-card-count">{category.count} recipes</p>
            </div>
            <button
              className="category-card-browse-button"
              type="button"
              onClick={() => onBrowseCategory(category)}
            >
              Browse
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
