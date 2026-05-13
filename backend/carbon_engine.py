from codecarbon import EmissionsTracker
from typing import Dict, Iterable

REGION_EMISSION_MULTIPLIER = {
    "us-east-1": 1.0,
    "us-west-2": 1.05,
    "eu-west-1": 0.95,
    "ap-southeast-1": 1.1,
}

SERVICE_CARBON_FACTORS = {
    "EC2": 0.00052,  # kgCO2 per instance-hour
    "RDS": 0.00038,  # kgCO2 per instance-hour
    "S3": 0.000017,  # kgCO2 per GB-day
}


def calculate_carbon_for_row(record: Dict, region: str = "us-east-1") -> float:
    """Estimate kg CO2 for one usage record."""
    multiplier = REGION_EMISSION_MULTIPLIER.get(region, 1.0)
    service = record.get("service")
    usage = float(record.get("usage", 0.0))
    factor = SERVICE_CARBON_FACTORS.get(service, 0.0001)
    return round(usage * factor * multiplier, 6)


def estimate_carbon_kg(usage_data: Iterable[Dict], region: str = "us-east-1") -> float:
    import os
    output_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "codecarbon_output")
    os.makedirs(output_dir, exist_ok=True)

    total_kg = 0.0
    tracker = None
    try:
        tracker = EmissionsTracker(
            project_name="cloudbuddy-carbon",
            output_dir=output_dir,
            log_level="WARNING",
        )
        tracker.start()
        for record in usage_data:
            total_kg += calculate_carbon_for_row(record, region=region)
    except Exception as e:
        print(f"[CodeCarbon] Non-fatal tracking error: {e}")
    finally:
        if tracker:
            try:
                tracker.stop()
            except Exception:
                pass

    return round(total_kg, 6)