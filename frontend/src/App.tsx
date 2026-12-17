import { useEffect } from "react";
import AddRecipeWizard from "./components/AddRecipeWizard";
import AuthModal from "./components/AuthModal";
import CategoryGrid from "./components/CategoryGrid";
import CommunitySection from "./components/CommunitySection";
import FilteredRecipes from "./components/FilteredRecipes";
import Hero from "./components/Hero";
import MealPlansView from "./components/MealPlansView";
import RecipeDetail from "./components/RecipeDetail";
import RecipeGroupSection from "./components/RecipeGroupSection";
import StatusCard from "./components/StatusCard";
import TopBar from "./components/TopBar";
import { useAuthSession } from "./features/auth/useAuthSession";
import { useRecipeCommunity } from "./features/community/useRecipeCommunity";
import { useMealPlans } from "./features/mealPlans/useMealPlans";
import { useAppNavigation } from "./features/navigation/useAppNavigation";
import { useRecipeBrowser } from "./features/recipes/useRecipeBrowser";
import type { Recipe } from "./types/recipe";

export default function App() {
  const { view, setView, scrollToTop } = useAppNavigation();

  const {
    authUser,
    isAuthModalOpen,
    setIsAuthModalOpen,
    authMode,
    setAuthMode,
    isAuthSubmitting,
    authError,
    setAuthError,
    loadSession,
    openAuthModal,
    submitAuth,
    logout,
  } = useAuthSession();

  const {
    categories,
    recipes,
    selectedRecipe,
    activeFilter,
    isSearchOpen,
    searchQuery,
    isAddingRecipe,
    activeTab,
    setActiveTab,
    servingsInput,
    setServingsInput,
    isLoading,
    setIsLoading,
    error,
    setError,
    lastViewedRecipe,
    searchInputRef,
    searchPanelRef,
    searchToggleRef,
    applyRecipeSummary,
    loadRecipes,
    recipeGroups,
    normalizedSearchQuery,
    searchMatches,
    searchSuggestions,
    availableTags,
    filteredRecipes,
    detail,
    headerTags,
    hasSplitServings,
    displayedNutrition,
    setSelectedRecipe,
    setActiveFilter,
    setIsAddingRecipe,
    setIsSearchOpen,
    setSearchQuery,
    handleSelectRecipe,
    handleBrowseCategory,
    handleSeeAll,
    handleSelectTag,
    handleClearFilter,
    resetRecipeView,
    handleBack,
    handleToggleSearch,
    handleClearSearch,
    handleSearchSelect,
    handleSearchSeeAll,
    handleSuggestIngredients,
    handleCreateRecipe,
  } = useRecipeBrowser();

  const {
    publicPlans,
    myPlans,
    nextPublicPlanCursor,
    nextMyPlanCursor,
    isPlansLoading,
    isPlansMutating,
    plansError,
    loadMyMealPlans,
    handleCreateMealPlan,
    handlePublishMealPlan,
    handleUnpublishMealPlan,
    handleDeleteMealPlan,
    handleLoadMorePublicPlans,
    handleLoadMoreMyPlans,
    resetMyPlans,
    pantryStaples,
    pantryUpdatedAt,
    isPantryLoading,
    isPantrySaving,
    pantryError,
    savePantryProfile,
    mealPlanTemplates,
    isTemplatesLoading,
    templatesError,
    groceryListsByPlanId,
    groceryLoadingByPlanId,
    groceryErrorsByPlanId,
    handleLoadMealPlanGroceryList,
    suggestPantryStaples,
  } = useMealPlans({
    authUser,
    view,
    onRequireAuth: () => openAuthModal("login"),
  });

  const {
    communitySummary,
    communityReviews,
    communityUserReview,
    communityComments,
    communityCommentCursor,
    communitySort,
    isCommunityLoading,
    isCommunityMutating,
    communityError,
    setCommunitySort,
    handleCommunityUpsertReview,
    handleCommunityDeleteReview,
    handleCommunityCreateComment,
    handleCommunityCreateReply,
    handleCommunityUpdateComment,
    handleCommunityDeleteComment,
    handleCommunityToggleCommentHidden,
    handleCommunityToggleReviewHidden,
    handleCommunityLoadMoreComments,
  } = useRecipeCommunity({
    selectedRecipe,
    authUser,
    applyRecipeSummary,
    onRequireAuth: () => openAuthModal("login"),
  });

  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      setIsLoading(true);
      setError(null);

      try {
        await Promise.all([loadRecipes(), loadSession()]);
      } catch (loadError) {
        if (!isMounted) {
          return;
        }

        const message =
          loadError instanceof Error ? loadError.message : "Something went wrong";
        setError(message);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [loadRecipes, loadSession, setError, setIsLoading]);

  const handleAuthSubmit = async (payload: {
    mode: "login" | "register";
    email: string;
    password: string;
    displayName: string;
  }) => {
    await submitAuth(payload);
    if (view === "plans") {
      void loadMyMealPlans();
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      setIsAddingRecipe(false);
      resetMyPlans();
    } catch (logoutError) {
      const message =
        logoutError instanceof Error ? logoutError.message : "Unable to log out";
      setAuthError(message);
      setIsAuthModalOpen(true);
      setAuthMode("login");
    }
  };

  const handleNavigateView = (nextView: "recipes" | "plans") => {
    setView(nextView);
    resetRecipeView();
  };

  const handleStartAddRecipe = () => {
    if (!authUser) {
      openAuthModal("login");
      return;
    }

    setView("recipes");
    setIsAddingRecipe(true);
    setSelectedRecipe(null);
    setActiveFilter(null);
    setIsSearchOpen(false);
    setSearchQuery("");
    scrollToTop();
  };

  const handleCancelAddRecipe = () => {
    setIsAddingRecipe(false);
  };

  const handleGoHome = () => {
    setView("recipes");
    resetRecipeView();
  };

  const handleCreateRecipeWithAuth = async (draft: Parameters<typeof handleCreateRecipe>[0]) => {
    if (!authUser) {
      openAuthModal("login");
      throw new Error("Log in to create recipes.");
    }

    await handleCreateRecipe(draft, true);
  };

  const handleSelectRecipeInView = (recipe: Recipe) => {
    setView("recipes");
    handleSelectRecipe(recipe);
  };

  return (
    <div className="app-shell">
      <TopBar
        isSearchOpen={isSearchOpen}
        searchQuery={searchQuery}
        normalizedSearchQuery={normalizedSearchQuery}
        searchSuggestions={searchSuggestions}
        searchMatches={searchMatches}
        isAddMode={isAddingRecipe}
        activeView={view}
        authUser={authUser}
        onToggleSearch={handleToggleSearch}
        onSearchQueryChange={setSearchQuery}
        onClearSearch={handleClearSearch}
        onSearchSelect={handleSelectRecipeInView}
        onSearchSeeAll={handleSearchSeeAll}
        searchInputRef={searchInputRef}
        searchPanelRef={searchPanelRef}
        searchToggleRef={searchToggleRef}
        onBrandClick={handleGoHome}
        onAddRecipe={handleStartAddRecipe}
        onNavigateView={handleNavigateView}
        onOpenAuth={openAuthModal}
        onLogout={() => {
          void handleLogout();
        }}
      />

      {view === "plans" ? (
        <MealPlansView
          currentUser={authUser}
          recipes={recipes}
          publicPlans={publicPlans}
          myPlans={myPlans}
          nextPublicCursor={nextPublicPlanCursor}
          nextMyCursor={nextMyPlanCursor}
          isLoading={isPlansLoading}
          isMutating={isPlansMutating}
          error={plansError}
          onCreatePlan={handleCreateMealPlan}
          onPublishPlan={handlePublishMealPlan}
          onUnpublishPlan={handleUnpublishMealPlan}
          onDeletePlan={handleDeleteMealPlan}
          onLoadMorePublic={handleLoadMorePublicPlans}
          onLoadMoreMine={handleLoadMoreMyPlans}
          pantryStaples={pantryStaples}
          pantryUpdatedAt={pantryUpdatedAt}
          isPantryLoading={isPantryLoading}
          isPantrySaving={isPantrySaving}
          pantryError={pantryError}
          onSavePantryProfile={savePantryProfile}
          templates={mealPlanTemplates}
          isTemplatesLoading={isTemplatesLoading}
          templatesError={templatesError}
          groceryListsByPlanId={groceryListsByPlanId}
          groceryLoadingByPlanId={groceryLoadingByPlanId}
          groceryErrorsByPlanId={groceryErrorsByPlanId}
          onLoadGroceryList={handleLoadMealPlanGroceryList}
          onSuggestPantryStaples={suggestPantryStaples}
          onRequireAuth={() => openAuthModal("login")}
        />
      ) : isAddingRecipe ? (
        <AddRecipeWizard
          availableTags={availableTags}
          onCancel={handleCancelAddRecipe}
          onCreate={handleCreateRecipeWithAuth}
          onSuggestIngredients={handleSuggestIngredients}
        />
      ) : selectedRecipe && detail ? (
        <RecipeDetail
          recipe={selectedRecipe}
          detail={detail}
          headerTags={headerTags}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          servingsInput={servingsInput}
          onServingsInputChange={setServingsInput}
          hasSplitServings={hasSplitServings}
          displayedNutrition={displayedNutrition}
          onBack={handleBack}
          onTagSelect={handleSelectTag}
          communitySection={
            <CommunitySection
              currentUser={authUser}
              summary={communitySummary}
              reviews={communityReviews}
              userReview={communityUserReview}
              comments={communityComments}
              nextCommentCursor={communityCommentCursor}
              sort={communitySort}
              isLoading={isCommunityLoading}
              isMutating={isCommunityMutating}
              error={communityError}
              onSortChange={setCommunitySort}
              onUpsertReview={handleCommunityUpsertReview}
              onDeleteReview={handleCommunityDeleteReview}
              onCreateComment={handleCommunityCreateComment}
              onCreateReply={handleCommunityCreateReply}
              onUpdateComment={handleCommunityUpdateComment}
              onDeleteComment={handleCommunityDeleteComment}
              onToggleCommentHidden={handleCommunityToggleCommentHidden}
              onToggleReviewHidden={handleCommunityToggleReviewHidden}
              onLoadMoreComments={handleCommunityLoadMoreComments}
              onRequireAuth={() => openAuthModal("login")}
            />
          }
        />
      ) : (
        <>
          {(!activeFilter ||
            (activeFilter.kind !== "category" &&
              activeFilter.kind !== "tag" &&
              activeFilter.kind !== "recipeTag")) && <Hero />}

          {isLoading && (
            <StatusCard
              title="Loading recipes..."
              description="Connecting to your recipe collection."
            />
          )}

          {error && (
            <StatusCard
              variant="error"
              title="Could not load recipes"
              description={error}
            />
          )}

          {!isLoading && !error && (
            <>
              {activeFilter ? (
                <FilteredRecipes
                  filter={activeFilter}
                  recipes={filteredRecipes}
                  backLabel={
                    activeFilter.kind === "recipeTag" && lastViewedRecipe
                      ? `Back to ${lastViewedRecipe.name}`
                      : undefined
                  }
                  onClearFilter={handleClearFilter}
                  onSelectRecipe={handleSelectRecipeInView}
                />
              ) : (
                <>
                  <CategoryGrid categories={categories} onBrowseCategory={handleBrowseCategory} />
                  {recipeGroups.map((group) => (
                    <RecipeGroupSection
                      key={group.id}
                      group={group}
                      onSeeAll={handleSeeAll}
                      onSelectRecipe={handleSelectRecipeInView}
                    />
                  ))}
                </>
              )}
            </>
          )}
        </>
      )}

      <AuthModal
        isOpen={isAuthModalOpen}
        mode={authMode}
        isSubmitting={isAuthSubmitting}
        error={authError}
        onClose={() => {
          setIsAuthModalOpen(false);
        }}
        onModeChange={setAuthMode}
        onSubmit={handleAuthSubmit}
      />
    </div>
  );
}
