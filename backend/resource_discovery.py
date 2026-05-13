"""
Resource discovery module — fetches live AWS resource inventory
(EC2, RDS, S3, account identity) using the user's stored credentials.

Uses aws_session.get_boto3_session() so credentials come from the
Profile-stored encrypted keys (same source as analytics/automation).
"""

from typing import Any
from botocore.exceptions import ClientError
from aws_session import get_boto3_session


def discover_account(user_id: str, region: str = "us-east-1") -> dict[str, Any]:
    """Return AWS account identity via STS."""
    session = get_boto3_session(user_id, region)
    sts = session.client("sts")
    identity = sts.get_caller_identity()
    return {
        "account_id": identity.get("Account", ""),
        "arn": identity.get("Arn", ""),
        "user_id_aws": identity.get("UserId", ""),
    }


def discover_ec2(user_id: str, region: str = "us-east-1") -> list[dict[str, Any]]:
    """Describe all non-terminated EC2 instances in the given region."""
    session = get_boto3_session(user_id, region)
    ec2 = session.client("ec2")

    paginator = ec2.get_paginator("describe_instances")
    filters = [{"Name": "instance-state-name", "Values": ["running", "stopped", "pending", "stopping"]}]

    instances: list[dict[str, Any]] = []
    for page in paginator.paginate(Filters=filters):
        for reservation in page.get("Reservations", []):
            for inst in reservation.get("Instances", []):
                tags = {t["Key"]: t["Value"] for t in inst.get("Tags", [])}
                sg_ids = [sg["GroupId"] for sg in inst.get("SecurityGroups", [])]
                instances.append({
                    "instance_id": inst["InstanceId"],
                    "name": tags.get("Name"),
                    "state": inst["State"]["Name"],
                    "instance_type": inst["InstanceType"],
                    "availability_zone": inst["Placement"]["AvailabilityZone"],
                    "public_ip": inst.get("PublicIpAddress"),
                    "private_ip": inst.get("PrivateIpAddress"),
                    "launch_time": inst["LaunchTime"].isoformat(),
                    "platform": inst.get("PlatformDetails", "Linux/UNIX"),
                    "key_name": inst.get("KeyName"),
                    "vpc_id": inst.get("VpcId"),
                    "subnet_id": inst.get("SubnetId"),
                    "security_groups": sg_ids,
                    "tags": tags,
                })
    return instances


def discover_rds(user_id: str, region: str = "us-east-1") -> list[dict[str, Any]]:
    """Describe all RDS instances in the given region."""
    session = get_boto3_session(user_id, region)
    rds = session.client("rds")

    paginator = rds.get_paginator("describe_db_instances")
    databases: list[dict[str, Any]] = []
    for page in paginator.paginate():
        for db in page.get("DBInstances", []):
            endpoint = db.get("Endpoint", {})
            databases.append({
                "db_identifier": db["DBInstanceIdentifier"],
                "status": db["DBInstanceStatus"],
                "engine": db["Engine"],
                "engine_version": db.get("EngineVersion", ""),
                "instance_class": db["DBInstanceClass"],
                "allocated_storage_gb": db.get("AllocatedStorage", 0),
                "multi_az": db.get("MultiAZ", False),
                "endpoint": endpoint.get("Address", ""),
                "port": endpoint.get("Port", 0),
                "publicly_accessible": db.get("PubliclyAccessible", False),
                "storage_encrypted": db.get("StorageEncrypted", False),
            })
    return databases


def discover_s3(user_id: str, region: str = "us-east-1") -> list[dict[str, Any]]:
    """List all S3 buckets (global) with optional lifecycle rule counts."""
    session = get_boto3_session(user_id, region)
    s3 = session.client("s3")

    response = s3.list_buckets()
    buckets: list[dict[str, Any]] = []

    for bucket in response.get("Buckets", []):
        name = bucket["Name"]
        creation_date = bucket["CreationDate"].isoformat()

        # Get bucket region
        bucket_region = region
        try:
            loc = s3.get_bucket_location(Bucket=name)
            bucket_region = loc.get("LocationConstraint") or "us-east-1"
        except ClientError:
            pass

        # Get lifecycle rule count
        lifecycle_rules_count = 0
        try:
            lc = s3.get_bucket_lifecycle_configuration(Bucket=name)
            lifecycle_rules_count = len(lc.get("Rules", []))
        except ClientError:
            pass  # No lifecycle config or access denied

        buckets.append({
            "bucket_name": name,
            "creation_date": creation_date,
            "region": bucket_region,
            "lifecycle_rules_count": lifecycle_rules_count,
        })

    return buckets


def discover_all(user_id: str, region: str = "us-east-1") -> dict[str, Any]:
    """
    Run all discovery functions and return a combined result.
    Partial failures are captured in the 'errors' list.
    """
    result: dict[str, Any] = {
        "account": None,
        "region": region,
        "ec2_instances": [],
        "rds_instances": [],
        "s3_buckets": [],
        "errors": [],
        "summary": {},
    }

    # Account
    try:
        result["account"] = discover_account(user_id, region)
    except ClientError as e:
        result["errors"].append(f"Account discovery failed: {e.response['Error']['Message']}")
    except ValueError as e:
        result["errors"].append(str(e))

    # EC2
    try:
        result["ec2_instances"] = discover_ec2(user_id, region)
    except ClientError as e:
        result["errors"].append(f"EC2 discovery failed: {e.response['Error']['Message']}")

    # RDS
    try:
        result["rds_instances"] = discover_rds(user_id, region)
    except ClientError as e:
        result["errors"].append(f"RDS discovery failed: {e.response['Error']['Message']}")

    # S3
    try:
        result["s3_buckets"] = discover_s3(user_id, region)
    except ClientError as e:
        result["errors"].append(f"S3 discovery failed: {e.response['Error']['Message']}")

    # Summary
    ec2 = result["ec2_instances"]
    rds = result["rds_instances"]
    result["summary"] = {
        "total_ec2": len(ec2),
        "ec2_running": sum(1 for i in ec2 if i["state"] == "running"),
        "ec2_stopped": sum(1 for i in ec2 if i["state"] == "stopped"),
        "total_rds": len(rds),
        "rds_available": sum(1 for d in rds if d["status"] == "available"),
        "rds_stopped": sum(1 for d in rds if d["status"] == "stopped"),
        "total_s3": len(result["s3_buckets"]),
    }

    return result
