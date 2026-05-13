from datetime import date, datetime
from sqlalchemy import Column, Date, DateTime, Float, Integer, String, UniqueConstraint
from sqlalchemy.orm import declarative_base

Base = declarative_base()


class DailyUsage(Base):
    __tablename__ = "daily_usage"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False)
    date = Column(Date, nullable=False)
    service = Column(String, nullable=False)
    cost = Column(Float, nullable=False)
    usage = Column(Float, nullable=False)
    usage_units = Column(String, nullable=False)
    carbon_kg = Column(Float, nullable=False)
    region = Column(String, nullable=False)

    __table_args__ = (
        UniqueConstraint("date", "service", name="uq_daily_usage_date_service"),
    )


class Forecast(Base):
    __tablename__ = "forecasts"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False)
    forecast_date = Column(Date, nullable=False)
    service = Column(String, nullable=False)
    mean_value = Column(Float, nullable=False)
    lower_bound = Column(Float, nullable=False)
    upper_bound = Column(Float, nullable=False)
    region = Column(String, nullable=False)

    __table_args__ = (
        UniqueConstraint("forecast_date", "service", name="uq_forecast_date_service"),
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False)
    action_type = Column(String, nullable=False)
    resource_id = Column(String, nullable=True)
    timestamp = Column(DateTime, nullable=False, default=datetime.utcnow)
    status = Column(String, nullable=False, default="pending")
    details = Column(String, nullable=True)
