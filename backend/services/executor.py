"""
Executor service — performs the actual AWS mutations.
Handles EC2 stop/start/resize/migrate, RDS stop/start/migrate, and S3 lifecycle.
"""

from botocore.exceptions import ClientError
from uuid import uuid4

from automation_config import get_ec2_client, get_rds_client, get_s3_client
from automation_models import AutomationLog


def _extract_instances(response: dict) -> list[dict]:
    reservations = response.get("Reservations", [])
    return [instance for r in reservations for instance in r.get("Instances", [])]


def _copy_tags(tags: list[dict] | None) -> list[dict]:
    return [t for t in (tags or []) if t.get("Key") and not t["Key"].startswith("aws:")]


async def run(log_entry: AutomationLog, aws_access_key_id: str, aws_secret_access_key: str) -> tuple[bool, dict, str | None]:
    action = log_entry.action
    resource_id = log_entry.resource_id
    region = log_entry.region
    params = log_entry.params or {}

    try:
        if action == "stop_ec2":
            ec2 = get_ec2_client(region, aws_access_key_id, aws_secret_access_key)
            ec2.stop_instances(InstanceIds=[resource_id])
            ec2.get_waiter("instance_stopped").wait(InstanceIds=[resource_id])
            return True, {"instance_state": "stopped"}, None

        if action == "start_ec2":
            ec2 = get_ec2_client(region, aws_access_key_id, aws_secret_access_key)
            ec2.start_instances(InstanceIds=[resource_id])
            ec2.get_waiter("instance_running").wait(InstanceIds=[resource_id])
            return True, {"instance_state": "running"}, None

        if action == "resize_ec2":
            ec2 = get_ec2_client(region, aws_access_key_id, aws_secret_access_key)
            desc = ec2.describe_instances(InstanceIds=[resource_id])
            instances = _extract_instances(desc)
            if not instances:
                return False, {}, "EC2 instance not found"
            cur = instances[0].get("State", {}).get("Name")
            was_running = cur == "running"
            if was_running:
                ec2.stop_instances(InstanceIds=[resource_id])
                ec2.get_waiter("instance_stopped").wait(InstanceIds=[resource_id])
            ec2.modify_instance_attribute(InstanceId=resource_id, Attribute="instanceType", Value=params["instance_type"])
            restarted = False
            if was_running and params.get("restart_after_resize", True):
                ec2.start_instances(InstanceIds=[resource_id])
                ec2.get_waiter("instance_running").wait(InstanceIds=[resource_id])
                restarted = True
            return True, {"instance_type": params["instance_type"], "previous_state": cur, "restarted": restarted}, None

        if action == "stop_rds":
            rds = get_rds_client(region, aws_access_key_id, aws_secret_access_key)
            rds.stop_db_instance(DBInstanceIdentifier=resource_id)
            return True, {"db_status": "stopping"}, None

        if action == "start_rds":
            rds = get_rds_client(region, aws_access_key_id, aws_secret_access_key)
            rds.start_db_instance(DBInstanceIdentifier=resource_id)
            return True, {"db_status": "starting"}, None

        if action == "s3_lifecycle":
            s3 = get_s3_client(region, aws_access_key_id, aws_secret_access_key)
            s3.put_bucket_lifecycle_configuration(Bucket=resource_id, LifecycleConfiguration={"Rules": params["rules"]})
            return True, {"lifecycle_rules": params["rules"]}, None

        if action == "migrate_ec2":
            return await _migrate_ec2(log_entry, params, resource_id, region, aws_access_key_id, aws_secret_access_key)

        if action == "migrate_rds":
            return await _migrate_rds(log_entry, params, resource_id, region, aws_access_key_id, aws_secret_access_key)

        return False, {}, "Unsupported action"

    except ClientError as exc:
        return False, {}, exc.response.get("Error", {}).get("Message", "AWS execution error")


async def _migrate_ec2(log_entry, params, resource_id, region, aws_access_key_id, aws_secret_access_key):
    target_region = params["target_region"]
    delete_old = bool(params.get("delete_old_resource", True))
    target_type = params.get("target_instance_type") or log_entry.before_state.get("instance_type")
    target_subnet = params["target_subnet_id"]
    target_sgs = params.get("target_security_group_ids")
    src_name = params.get("source_image_name") or f"cb-src-{resource_id}-{uuid4().hex[:8]}"
    tgt_name = params.get("target_image_name") or f"cb-tgt-{resource_id}-{uuid4().hex[:8]}"

    ec2_src = get_ec2_client(region, aws_access_key_id, aws_secret_access_key)
    desc = ec2_src.describe_instances(InstanceIds=[resource_id])
    instances = _extract_instances(desc)
    if not instances:
        return False, {}, "EC2 instance not found"
    src_inst = instances[0]
    tags = _copy_tags(src_inst.get("Tags"))

    img = ec2_src.create_image(InstanceId=resource_id, Name=src_name, NoReboot=bool(params.get("no_reboot", True)))
    src_ami = img["ImageId"]
    ec2_src.get_waiter("image_available").wait(ImageIds=[src_ami])

    ec2_tgt = get_ec2_client(target_region, aws_access_key_id, aws_secret_access_key)
    if not target_sgs:
        try:
            sub = ec2_tgt.describe_subnets(SubnetIds=[target_subnet])
            vpc_id = sub["Subnets"][0]["VpcId"] if sub.get("Subnets") else None
            if not vpc_id:
                return False, {}, "Target subnet not found"
        except ClientError as e:
            return False, {}, f"Subnet error: {e.response['Error']['Message']}"
        sg_name = params.get("auto_sg_name") or f"cb-sg-{uuid4().hex[:6]}"
        try:
            sg = ec2_tgt.create_security_group(GroupName=sg_name, Description="CloudBuddy auto SG", VpcId=vpc_id)
            target_sgs = [sg["GroupId"]]
            try:
                ec2_tgt.create_tags(Resources=target_sgs, Tags=[{"Key": "CreatedBy", "Value": "cloudbuddy"}])
            except ClientError:
                pass
        except ClientError as e:
            return False, {}, f"SG creation failed: {e.response['Error']['Message']}"

    cp = ec2_tgt.copy_image(SourceImageId=src_ami, SourceRegion=region, Name=tgt_name)
    tgt_ami = cp["ImageId"]
    ec2_tgt.get_waiter("image_available").wait(ImageIds=[tgt_ami])

    kw = {"ImageId": tgt_ami, "InstanceType": target_type, "MinCount": 1, "MaxCount": 1, "SubnetId": target_subnet, "SecurityGroupIds": target_sgs}
    if params.get("target_key_name"):
        kw["KeyName"] = params["target_key_name"]
    if src_inst.get("IamInstanceProfile"):
        kw["IamInstanceProfile"] = src_inst["IamInstanceProfile"]
    if tags:
        kw["TagSpecifications"] = [{"ResourceType": "instance", "Tags": tags}, {"ResourceType": "volume", "Tags": tags}]

    launched = ec2_tgt.run_instances(**kw)
    tgt_id = launched["Instances"][0]["InstanceId"]
    ec2_tgt.get_waiter("instance_running").wait(InstanceIds=[tgt_id])

    if delete_old:
        ec2_src.terminate_instances(InstanceIds=[resource_id])
        ec2_src.get_waiter("instance_terminated").wait(InstanceIds=[resource_id])

    return True, {"source_region": region, "target_region": target_region, "source_image_id": src_ami, "target_image_id": tgt_ami, "target_instance_id": tgt_id, "source_deleted": delete_old, "target_instance_type": target_type}, None


async def _migrate_rds(log_entry, params, resource_id, region, aws_access_key_id, aws_secret_access_key):
    target_region = params["target_region"]
    delete_old = bool(params.get("delete_old_resource", True))
    tgt_id = params["target_db_identifier"]
    tgt_class = params["target_db_instance_class"]
    tgt_subnet = params["target_db_subnet_group_name"]
    tgt_sgs = params.get("target_vpc_security_group_ids")
    src_snap = params.get("source_snapshot_id") or f"cb-src-{resource_id}-{uuid4().hex[:8]}"
    tgt_snap = params.get("target_snapshot_id") or f"cb-tgt-{resource_id}-{uuid4().hex[:8]}"

    rds_src = get_rds_client(region, aws_access_key_id, aws_secret_access_key)
    desc = rds_src.describe_db_instances(DBInstanceIdentifier=resource_id)
    if not desc.get("DBInstances"):
        return False, {}, "RDS instance not found"
    src_inst = desc["DBInstances"][0]

    snap = rds_src.create_db_snapshot(DBSnapshotIdentifier=src_snap, DBInstanceIdentifier=resource_id)
    src_arn = snap["DBSnapshot"]["DBSnapshotArn"]
    rds_src.get_waiter("db_snapshot_available").wait(DBSnapshotIdentifier=src_snap)

    rds_tgt = get_rds_client(target_region, aws_access_key_id, aws_secret_access_key)
    rds_tgt.copy_db_snapshot(SourceDBSnapshotIdentifier=src_arn, TargetDBSnapshotIdentifier=tgt_snap, SourceRegion=region)
    rds_tgt.get_waiter("db_snapshot_available").wait(DBSnapshotIdentifier=tgt_snap)

    restore_kw = {"DBInstanceIdentifier": tgt_id, "DBSnapshotIdentifier": tgt_snap, "DBInstanceClass": tgt_class, "DBSubnetGroupName": tgt_subnet, "PubliclyAccessible": params.get("publicly_accessible", src_inst.get("PubliclyAccessible", False)), "MultiAZ": params.get("multi_az", src_inst.get("MultiAZ", False))}
    if tgt_sgs:
        restore_kw["VpcSecurityGroupIds"] = tgt_sgs
    rds_tgt.restore_db_instance_from_db_snapshot(**restore_kw)
    rds_tgt.get_waiter("db_instance_available").wait(DBInstanceIdentifier=tgt_id)

    if delete_old:
        rds_src.delete_db_instance(DBInstanceIdentifier=resource_id, SkipFinalSnapshot=True, DeleteAutomatedBackups=bool(params.get("delete_automated_backups", True)))
        rds_src.get_waiter("db_instance_deleted").wait(DBInstanceIdentifier=resource_id)

    return True, {"source_region": region, "target_region": target_region, "source_snapshot_id": src_snap, "target_snapshot_id": tgt_snap, "target_db_identifier": tgt_id, "source_deleted": delete_old}, None

