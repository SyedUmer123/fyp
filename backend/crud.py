import os
from contextlib import contextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Dict, List

from sqlalchemy import create_engine, text
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session, sessionmaker

from models import Base, DailyUsage, Forecast, AuditLog

BACKEND_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BACKEND_DIR / "cloudbuddy.db"
DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    f"sqlite:///{DEFAULT_DB_PATH.as_posix()}",
)

engine = create_engine(DATABASE_URL, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def init_db() -> None:
    """Create the ETL tables in SQLite if they do not already exist."""
    Base.metadata.create_all(bind=engine)


@contextmanager
def get_session() -> Session:
    """Yield a SQLAlchemy session and ensure it closes cleanly."""
    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def fetch_user_credentials(session: Session, user_id: str) -> Dict[str, str] | None:
    """Fetch encrypted credentials from the existing user_credentials table."""
    result = session.execute(
        text(
            "SELECT aws_access_key, aws_secret_key, user_id "
            "FROM user_credentials WHERE user_id = :user_id"
        ),
        {"user_id": user_id},
    ).mappings().fetchone()

    if not result:
        return None
    return dict(result)


def upsert_daily_usage(
    session: Session,
    report_date: date,
    service: str,
    cost: float,
    usage: float,
    usage_units: str,
    carbon_kg: float,
    region: str,
) -> None:
    stmt = sqlite_insert(DailyUsage).values(
        date=report_date,
        service=service,
        cost=cost,
        usage=usage,
        usage_units=usage_units,
        carbon_kg=carbon_kg,
        region=region,
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=[DailyUsage.date, DailyUsage.service],
        set_=dict(
            cost=stmt.excluded.cost,
            usage=stmt.excluded.usage,
            usage_units=stmt.excluded.usage_units,
            carbon_kg=stmt.excluded.carbon_kg,
            region=stmt.excluded.region,
        ),
    )
    session.execute(stmt)


def upsert_forecast(
    session: Session,
    forecast_date: date,
    service: str,
    mean_value: float,
    lower_bound: float,
    upper_bound: float,
    region: str,
) -> None:
    stmt = sqlite_insert(Forecast).values(
        forecast_date=forecast_date,
        service=service,
        mean_value=mean_value,
        lower_bound=lower_bound,
        upper_bound=upper_bound,
        region=region,
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=[Forecast.forecast_date, Forecast.service],
        set_=dict(
            mean_value=stmt.excluded.mean_value,
            lower_bound=stmt.excluded.lower_bound,
            upper_bound=stmt.excluded.upper_bound,
            region=stmt.excluded.region,
        ),
    )
    session.execute(stmt)


# ---------------------------------------------------------------------------
# Audit Log CRUD Functions
# ---------------------------------------------------------------------------

def create_audit_log(
    session: Session,
    user_id: str,
    action_type: str,
    resource_id: str | None = None,
    status: str = "pending",
    details: str | None = None,
) -> AuditLog:
    """Create a new audit log entry."""
    audit_log = AuditLog(
        user_id=user_id,
        action_type=action_type,
        resource_id=resource_id,
        timestamp=datetime.utcnow(),
        status=status,
        details=details,
    )
    session.add(audit_log)
    session.flush()  # Ensure ID is assigned but don't commit
    return audit_log


def update_audit_log(
    session: Session,
    log_id: int,
    status: str | None = None,
    details: str | None = None,
) -> AuditLog | None:
    """Update an audit log entry's status and/or details."""
    audit_log = session.query(AuditLog).filter(AuditLog.id == log_id).first()
    if audit_log:
        if status:
            audit_log.status = status
        if details:
            audit_log.details = details
        session.flush()
    return audit_log


def get_audit_logs(
    session: Session,
    user_id: str,
    limit: int = 100,
    offset: int = 0,
) -> List[Dict]:
    """Fetch audit logs for a user, ordered by timestamp descending."""
    logs = session.query(AuditLog).filter(
        AuditLog.user_id == user_id
    ).order_by(AuditLog.timestamp.desc()).offset(offset).limit(limit).all()
    
    return [
        {
            "id": log.id,
            "user_id": log.user_id,
            "action_type": log.action_type,
            "resource_id": log.resource_id,
            "timestamp": log.timestamp.isoformat(),
            "status": log.status,
            "details": log.details,
        }
        for log in logs
    ]


def get_audit_log_by_id(session: Session, log_id: int) -> Dict | None:
    """Fetch a single audit log entry by ID."""
    log = session.query(AuditLog).filter(AuditLog.id == log_id).first()
    if not log:
        return None
    
    return {
        "id": log.id,
        "user_id": log.user_id,
        "action_type": log.action_type,
        "resource_id": log.resource_id,
        "timestamp": log.timestamp.isoformat(),
        "status": log.status,
        "details": log.details,
    }
