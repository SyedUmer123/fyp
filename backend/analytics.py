"""
Analytics module for generating unified dashboard data.

Synthesizes daily_usage and forecasts tables into a single analytics view
with Green Score calculation and recommendations.

FIX: Rewrote to use raw SQLite via database.get_db() instead of SQLAlchemy
     (the project uses database.py with sqlite3, not an ORM stack).
"""

from datetime import datetime, timedelta
from typing import Dict, List, Any

from database import get_daily_usage, get_forecasts, credentials_exist, get_credentials
from optimizer import get_recommendations


def calculate_green_score(total_carbon_kg: float, total_usage_hours: float) -> float:
    """
    Calculate Green Score using the formula:
    Green Score = (1 - (Total_Carbon_kg / Total_Usage_Hours)) * 100

    Bounds result to 0-100 range.
    Returns 0 if usage is 0 (no data).
    Returns 100 if carbon is 0 and usage > 0 (perfect score).
    """
    if total_usage_hours <= 0:
        return 0.0
    ratio = total_carbon_kg / total_usage_hours
    score = (1.0 - ratio) * 100.0
    return max(0.0, min(100.0, score))


def get_unified_dashboard_data(
    user_id: str,
    days_history: int = 14,
    days_forecast: int = 7,
) -> Dict[str, Any]:
    """
    Fetch and synthesize all data needed for the unified analytics dashboard.

    Returns dict with keys: history, forecast, green_score, recommendations, summary.
    """
    today = datetime.utcnow().date()
    start_history = today - timedelta(days=days_history)
    end_forecast = today + timedelta(days=days_forecast)

    # ── History ──────────────────────────────────────────────────────────────
    raw_history = get_daily_usage(
        user_id=user_id,
        start_date=start_history.isoformat(),
        end_date=today.isoformat(),
    )

    history = [
        {
            "date": r["date"],
            "service": r["service"],
            "cost": r["cost"],
            "usage": r["usage"],
            "usage_units": r["usage_units"],
            "carbon_kg": r["carbon_kg"],
            "region": r["region"],
        }
        for r in raw_history
    ]

    # ── Forecast ─────────────────────────────────────────────────────────────
    raw_forecast = get_forecasts(
        user_id=user_id,
        start_date=today.isoformat(),
        end_date=end_forecast.isoformat(),
    )

    forecast = [
        {
            "date": r["forecast_date"],
            "service": r["service"],
            "mean_value": r["mean_value"],
            "lower_bound": r["lower_bound"],
            "upper_bound": r["upper_bound"],
            "region": r["region"],
        }
        for r in raw_forecast
    ]

    # ── Aggregates ────────────────────────────────────────────────────────────
    total_cost = sum(h["cost"] for h in history)
    total_usage = sum(h["usage"] for h in history)
    total_carbon = sum(h["carbon_kg"] for h in history)
    services = sorted(set(h["service"] for h in history))
    regions = sorted(set(h["region"] for h in history))

    green_score = calculate_green_score(total_carbon, total_usage)

    forecast_count = len(forecast)
    target = days_forecast * 0.8
    if forecast_count >= target:
        forecast_confidence = "high"
    elif forecast_count > 0:
        forecast_confidence = "medium"
    else:
        forecast_confidence = "low"

    recommendations = get_recommendations(user_id)

    # ── Sync status — helps the frontend show contextual messages ────────
    has_creds = credentials_exist(user_id)
    has_data = len(history) > 0
    creds_info = get_credentials(user_id) if has_creds else None
    last_sync_at = creds_info["updated_at"] if creds_info else None

    sync_status = {
        "has_credentials": has_creds,
        "has_data": has_data,
        "data_points": len(history),
        "forecast_points": len(forecast),
        "last_credential_update": last_sync_at,
    }

    summary = {
        "total_cost": round(total_cost, 2),
        "total_usage_hours": round(total_usage, 2),
        "total_carbon_kg": round(total_carbon, 4),
        "services": services,
        "regions": regions,
        "prediction_confidence": forecast_confidence,
        "data_points": len(history),
    }

    return {
        "history": history,
        "forecast": forecast,
        "green_score": round(green_score, 2),
        "recommendations": recommendations,
        "summary": summary,
        "sync_status": sync_status,
    }


def get_service_trend(
    user_id: str,
    service: str,
    days: int = 14,
) -> Dict[str, Any]:
    """Get trend data for a specific service over N days."""
    today = datetime.utcnow().date()
    start_date = today - timedelta(days=days)

    raw = get_daily_usage(
        user_id=user_id,
        start_date=start_date.isoformat(),
        end_date=today.isoformat(),
    )
    data = [r for r in raw if r["service"] == service]

    if not data:
        return {
            "service": service,
            "trend": [],
            "statistics": {
                "average_cost": 0,
                "total_cost": 0,
                "min_cost": 0,
                "max_cost": 0,
                "trend_direction": "neutral",
            },
        }

    costs = [d["cost"] for d in data]
    mid = len(costs) // 2
    avg_first = sum(costs[:mid]) / max(1, mid)
    avg_second = sum(costs[mid:]) / max(1, len(costs) - mid)

    if avg_second > avg_first * 1.05:
        trend_direction = "increasing"
    elif avg_second < avg_first * 0.95:
        trend_direction = "decreasing"
    else:
        trend_direction = "stable"

    return {
        "service": service,
        "trend": [
            {"date": d["date"], "cost": d["cost"], "carbon_kg": d["carbon_kg"], "region": d["region"]}
            for d in data
        ],
        "statistics": {
            "average_cost": round(sum(costs) / len(costs), 2),
            "total_cost": round(sum(costs), 2),
            "min_cost": round(min(costs), 2),
            "max_cost": round(max(costs), 2),
            "trend_direction": trend_direction,
        },
    }