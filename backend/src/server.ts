import { app, warmUpCaches } from "./app.js";
import { prisma } from "./config/db.js";
import { settings } from "./config/env.js";

let isShuttingDown = false;

warmUpCaches().finally(() => {
  const server = app.listen(settings.PORT, "0.0.0.0", () => {
    console.log(
      `[SkillGen] Express server listening on http://127.0.0.1:${settings.PORT}`
    );
  });

  const gracefulShutdown = (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[SkillGen] Received ${signal}, shutting down gracefully...`);

    const forceTimer = setTimeout(() => {
      console.error("[SkillGen] Shutdown timed out; forcing exit.");
      process.exit(1);
    }, 5000);
    forceTimer.unref();

    server.close(async () => {
      try {
        await prisma.$disconnect();
        console.log("[SkillGen] Database connections closed cleanly.");
        process.exit(0);
      } catch (err) {
        console.error("[SkillGen] Error during Prisma disconnect:", err);
        process.exit(1);
      }
    });
  };

  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
});
