"""
Automation-specific async database engine.
Uses a separate SQLite file (automation.db) to avoid conflicts
with the existing synchronous cloudbuddy.db.
"""

from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import declarative_base

from automation_config import automation_settings

engine = create_async_engine(automation_settings.automation_database_url, echo=False, future=True)
AsyncSessionLocal = async_sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
Base = declarative_base()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
