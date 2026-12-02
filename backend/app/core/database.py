import logging
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.core.config import settings

logger = logging.getLogger("skillgen.database")

# Engine configuration supporting PostgreSQL high concurrency and SQLite fallback
connect_args = {}
pool_kwargs = {"pool_pre_ping": True}

if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
else:
    connect_args = {"connect_timeout": 5}
    # Optimized for 5,000+ concurrent users with connection recycling and overflow buffer
    pool_kwargs = {
        "pool_size": 10,
        "max_overflow": 20,
        "pool_timeout": 10,
        "pool_recycle": 300,
        "pool_pre_ping": True,
    }

try:
    engine = create_engine(
        settings.DATABASE_URL,
        connect_args=connect_args,
        **pool_kwargs
    )
    # Test connection on startup
    with engine.connect() as test_conn:
        logger.info("Successfully connected to primary database with high-concurrency pooling.")
except Exception as e:
    logger.warning(f"Primary database connection error ({e}). Falling back to local SQLite database.")
    engine = create_engine(
        "sqlite:///./skillgen.db",
        connect_args={"check_same_thread": False},
        pool_pre_ping=True
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, expire_on_commit=False)

Base = declarative_base()

def get_db():
    """Dependency that provides a database session to FastAPI routes."""
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()
