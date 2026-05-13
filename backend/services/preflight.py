"""
Preflight service — read-only AWS checks before executing automation actions.
Validates resources exist, checks state compatibility, and builds before_state snapshots.
"""

from botocore.exceptions import ClientError

from automation_config import get_ec2_client, get_rds_client, get_s3_client
from automation_schemas import ActionPayload


def _extract_name_tag(tags: list[dict] | None) -> str | None:
    if not tags:
        return None
    for tag in tags:
        if tag.get("Key") == "Name":
            return tag.get("Value")
    return None


async def check(payload: ActionPayload, aws_access_key_id: str, aws_secret_access_key: str) -> tuple[bool, list[str], dict]:
    warnings: list[str] = []
    before_state: dict = {}

    try:
        if payload.action == "migrate_ec2":
            target_region = payload.params.get("target_region")
            target_subnet_id = payload.params.get("target_subnet_id")
            target_security_group_ids = payload.params.get("target_security_group_ids")
            target_instance_type = payload.params.get("target_instance_type")
            delete_old_resource = payload.params.get("delete_old_resource", True)

            if not target_region:
                return False, ["Missing params.target_region for migrate_ec2"], {}
            if target_region == payload.region:
                return False, ["params.target_region must differ from the source region"], {}
            if not target_subnet_id:
                return False, ["Missing params.target_subnet_id for migrate_ec2"], {}
            # target_security_group_ids is optional now; if absent we'll create one in target region
            if target_security_group_ids is None:
                warnings.append(
                    "No target_security_group_ids provided: a security group will be created in the target region"
                )
            elif not isinstance(target_security_group_ids, list) or not target_security_group_ids:
                return False, ["params.target_security_group_ids must be a non-empty list when provided"], {}

            ec2 = get_ec2_client(payload.region, aws_access_key_id, aws_secret_access_key)
            response = ec2.describe_instances(InstanceIds=[payload.resource_id])
            reservations = response.get("Reservations", [])
            instances = [i for r in reservations for i in r.get("Instances", [])]
            if not instances:
                return False, ["EC2 instance not found"], {}

            instance = instances[0]
            state = instance.get("State", {}).get("Name")
            instance_type = instance.get("InstanceType")
            name_tag = _extract_name_tag(instance.get("Tags"))

            before_state = {
                "instance_state": state,
                "instance_type": instance_type,
                "name": name_tag,
                "availability_zone": instance.get("Placement", {}).get("AvailabilityZone"),
                "subnet_id": instance.get("SubnetId"),
                "vpc_id": instance.get("VpcId"),
                "key_name": instance.get("KeyName"),
                "security_group_ids": [sg.get("GroupId") for sg in instance.get("SecurityGroups", []) if sg.get("GroupId")],
                "iam_instance_profile": instance.get("IamInstanceProfile"),
                "tags": instance.get("Tags") or [],
                "delete_old_resource": delete_old_resource,
            }

            if not target_instance_type:
                warnings.append("params.target_instance_type was not provided, so the source instance type will be reused")

            if delete_old_resource:
                warnings.append("The source EC2 instance will be terminated after the new target instance is running")

            return True, warnings, before_state

        if payload.action == "migrate_rds":
            target_region = payload.params.get("target_region")
            target_db_identifier = payload.params.get("target_db_identifier")
            target_db_instance_class = payload.params.get("target_db_instance_class")
            target_db_subnet_group_name = payload.params.get("target_db_subnet_group_name")
            target_vpc_security_group_ids = payload.params.get("target_vpc_security_group_ids")
            delete_old_resource = payload.params.get("delete_old_resource", True)

            if not target_region:
                return False, ["Missing params.target_region for migrate_rds"], {}
            if target_region == payload.region:
                return False, ["params.target_region must differ from the source region"], {}
            if not target_db_identifier:
                return False, ["Missing params.target_db_identifier for migrate_rds"], {}
            if not target_db_instance_class:
                return False, ["Missing params.target_db_instance_class for migrate_rds"], {}
            if not target_db_subnet_group_name:
                return False, ["Missing params.target_db_subnet_group_name for migrate_rds"], {}

            rds = get_rds_client(payload.region, aws_access_key_id, aws_secret_access_key)
            response = rds.describe_db_instances(DBInstanceIdentifier=payload.resource_id)
            instances = response.get("DBInstances", [])
            if not instances:
                return False, ["RDS instance not found"], {}

            db_instance = instances[0]
            db_status = db_instance.get("DBInstanceStatus")
            db_class = db_instance.get("DBInstanceClass")
            engine = db_instance.get("Engine")
            deletion_protection = bool(db_instance.get("DeletionProtection", False))

            if engine and engine.startswith("aurora"):
                return False, ["Aurora migration is not supported by this flow yet"], {}

            if db_status != "available":
                return False, ["RDS instance must be available before migration"], {}

            if deletion_protection and delete_old_resource:
                return False, ["Disable deletion protection before deleting the source RDS instance"], {}

            before_state = {
                "db_status": db_status,
                "db_class": db_class,
                "engine": engine,
                "allocated_storage": db_instance.get("AllocatedStorage"),
                "multi_az": db_instance.get("MultiAZ", False),
                "publicly_accessible": db_instance.get("PubliclyAccessible", False),
                "storage_encrypted": db_instance.get("StorageEncrypted", False),
                "db_subnet_group_name": db_instance.get("DBSubnetGroup", {}).get("DBSubnetGroupName"),
                "vpc_security_group_ids": [sg.get("VpcSecurityGroupId") for sg in db_instance.get("VpcSecurityGroups", []) if sg.get("VpcSecurityGroupId")],
                "deletion_protection": deletion_protection,
                "delete_old_resource": delete_old_resource,
            }

            if delete_old_resource:
                warnings.append("The source RDS instance will be deleted after the new target DB is available")

            if target_vpc_security_group_ids and not isinstance(target_vpc_security_group_ids, list):
                return False, ["params.target_vpc_security_group_ids must be a list when provided"], {}

            return True, warnings, before_state

        if payload.action in {"stop_ec2", "start_ec2", "resize_ec2"}:
            ec2 = get_ec2_client(payload.region, aws_access_key_id, aws_secret_access_key)
            response = ec2.describe_instances(InstanceIds=[payload.resource_id])
            reservations = response.get("Reservations", [])
            instances = [i for r in reservations for i in r.get("Instances", [])]
            if not instances:
                return False, ["EC2 instance not found"], {}

            instance = instances[0]
            state = instance.get("State", {}).get("Name")
            instance_type = instance.get("InstanceType")
            name_tag = _extract_name_tag(instance.get("Tags"))

            before_state = {
                "instance_state": state,
                "instance_type": instance_type,
                "name": name_tag,
            }

            if payload.action == "stop_ec2":
                if state == "stopped":
                    return False, ["EC2 instance is already stopped"], {}
                if not name_tag:
                    warnings.append("Instance has no Name tag")

            if payload.action == "start_ec2" and state == "running":
                return False, ["EC2 instance is already running"], {}

            if payload.action == "resize_ec2":
                if "instance_type" not in payload.params:
                    return False, ["Missing params.instance_type for resize_ec2"], {}
                if state == "running":
                    warnings.append(
                        "Instance is running and will be stopped automatically before resizing"
                    )

            return True, warnings, before_state

        if payload.action in {"stop_rds", "start_rds"}:
            rds = get_rds_client(payload.region, aws_access_key_id, aws_secret_access_key)
            response = rds.describe_db_instances(DBInstanceIdentifier=payload.resource_id)
            instances = response.get("DBInstances", [])
            if not instances:
                return False, ["RDS instance not found"], {}

            db_instance = instances[0]
            db_status = db_instance.get("DBInstanceStatus")
            db_class = db_instance.get("DBInstanceClass")

            before_state = {
                "db_status": db_status,
                "db_class": db_class,
            }

            if payload.action == "stop_rds":
                if db_status == "stopped":
                    return False, ["RDS instance is already stopped"], {}
                if db_status != "available":
                    return False, ["RDS must be in available state to stop"], {}

            if payload.action == "start_rds" and db_status != "stopped":
                return False, ["RDS instance must be stopped to start"], {}

            return True, warnings, before_state

        if payload.action == "s3_lifecycle":
            if "rules" not in payload.params:
                return False, ["Missing params.rules for s3_lifecycle"], {}

            s3 = get_s3_client(payload.region, aws_access_key_id, aws_secret_access_key)
            buckets_resp = s3.list_buckets()
            bucket_names = [b["Name"] for b in buckets_resp.get("Buckets", [])]
            if payload.resource_id not in bucket_names:
                return False, ["S3 bucket not found"], {}

            try:
                lifecycle = s3.get_bucket_lifecycle_configuration(Bucket=payload.resource_id)
                rules = lifecycle.get("Rules", [])
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code")
                if code == "NoSuchLifecycleConfiguration":
                    rules = []
                else:
                    return False, [exc.response.get("Error", {}).get("Message", "S3 lifecycle check failed")], {}

            before_state = {"lifecycle_rules": rules}
            return True, warnings, before_state

        return False, ["Unsupported action"], {}

    except ClientError as exc:
        error_message = exc.response.get("Error", {}).get("Message", "AWS preflight error")
        return False, [error_message], {}

