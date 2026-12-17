import http from "k6/http";
import { check, sleep } from "k6";

const baseUrl = __ENV.LOAD_TEST_BASE_URL || "http://localhost:4000";

export const options = {
  scenarios: {
    recipeData: {
      executor: "constant-vus",
      exec: "recipeDataScenario",
      vus: 5,
      duration: "1m",
    },
    ingredientSuggest: {
      executor: "constant-vus",
      exec: "ingredientSuggestScenario",
      vus: 10,
      duration: "1m",
    },
    comments: {
      executor: "constant-vus",
      exec: "commentsScenario",
      vus: 10,
      duration: "1m",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<800"],
  },
};

export function recipeDataScenario() {
  const response = http.get(`${baseUrl}/api/recipe-data`);
  check(response, {
    "recipe-data status 200": (result) => result.status === 200,
  });
  sleep(1);
}

export function ingredientSuggestScenario() {
  const response = http.get(`${baseUrl}/api/ingredients/suggest?q=chicken&limit=10`);
  check(response, {
    "ingredient suggest status 200": (result) => result.status === 200,
  });
  sleep(0.5);
}

export function commentsScenario() {
  const recipeId = __ENV.LOAD_TEST_RECIPE_ID || "";
  if (!recipeId) {
    sleep(1);
    return;
  }

  const response = http.get(
    `${baseUrl}/api/recipes/${encodeURIComponent(recipeId)}/comments?sort=top&limit=10`
  );
  check(response, {
    "comments status 200": (result) => result.status === 200,
  });
  sleep(0.5);
}

