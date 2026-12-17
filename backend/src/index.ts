import "./loadEnv.js";
import { createApp } from "./app/createApp.js";
import { closeDatabaseConnection } from "./db.js";
import { logError, logInfo } from "./shared/logger.js";
import { __testables } from "./testing/testables.js";

const { app, ensureDatabaseSetup } = createApp();

const port = process.env.PORT ? Number(process.env.PORT) : 4000;

export { __testables, app };

if (process.env.NODE_ENV !== "test") {
  ensureDatabaseSetup().catch((error) => {
    logError("Database setup failed", { error });
  });

  const server = app.listen(port, () => {
    logInfo("API server started", { port });
  });

  const shutdown = async (signal: string) => {
    logInfo("Shutdown signal received", { signal });

    server.close(async (error) => {
      if (error) {
        logError("Failed to close HTTP server gracefully", { signal, error });
        process.exitCode = 1;
      }

      try {
        await closeDatabaseConnection();
        logInfo("Database connection closed.");
      } catch (closeError) {
        logError("Failed to close database connection", { error: closeError });
        process.exitCode = 1;
      } finally {
        process.exit();
      }
    });
  };

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
}
