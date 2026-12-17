import { useEffect, useRef, useState, type RefObject } from "react";
import type { AuthUser, Recipe } from "../types/recipe";

type TopBarProps = {
  isSearchOpen: boolean;
  searchQuery: string;
  normalizedSearchQuery: string;
  searchSuggestions: Recipe[];
  searchMatches: Recipe[];
  isAddMode: boolean;
  activeView: "recipes" | "plans";
  authUser: AuthUser | null;
  onToggleSearch: () => void;
  onSearchQueryChange: (value: string) => void;
  onClearSearch: () => void;
  onSearchSelect: (recipe: Recipe) => void;
  onSearchSeeAll: () => void;
  searchInputRef: RefObject<HTMLInputElement>;
  searchPanelRef: RefObject<HTMLDivElement>;
  searchToggleRef: RefObject<HTMLButtonElement>;
  onBrandClick: () => void;
  onAddRecipe: () => void;
  onNavigateView: (view: "recipes" | "plans") => void;
  onOpenAuth: (mode: "login" | "register") => void;
  onLogout: () => void;
};

export default function TopBar({
  isSearchOpen,
  searchQuery,
  normalizedSearchQuery,
  searchSuggestions,
  searchMatches,
  isAddMode,
  activeView,
  authUser,
  onToggleSearch,
  onSearchQueryChange,
  onClearSearch,
  onSearchSelect,
  onSearchSeeAll,
  searchInputRef,
  searchPanelRef,
  searchToggleRef,
  onBrandClick,
  onAddRecipe,
  onNavigateView,
  onOpenAuth,
  onLogout,
}: TopBarProps) {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isUserMenuOpen || typeof document === "undefined") {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }

      if (userMenuRef.current?.contains(target)) {
        return;
      }

      setIsUserMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isUserMenuOpen]);

  const isRecipeView = activeView === "recipes";

  return (
    <div className="topbar-shell">
      <header className="topbar-header">
        <div className="topbar-brand">
          <button
            className="topbar-brand-mark-button"
            type="button"
            onClick={onBrandClick}
            aria-label="Back to home"
          >
            <span className="topbar-brand-mark" aria-hidden="true" />
          </button>
          <span className="topbar-brand-name">The Meal Circle</span>
        </div>
        <nav className="topbar-nav" aria-label="Primary">
          <button
            className={`topbar-nav-button ${isRecipeView ? "topbar-nav-button-active" : ""}`}
            type="button"
            onClick={() => onNavigateView("recipes")}
          >
            Recipes
          </button>
          <button
            className={`topbar-nav-button ${activeView === "plans" ? "topbar-nav-button-active" : ""}`}
            type="button"
            onClick={() => onNavigateView("plans")}
          >
            Plans
          </button>
        </nav>
        <div className="topbar-action-row">
          <button
            className="topbar-search-toggle"
            aria-label={isSearchOpen ? "Close search" : "Search"}
            aria-controls="recipe-search"
            aria-expanded={isSearchOpen}
            onClick={onToggleSearch}
            type="button"
            disabled={isAddMode || !isRecipeView}
            ref={searchToggleRef}
          >
            <svg className="topbar-search-toggle-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" fill="none" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" fill="none" />
            </svg>
          </button>
          <button
            className="topbar-add-recipe-button"
            type="button"
            onClick={onAddRecipe}
            disabled={isAddMode || !isRecipeView}
            aria-label="Add recipe"
          >
            <span className="topbar-add-recipe-plus" aria-hidden="true">
              +
            </span>
            Add Recipe
          </button>
          {authUser ? (
            <div className="topbar-user-menu" ref={userMenuRef}>
              <button
                className="topbar-user-button"
                type="button"
                onClick={() => setIsUserMenuOpen((previous) => !previous)}
              >
                {authUser.displayName}
              </button>
              {isUserMenuOpen && (
                <div className="topbar-user-popover">
                  <p className="topbar-user-email">{authUser.email}</p>
                  <button
                    className="topbar-user-logout"
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onLogout();
                    }}
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="topbar-auth-action-row">
              <button
                className="topbar-auth-button"
                type="button"
                onClick={() => onOpenAuth("login")}
              >
                Log in
              </button>
              <button
                className="topbar-auth-button topbar-auth-button-primary"
                type="button"
                onClick={() => onOpenAuth("register")}
              >
                Join
              </button>
            </div>
          )}
        </div>
      </header>
      {isSearchOpen && isRecipeView && (
        <div className="topbar-search-panel" id="recipe-search" role="search" ref={searchPanelRef}>
          <div className="topbar-search-input-shell">
            <svg className="topbar-search-input-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" fill="none" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" fill="none" />
            </svg>
            <input
              ref={searchInputRef}
              className="topbar-search-input-field"
              type="text"
              placeholder="What are we cooking?"
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  onSearchSeeAll();
                }
              }}
              aria-label="Search recipes"
            />
            {searchQuery && (
              <button
                className="topbar-search-clear-button"
                type="button"
                onClick={onClearSearch}
                aria-label="Clear search"
              >
                <svg className="topbar-search-clear-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6l-12 12" stroke="currentColor" strokeWidth="2" />
                </svg>
              </button>
            )}
          </div>
          {normalizedSearchQuery && (
            <div className="topbar-search-results">
              {searchSuggestions.length ? (
                <>
                  {searchSuggestions.map((recipe) => (
                    <button
                      key={recipe.id}
                      className="topbar-search-result-button"
                      type="button"
                      onClick={() => onSearchSelect(recipe)}
                    >
                      <img
                        className="topbar-search-result-image"
                        src={recipe.image}
                        alt={recipe.name}
                        loading="lazy"
                      />
                      <span className="topbar-search-result-content">
                        <span className="topbar-search-result-name">{recipe.name}</span>
                        <span className="topbar-search-result-meta">
                          {recipe.time} · {recipe.tag}
                        </span>
                      </span>
                    </button>
                  ))}
                  {searchMatches.length > 0 && (
                    <button
                      className="topbar-search-see-all-button"
                      type="button"
                      onClick={onSearchSeeAll}
                    >
                      See all
                    </button>
                  )}
                </>
              ) : (
                <div className="topbar-search-empty">No recipes found.</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
