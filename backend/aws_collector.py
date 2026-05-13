from datetime import date, timedelta
from typing import Dict, List, Optional

import boto3

from crud import get_session, fetch_user_credentials
from database import decrypt

SERVICE_FILTERS = {
    "EC2": "Amazon Elastic Compute Cloud",
    "RDS": "Amazon Relational Database Service",
    "S3": "Amazon Simple Storage Service",
}

USAGE_UNITS = {
    "EC2": "InstanceHours",
    "RDS": "InstanceHours",
    "S3": "StorageGB",
}


class AWSCollector:
    """AWS service layer that builds a Boto3 session and retrieves forecasts / usage."""

    def __init__(self, user_id: str, region: str = "us-east-1"):
        self.user_id = user_id
        self.region = region
        self.session = self._build_session()
        self.ce = self.session.client("ce", region_name=region)

    def _build_session(self) -> boto3.Session:
        with get_session() as session:
            creds = fetch_user_credentials(session, self.user_id)
        if not creds:
            raise ValueError(f"No AWS credentials found for user {self.user_id}")

        return boto3.Session(
            aws_access_key_id=decrypt(creds["aws_access_key"]),
            aws_secret_access_key=decrypt(creds["aws_secret_key"]),
            region_name=self.region,
        )

    def get_cost_forecast(
        self,
        service: str,
        start_date: date,
        end_date: date,
    ) -> List[Dict[str, Optional[float]]]:
        """Return daily cost forecast rows for a single service."""
        if service not in SERVICE_FILTERS:
            raise ValueError(f"Unsupported service: {service}")

        result = self.ce.get_cost_forecast(
            TimePeriod={
                "Start": start_date.isoformat(),
                "End": end_date.isoformat(),
            },
            Metric="UNBLENDED_COST",
            Granularity="DAILY",
            Filter={
                "Dimensions": {
                    "Key": "SERVICE",
                    "Values": [SERVICE_FILTERS[service]],
                }
            },
            PredictionIntervalLevel=80,
        )

        rows = []
        for item in result.get("ForecastResultsByTime", []):
            rows.append(
                {
                    "forecast_date": date.fromisoformat(item["TimePeriod"]["Start"]),
                    "service": service,
                    "mean_value": float(item.get("MeanValue", 0.0)),
                    "lower_bound": float(item.get("PredictionIntervalLowerBound", 0.0)),
                    "upper_bound": float(item.get("PredictionIntervalUpperBound", 0.0)),
                }
            )
        return rows

    def get_daily_usage_metrics(
        self,
        service: str,
        start_date: date,
        end_date: date,
    ) -> List[Dict[str, Optional[float]]]:
        """Fetch daily usage and cost metrics for a service from Cost Explorer."""
        if service not in SERVICE_FILTERS:
            raise ValueError(f"Unsupported service: {service}")

        response = self.ce.get_cost_and_usage(
            TimePeriod={
                "Start": start_date.isoformat(),
                "End": end_date.isoformat(),
            },
            Granularity="DAILY",
            Metrics=["UnblendedCost", "UsageQuantity"],
            Filter={
                "Dimensions": {
                    "Key": "SERVICE",
                    "Values": [SERVICE_FILTERS[service]],
                }
            },
        )

        rows = []
        for row in response.get("ResultsByTime", []):
            total = row.get("Total", {})
            cost = float(total.get("UnblendedCost", {}).get("Amount", 0.0))
            usage = float(total.get("UsageQuantity", {}).get("Amount", 0.0))
            rows.append(
                {
                    "date": date.fromisoformat(row["TimePeriod"]["Start"]),
                    "service": service,
                    "cost": cost,
                    "usage": usage,
                    "usage_units": USAGE_UNITS[service],
                }
            )
        return rows


def collect_service_forecasts(
    user_id: str,
    region: str = "us-east-1",
    days: int = 30,
) -> Dict[str, List[Dict[str, Optional[float]]]]:
    collector = AWSCollector(user_id, region)
    start_date = date.today() + timedelta(days=1)
    end_date = start_date + timedelta(days=days)
    return {
        service: collector.get_cost_forecast(service, start_date, end_date)
        for service in SERVICE_FILTERS
    }


def collect_service_usage(
    user_id: str,
    region: str = "us-east-1",
    days: int = 30,
) -> Dict[str, List[Dict[str, Optional[float]]]]:
    collector = AWSCollector(user_id, region)
    end_date = date.today()
    start_date = end_date - timedelta(days=days)
    return {
        service: collector.get_daily_usage_metrics(service, start_date, end_date)
        for service in SERVICE_FILTERS
    }
