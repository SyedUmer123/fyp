"""
Actions module for executing AWS cost optimization actions.

PHASE 3 SHELL: Placeholder logic for AWS action execution.
Teammates implement actual boto3 calls inside execute_aws_action().

FIX: Removed imports of non-existent `crud`, `models`, and `aws_session` modules.
     Now uses database.py helpers directly (create_audit_log, update_audit_log,
     get_audit_log_by_id, get_credentials) which match the SQLite stack.
"""

from typing import Dict, Any
from datetime import datetime
import json

from database import (
    create_audit_log,
    update_audit_log,
    get_audit_log_by_id,
    get_credentials,
)


def execute_aws_action(
    user_id: str,
    action_type: str,
    resource_id: str,
    parameters: Dict[str, Any] | None = None,
) -> Dict[str, Any]:
    """
    Execute a cost optimization action on AWS resources.

    SUPPORTED ACTION TYPES (implement in order):
      terminate_instance  – ec2.terminate_instances
      stop_instance       – ec2.stop_instances
      resize_instance     – stop → modify → start
      enable_s3_intelligent_tiering
      delete_s3_bucket_versions
      purchase_rds_reservation

    Every call creates an audit_log row immediately, then updates it
    to "success" or "failed" after the AWS call completes.
    """
    details_dict = {
        "action_type": action_type,
        "resource_id": resource_id,
        "parameters": parameters or {},
        "initiated_at": datetime.utcnow().isoformat(),
    }

    # Create audit log entry immediately (status=pending)
    log = create_audit_log(
        user_id=user_id,
        action_type=action_type,
        resource_id=resource_id,
        status="pending",
        details=json.dumps(details_dict),
    )
    audit_log_id = log["id"]

    try:
        # ── Fetch credentials ────────────────────────────────────────────────
        credentials = get_credentials(user_id)
        if not credentials:
            raise Exception("AWS credentials not found. Please configure them on the Profile page first.")

        # ── TODO: Get boto3 session ──────────────────────────────────────────
        # Uncomment when aws_session.py is implemented:
        #
        # from aws_session import get_boto3_session
        # boto3_session = get_boto3_session(
        #     access_key=credentials["aws_access_key"],
        #     secret_key=credentials["aws_secret_key"],
        # )

        # ── TODO: Execute action by type ────────────────────────────────────
        if action_type == "terminate_instance":
            # ec2 = boto3_session.client("ec2")
            # response = ec2.terminate_instances(InstanceIds=[resource_id])
            pass

        elif action_type == "stop_instance":
            # ec2 = boto3_session.client("ec2")
            # response = ec2.stop_instances(InstanceIds=[resource_id])
            pass

        elif action_type == "resize_instance":
            # new_type = (parameters or {}).get("new_instance_type", "t3.medium")
            # ec2 = boto3_session.client("ec2")
            # ec2.stop_instances(InstanceIds=[resource_id])
            # ec2.modify_instance_attribute(InstanceId=resource_id, InstanceType={"Value": new_type})
            # ec2.start_instances(InstanceIds=[resource_id])
            pass

        elif action_type == "enable_s3_intelligent_tiering":
            # s3 = boto3_session.client("s3")
            # s3.put_intelligent_tiering_configuration(...)
            pass

        elif action_type == "purchase_rds_reservation":
            # rds = boto3_session.client("rds")
            # rds.purchase_reserved_db_instances_offering(...)
            pass

        else:
            raise ValueError(f"Unknown action type: '{action_type}'")

        # ── Update audit log → success ───────────────────────────────────────
        success_details = {**details_dict, "status": "success", "completed_at": datetime.utcnow().isoformat()}
        update_audit_log(log_id=audit_log_id, status="success", details=json.dumps(success_details))

        return {
            "success": True,
            "audit_log_id": audit_log_id,
            "message": f"Action '{action_type}' executed successfully for resource '{resource_id}'",
            "details": {"action_type": action_type, "resource_id": resource_id},
        }

    except Exception as e:
        error_details = {**details_dict, "status": "failed", "error_message": str(e), "failed_at": datetime.utcnow().isoformat()}
        update_audit_log(log_id=audit_log_id, status="failed", details=json.dumps(error_details))
        return {
            "success": False,
            "audit_log_id": audit_log_id,
            "message": f"Action '{action_type}' failed: {str(e)}",
            "details": {"action_type": action_type, "resource_id": resource_id, "error": str(e)},
        }


def validate_action_prerequisites(user_id: str, action_type: str, resource_id: str) -> Dict[str, Any]:
    """Check credentials exist before attempting an action."""
    issues = []
    if not get_credentials(user_id):
        issues.append("AWS credentials not configured")
        return {"valid": False, "issues": issues}
    # TODO: test credentials via sts.get_caller_identity() and check IAM permissions
    return {"valid": True, "issues": []}


def get_action_status(user_id: str, audit_log_id: str) -> Dict[str, Any]:
    """Return the current status of an action from the audit log."""
    log_data = get_audit_log_by_id(audit_log_id)
    if not log_data:
        return {"success": False, "message": "Audit log not found"}
    if log_data["user_id"] != user_id:
        return {"success": False, "message": "Unauthorized"}

    details = {}
    if log_data.get("details"):
        try:
            details = json.loads(log_data["details"])
        except json.JSONDecodeError:
            pass

    return {
        "success": True,
        "audit_log_id": audit_log_id,
        "status": log_data["status"],
        "action_type": log_data["action_type"],
        "resource_id": log_data["resource_id"],
        "timestamp": log_data["timestamp"],
        "details": details,
    }