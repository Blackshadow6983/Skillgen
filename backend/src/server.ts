import { app, warmUpCaches } from "./app.js";
import { settings } from "./config/env.js";

warmUpCaches().finally(() => {
  app.listen(settings.PORT, "0.0.0.0", () => {
    console.log(
      `[SkillGen] Express server listening on http://127.0.0.1:${settings.PORT}`
    );
  });
});
