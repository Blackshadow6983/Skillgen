import compression from "compression";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { prisma } from "./config/db.js";
import { settings } from "./config/env.js";
import { errorMiddleware } from "./middleware/errorHandler.js";
import {
  getAllCareersCached,
  getAllMappingsCached,
  getAssessmentQuestionsCached,
} from "./services/recommendationEngine.js";
import { fastCache } from "./utils/cache.js";

import adminRouter from "./routes/admin.js";
import authRouter from "./routes/auth.js";
import careerPortfolioRouter from "./routes/careerPortfolio.js";
import careersRouter from "./routes/careers.js";
import ccRouter from "./routes/cc.js";
import communitiesRouter from "./routes/communities.js";
import coursesRouter from "./routes/courses.js";
import creatorsRouter from "./routes/creators.js";
import dashboardRouter from "./routes/dashboard.js";
import deploymentsRouter from "./routes/deployments.js";
import employmentRouter from "./routes/employment.js";
import hackathonsRouter from "./routes/hackathons.js";
import institutesRouter from "./routes/institutes.js";
import learningRouter from "./routes/learning.js";
import onboardingRouter from "./routes/onboarding.js";
import organizationsRouter from "./routes/organizations.js";
import platformRouter from "./routes/platform.js";
import projectsRouter from "./routes/projects.js";
import quizzesRouter from "./routes/quizzes.js";
import skillsRouter from "./routes/skills.js";
import subjectsRouter from "./routes/subjects.js";

export function createApp() {
  const app = express();

  if (settings.APP_ENV.toLowerCase() === "production") {
    app.set("trust proxy", 1);
  }

  app.use(
    helmet({
      frameguard: { action: "deny" },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'", ...settings.ALLOWED_ORIGINS, "https:"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
    })
  );
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()"
    );
    next();
  });

  app.use(compression({ threshold: 1000 }));
  app.use(
    cors({
      origin: settings.ALLOWED_ORIGINS,
      credentials: true,
    })
  );

  app.use(
    express.json({
      limit: "15mb",
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  const prefix = settings.API_V1_PREFIX;
  app.use(`${prefix}/auth`, authRouter);
  app.use(`${prefix}/onboarding`, onboardingRouter);
  app.use(`${prefix}/careers`, careersRouter);
  app.use(`${prefix}/subjects`, subjectsRouter);
  app.use(`${prefix}/courses`, coursesRouter);
  app.use(`${prefix}/communities`, communitiesRouter);
  app.use(`${prefix}/hackathons`, hackathonsRouter);
  app.use(`${prefix}/deployments`, deploymentsRouter);
  app.use(`${prefix}/dashboard`, dashboardRouter);
  app.use(`${prefix}/admin`, adminRouter);
  app.use(`${prefix}/organizations`, organizationsRouter);
  app.use(`${prefix}/institutes`, institutesRouter);
  app.use(`${prefix}/learning`, learningRouter);
  app.use(`${prefix}/quizzes`, quizzesRouter);
  app.use(`${prefix}/creators`, creatorsRouter);
  app.use(`${prefix}/skills`, skillsRouter);
  app.use(`${prefix}/projects`, projectsRouter);
  app.use(`${prefix}/career-tools`, careerPortfolioRouter);
  app.use(`${prefix}/employment`, employmentRouter);
  app.use(`${prefix}/platform`, platformRouter);
  app.use(`${prefix}/cc`, ccRouter);

  app.get("/health", async (_req, res) => {
    let dbConnected = true;
    try {
      if (typeof prisma.$queryRaw === "function") {
        await prisma.$queryRaw`SELECT 1`;
      }
    } catch {
      dbConnected = false;
    }

    res.status(dbConnected ? 200 : 503).json({
      status: dbConnected ? "healthy" : "degraded",
      database: dbConnected ? "connected" : "unreachable",
      service: "SkillGen API",
      version: "1.0.0",
      runtime: "node-express",
      env: settings.APP_ENV,
    });
  });

  app.get("/", (_req, res) => {
    res.json({
      message:
        "Welcome to SkillGen API — Discover Your Potential. Build Your Future.",
      docs: "/docs",
      health: "/health",
    });
  });

  app.use(errorMiddleware);
  return app;
}

export async function warmUpCaches(): Promise<void> {
  try {
    await Promise.all([
      getAllCareersCached(),
      getAllMappingsCached(),
      getAssessmentQuestionsCached(),
    ]);

    const [streams, categories] = await Promise.all([
      prisma.education_streams.findMany({
        include: { academic_subjects: true },
      }),
      prisma.career_categories.findMany({
        include: { _count: { select: { careers: true } } },
        orderBy: { name: "asc" },
      }),
    ]);

    fastCache.set(
      "subjects:streams:all",
      streams.map((s) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        description: s.description,
        subjects: s.academic_subjects,
      })),
      600
    );

    fastCache.set(
      "categories:all",
      categories.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        icon: c.icon || "Briefcase",
        career_count: c._count.careers,
      })),
      600
    );
    console.log(
      "[SkillGen] Cache pre-warmed: careers, streams, categories, mappings ready."
    );
  } catch (err) {
    console.warn("[SkillGen] Startup warmup note:", err);
  }
}

export const app = createApp();
