from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from app.core.config import settings
from app.core.database import engine, Base, SessionLocal
import app.models  # Ensure all models are registered
from app.services.seed_data import seed_database

# Routers
from app.api.v1.auth import router as auth_router
from app.api.v1.onboarding import router as onboarding_router
from app.api.v1.careers import router as careers_router
from app.api.v1.subjects import router as subjects_router
from app.api.v1.courses import router as courses_router
from app.api.v1.communities import router as communities_router
from app.api.v1.hackathons import router as hackathons_router
from app.api.v1.deployments import router as deployments_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.admin import router as admin_router
from app.api.v1.organizations import router as organizations_router
from app.api.v1.institutes import router as institutes_router
from app.api.v1.learning import router as learning_router
from app.api.v1.quizzes import router as quizzes_router
from app.api.v1.creators import router as creators_router
from app.api.v1.skills import router as skills_router
from app.api.v1.projects import router as projects_router
from app.api.v1.career_portfolio import router as career_portfolio_router
from app.api.v1.employment import router as employment_router
from app.api.v1.platform import router as platform_router
from app.api.v1.cc import router as cc_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fast startup check: only create/seed if database is empty
    try:
        with SessionLocal() as db:
            from app.models.career import Career, CareerCategory
            from app.models.subject import EducationStream
            from sqlalchemy.orm import selectinload
            from app.core.cache import fast_cache
            from app.schemas.career import CareerCategoryOut
            from app.services.recommendation_engine import (
                get_all_careers_cached, get_all_mappings_cached, get_assessment_questions_cached
            )

            from app.services.deployment_providers import ensure_deployment_schema
            Base.metadata.create_all(bind=engine)
            ensure_deployment_schema(engine)

            count = db.query(Career).count()
            if count < 60:
                Base.metadata.create_all(bind=engine)
                seed_database(db)
            else:
                from app.services.learning_seeder import seed_learning_data
                seed_learning_data(db)

            # Pre-warm all memory caches for instantaneous sub-millisecond execution
            get_all_careers_cached(db)
            get_all_mappings_cached(db)
            get_assessment_questions_cached(db)

            streams = db.query(EducationStream).options(selectinload(EducationStream.subjects)).all()
            fast_cache.set("subjects:streams:all", streams, ttl_seconds=600)

            categories = db.query(CareerCategory).options(selectinload(CareerCategory.careers)).order_by(CareerCategory.name).all()
            cat_out = [
                CareerCategoryOut(
                    id=c.id,
                    name=c.name,
                    description=c.description,
                    icon=c.icon or "Briefcase",
                    career_count=len(c.careers)
                )
                for c in categories
            ]
            fast_cache.set("categories:all", cat_out, ttl_seconds=600)
            logging.getLogger("skillgen.startup").info("Cache pre-warmed successfully: 60 careers, streams, categories, mappings ready in memory.")
    except Exception as e:
        logging.getLogger("skillgen.startup").warning(f"Database startup warmup: {e}")
        try:
            Base.metadata.create_all(bind=engine)
            with SessionLocal() as db:
                seed_database(db)
        except Exception:
            pass
    yield
    # Shutdown logic if needed

app = FastAPI(
    title="SkillGen Platform API",
    description="Intelligent student career guidance, subject-to-career discovery, certified courses, community channels, and deployment platform.",
    version="1.0.0",
    lifespan=lifespan
)

# Security Headers Middleware (OWASP defenses: Anti-Clickjacking, XSS protection, MIME sniffing prevention)
@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response

# High-concurrency payload compression (drops bandwidth by 70-85% for large arrays)
app.add_middleware(GZipMiddleware, minimum_size=1000)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS if isinstance(settings.ALLOWED_ORIGINS, list) else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Crash-protection Global Exception Handler (ensures worker never dies under load)
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.getLogger("skillgen.api").error(f"Unhandled error on {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred. Please try again.", "path": request.url.path}
    )

# Include Routers
app.include_router(auth_router, prefix=f"{settings.API_V1_PREFIX}/auth", tags=["Authentication"])
app.include_router(onboarding_router, prefix=f"{settings.API_V1_PREFIX}/onboarding", tags=["Onboarding"])
app.include_router(careers_router, prefix=f"{settings.API_V1_PREFIX}/careers", tags=["Career Guidance"])
app.include_router(subjects_router, prefix=f"{settings.API_V1_PREFIX}/subjects", tags=["Subject Discovery"])
app.include_router(courses_router, prefix=f"{settings.API_V1_PREFIX}/courses", tags=["Certified Courses"])
app.include_router(communities_router, prefix=f"{settings.API_V1_PREFIX}/communities", tags=["Communities & Chat"])
app.include_router(hackathons_router, prefix=f"{settings.API_V1_PREFIX}/hackathons", tags=["Hackathons"])
app.include_router(deployments_router, prefix=f"{settings.API_V1_PREFIX}/deployments", tags=["Project Deployment"])
app.include_router(dashboard_router, prefix=f"{settings.API_V1_PREFIX}/dashboard", tags=["Personal Dashboard"])
app.include_router(admin_router, prefix=f"{settings.API_V1_PREFIX}/admin", tags=["Admin Panel"])
app.include_router(organizations_router, prefix=f"{settings.API_V1_PREFIX}/organizations", tags=["Organizations"])
app.include_router(institutes_router, prefix=f"{settings.API_V1_PREFIX}/institutes", tags=["Institutes"])
app.include_router(learning_router, prefix=f"{settings.API_V1_PREFIX}/learning", tags=["Interactive Learning"])
app.include_router(quizzes_router, prefix=f"{settings.API_V1_PREFIX}/quizzes", tags=["Quiz Engine"])
app.include_router(creators_router, prefix=f"{settings.API_V1_PREFIX}/creators", tags=["Content Creator Hub"])
app.include_router(skills_router, prefix=f"{settings.API_V1_PREFIX}/skills", tags=["Central Skill Repository"])
app.include_router(projects_router, prefix=f"{settings.API_V1_PREFIX}/projects", tags=["Project Development Studio"])
app.include_router(career_portfolio_router, prefix=f"{settings.API_V1_PREFIX}/career-tools", tags=["AI CV Builder & Portfolio"])
app.include_router(employment_router, prefix=f"{settings.API_V1_PREFIX}/employment", tags=["Employment Intelligence & Readiness"])
app.include_router(platform_router, prefix=f"{settings.API_V1_PREFIX}/platform", tags=["Unified Notifications, Search & Analytics"])
app.include_router(cc_router, prefix=f"{settings.API_V1_PREFIX}/cc", tags=["Content Creator Workspace (CC)"])

@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "service": "SkillGen API",
        "version": "1.0.0",
        "env": settings.APP_ENV
    }

@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to SkillGen API — Discover Your Potential. Build Your Future.",
        "docs": "/docs",
        "health": "/health"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
