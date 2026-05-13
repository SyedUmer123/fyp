"""
Rollback service — best-effort reversal of previously successful automation actions.
Uses before_state and after_state metadata to undo changes.
"""

from botocore.exceptions import ClientError

from automation_config import get_ec2_client, get_rds_client, get_s3_client
from automation_models import AutomationLog


async def run(log_entry: AutomationLog, aws_access_key_id: str, aws_secret_access_key: str) -> tuple[bool, str]:
    action = log_entry.action
    resource_id = log_entry.resource_id
    region = log_entry.region
    before_state = log_entry.before_state or {}
    after_state = log_entry.after_state or {}
    params = log_entry.params or {}

    try:
        if action == "stop_ec2":
            ec2 = get_ec2_client(region, aws_access_key_id, aws_secret_access_key)
            ec2.start_instances(InstanceIds=[resource_id])
            return True, "Rollback complete: EC2 instance started"

        if action == "start_ec2":
            ec2 = get_ec2_client(region, aws_access_key_id, aws_secret_access_key)
            ec2.stop_instances(InstanceIds=[resource_id])
            return True, "Rollback complete: EC2 instance stopped"

        if action == "resize_ec2":
            ec2 = get_ec2_client(region, aws_access_key_id, aws_secret_access_key)
            cur = ec2.describe_instances(InstanceIds=[resource_id])
            state = cur["Reservations"][0]["Instances"][0]["State"]["Name"]
            was_running = state == "running"
            if was_running:
                ec2.stop_instances(InstanceIds=[resource_id])
                ec2.get_waiter("instance_stopped").wait(InstanceIds=[resource_id])
            ec2.modify_instance_attribute(
                InstanceId=resource_id,
                Attribute="instanceType",
                Value=before_state["instance_type"],
            )
            if was_running:
                ec2.start_instances(InstanceIds=[resource_id])
                ec2.get_waiter("instance_running").wait(InstanceIds=[resource_id])
            return True, "Rollback complete: EC2 instance type restored"

        if action == "migrate_ec2":
            target_region = params.get("target_region")
            source_image_id = after_state.get("source_image_id")
            target_instance_id = after_state.get("target_instance_id")
            source_deleted = bool(after_state.get("source_deleted", False))

            if target_region and target_instance_id:
                ec2_target = get_ec2_client(target_region, aws_access_key_id, aws_secret_access_key)
                try:
                    ec2_target.terminate_instances(InstanceIds=[target_instance_id])
                    ec2_target.get_waiter("instance_terminated").wait(InstanceIds=[target_instance_id])
                except ClientError:
                    pass

            if source_deleted:
                if not source_image_id:
                    return False, "Cannot restore source: missing source AMI id"
                ec2_source = get_ec2_client(region, aws_access_key_id, aws_secret_access_key)
                kw = {
                    "ImageId": source_image_id,
                    "InstanceType": before_state["instance_type"],
                    "MinCount": 1, "MaxCount": 1,
                    "SubnetId": before_state["subnet_id"],
                    "SecurityGroupIds": before_state.get("security_group_ids") or [],
                }
                if before_state.get("key_name"):
                    kw["KeyName"] = before_state["key_name"]
                if before_state.get("iam_instance_profile"):
                    kw["IamInstanceProfile"] = before_state["iam_instance_profile"]
                if before_state.get("tags"):
                    kw["TagSpecifications"] = [
                        {"ResourceType": "instance", "Tags": before_state["tags"]},
                        {"ResourceType": "volume", "Tags": before_state["tags"]},
                    ]
                launched = ec2_source.run_instances(**kw)
                rid = launched["Instances"][0]["InstanceId"]
                ec2_source.get_waiter("instance_running").wait(InstanceIds=[rid])

            return True, "Rollback complete: migrated EC2 target removed and source restored"

        if action == "stop_rds":
            rds = get_rds_client(region, aws_access_key_id, aws_secret_access_key)
            rds.start_db_instance(DBInstanceIdentifier=resource_id)
            return True, "Rollback complete: RDS instance started"

        if action == "start_rds":
            rds = get_rds_client(region, aws_access_key_id, aws_secret_access_key)
            rds.stop_db_instance(DBInstanceIdentifier=resource_id)
            return True, "Rollback complete: RDS instance stopped"

        if action == "migrate_rds":
            target_region = params.get("target_region")
            target_db_id = params.get("target_db_identifier")
            source_snapshot_id = after_state.get("source_snapshot_id")
            source_deleted = bool(after_state.get("source_deleted", False))

            if target_region and target_db_id:
                rds_target = get_rds_client(target_region, aws_access_key_id, aws_secret_access_key)
                try:
                    rds_target.delete_db_instance(
                        DBInstanceIdentifier=target_db_id,
                        SkipFinalSnapshot=True,
                        DeleteAutomatedBackups=True,
                    )
                except ClientError:
                    pass

            if source_deleted:
                if not source_snapshot_id:
                    return False, "Cannot restore source RDS: missing snapshot id"
                rds_source = get_rds_client(region, aws_access_key_id, aws_secret_access_key)
                kw = {
                    "DBInstanceIdentifier": resource_id,
                    "DBSnapshotIdentifier": source_snapshot_id,
                    "DBInstanceClass": before_state["db_class"],
                    "DBSubnetGroupName": before_state["db_subnet_group_name"],
                    "PubliclyAccessible": before_state.get("publicly_accessible", False),
                    "MultiAZ": before_state.get("multi_az", False),
                }
                if before_state.get("vpc_security_group_ids"):
                    kw["VpcSecurityGroupIds"] = before_state["vpc_security_group_ids"]
                rds_source.restore_db_instance_from_db_snapshot(**kw)
                rds_source.get_waiter("db_instance_available").wait(DBInstanceIdentifier=resource_id)

            return True, "Rollback complete: migrated RDS target removed and source restored"

        if action == "s3_lifecycle":
            s3 = get_s3_client(region, aws_access_key_id, aws_secret_access_key)
            old_rules = before_state.get("lifecycle_rules", [])
            if not old_rules:
                s3.delete_bucket_lifecycle(Bucket=resource_id)
            else:
                s3.put_bucket_lifecycle_configuration(
                    Bucket=resource_id,
                    LifecycleConfiguration={"Rules": old_rules},
                )
            return True, "Rollback complete: S3 lifecycle configuration restored"

        return False, "Unsupported action"

    except ClientError as exc:
        return False, exc.response.get("Error", {}).get("Message", "Rollback failed")

