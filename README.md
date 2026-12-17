# The Meal Circle

A recipe and meal planning app built with React, Vite, Express, TypeScript, and MongoDB. Browse recipes, build weekly plans, turn them into grocery lists, and share ratings and comments. The nutrition tools use USDA FoodData Central ingredient data.

> **About the commit history**
>
> I published the app as a single snapshot commit to share the source code while keeping the deployment configuration private. The live app is still deployed from the original private repository, which contains the full development history.

## Run locally

Use Node.js 22 or 24, npm, and a local MongoDB instance. Run commands from the project root.

```sh
npm ci
cp backend/.env.example backend/.env
```

Edit `backend/.env` before starting the app.

- Set `AUTH_PROVIDER_MODE=legacy_only` for local accounts without Clerk.
- Replace `AUTH_JWT_SECRET` and `CSRF_SECRET` with different random values. Run `openssl rand -hex 32` twice to generate them.
- Set `MONGODB_DB=meal-circle-local` and keep `MONGODB_URI` pointed at your local MongoDB instance.
- Leave `RATE_LIMIT_REDIS_URL` empty to use in-memory rate limiting during development.

Start the API and frontend in separate terminals.

```sh
npm run dev:backend
```

```sh
npm run dev:frontend
```

Open http://localhost:5173. By default the frontend calls http://localhost:4000.

To add sample recipes, first verify that your database connection points to a disposable local database. **Running `npm run backend:seed` deletes existing recipes, groups and categories in the configured database before inserting the examples.** Ingredient autocomplete and nutrition calculations need a separate FoodData Central import.

## Build and test

```sh
npm run build:backend
npm run build:frontend
npm test
```

## Project layout

- `frontend/src/features` contains the React hooks for browsing, authentication, community features and meal planning.
- `backend/src` contains the API routes and domain logic.
- `backend/scripts` contains the seed, data import and migration tools.

This source snapshot is for local development. Review and update dependencies before deploying it.
