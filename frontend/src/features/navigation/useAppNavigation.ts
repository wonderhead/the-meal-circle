import { useState } from "react";

export type AppView = "recipes" | "plans";

const scrollToTop = () => {
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};

export const useAppNavigation = () => {
  const [view, setView] = useState<AppView>("recipes");

  return {
    view,
    setView,
    scrollToTop,
  };
};
