import csv
import random
from datetime import datetime, timedelta

def generate_sample_cur_csv() -> str:
    """Generate synthetic AWS CUR data matching realistic format"""
    
    services = ["EC2", "S3", "RDS", "Lambda", "DynamoDB", "CloudFront", "VPC"]
    regions = ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1"]
    
    rows = []
    
    # Add header
    header = ["Date", "Service", "Region", "ResourceId", "UsageType", "Usage", "Cost", "Currency"]
    rows.append(header)
    
    # Generate 100 sample records
    base_date = datetime.now() - timedelta(days=30)
    
    ec2_instances = [f"i-{random.randint(100000, 999999):06d}" for _ in range(15)]
    s3_buckets = [f"bucket-{i}" for i in range(8)]
    rds_instances = [f"prod-db-{i}" for i in range(5)]
    
    # EC2 costs (compute heavy)
    for day_offset in range(30):
        for instance_id in ec2_instances:
            date = base_date + timedelta(days=day_offset)
            cost = round(random.uniform(2.5, 12.0), 2)
            rows.append([
                date.strftime("%Y-%m-%d"),
                "EC2",
                random.choice(regions),
                instance_id,
                "RunInstances",
                str(round(random.uniform(0.5, 24), 2)),
                str(cost),
                "USD"
            ])
    
    # S3 costs (storage)
    for day_offset in range(30):
        for bucket in s3_buckets:
            date = base_date + timedelta(days=day_offset)
            # S3 costs are much lower per unit
            cost = round(random.uniform(0.5, 3.0), 2)
            rows.append([
                date.strftime("%Y-%m-%d"),
                "S3",
                random.choice(regions),
                bucket,
                "GetObject",
                str(round(random.uniform(10, 100), 2)),
                str(cost),
                "USD"
            ])
    
    # RDS costs (database)
    for day_offset in range(30):
        for db_instance in rds_instances:
            date = base_date + timedelta(days=day_offset)
            cost = round(random.uniform(3.0, 8.0), 2)
            rows.append([
                date.strftime("%Y-%m-%d"),
                "RDS",
                random.choice(regions),
                db_instance,
                "RunDBInstance",
                "24",
                str(cost),
                "USD"
            ])
    
    # Lambda costs (low volume)
    for day_offset in range(30):
        date = base_date + timedelta(days=day_offset)
        cost = round(random.uniform(0.1, 0.5), 2)
        rows.append([
            date.strftime("%Y-%m-%d"),
            "Lambda",
            random.choice(regions),
            f"function-name",
            "Invocation",
            str(random.randint(1000, 10000)),
            str(cost),
            "USD"
        ])
    
    # CloudFront costs
    for day_offset in range(30):
        date = base_date + timedelta(days=day_offset)
        cost = round(random.uniform(1.0, 4.0), 2)
        rows.append([
            date.strftime("%Y-%m-%d"),
            "CloudFront",
            "GLOBAL",
            f"distribution-id",
            "DataTransferOut",
            str(round(random.uniform(100, 500), 2)),
            str(cost),
            "USD"
        ])
    
    # Convert to CSV string
    csv_content = []
    for row in rows:
        csv_content.append(",".join(str(cell) for cell in row))
    
    return "\n".join(csv_content)


if __name__ == "__main__":
    csv_data = generate_sample_cur_csv()
    with open("sample_cur.csv", "w") as f:
        f.write(csv_data)
    print("Sample CUR data generated: sample_cur.csv")
