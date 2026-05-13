"""
Automation router — all /automate/* endpoints.
Implements the preview → confirm → rollback pattern for AWS resource actions.

Credentials are fetched from the database (saved via the Profile page)
so that both analytics and automation share a single credential source.
"""

from uuid import UUID

from botocore.exceptions import ClientError
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from automation_config import get_sts_client
from automation_database import get_db
from automation_models import AutomationLog
from automation_schemas import ActionPayload, ActionResult, LogEntry, PreviewResponse
from database import get_credentials
from services import executor, preflight, rollback

# ---------------------------------------------------------------------------
# Re-use the same JWT auth dependency from main.py
# ---------------------------------------------------------------------------
import os
import jwt as pyjwt
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from database import JWT_SECRET, get_user_by_id

_JWT_ALGORITHM = os.environ.get("ALGORITHM", "HS256")
_security = HTTPBearer()


def _get_current_user(credentials: HTTPAuthorizationCredentials = Depends(_security)) -> dict:
    """Decode JWT and return the user dict, or 401."""
    token = credentials.credentials
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[_JWT_ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token payload")
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except pyjwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def _fetch_aws_keys(user_id: str) -> tuple[str, str]:
    """Return (access_key, secret_key) from the database, or raise 400."""
    creds = get_credentials(user_id)
    if not creds:
        raise HTTPException(
            status_code=400,
            detail="No AWS credentials found. Save your keys via the Profile page first.",
        )
    return creds["aws_access_key"], creds["aws_secret_key"]


router = APIRouter(prefix="/automate", tags=["automation"])


@router.get("/health/credentials")
async def check_credentials(user: dict = Depends(_get_current_user)):
    """Verify AWS credentials are valid by calling STS GetCallerIdentity."""
    ak, sk = _fetch_aws_keys(user["id"])
    try:
        sts = get_sts_client(ak, sk)
        identity = sts.get_caller_identity()
        return {
            "status": "valid",
            "account": identity.get("Account"),
            "arn": identity.get("Arn"),
            "user_id": identity.get("UserId"),
        }
    except ClientError as exc:
        error_message = exc.response.get("Error", {}).get("Message", "Invalid AWS credentials")
        raise HTTPException(status_code=401, detail=error_message)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


def _build_preview_message(payload: ActionPayload, before_state: dict) -> str:
    estimated = (
        f" Estimated saving: ${payload.estimated_saving_usd:.2f}/month."
        if payload.estimated_saving_usd is not None
        else ""
    )
    target_region = payload.params.get("target_region")
    delete_old_resource = payload.params.get("delete_old_resource", False)
    migration_note = (
        f" It will be migrated from '{payload.region}' to '{target_region}'"
        f" and the source resource will {'be deleted' if delete_old_resource else 'remain'} after the target is ready."
        if target_region
        else ""
    )
    return (
        f"This will run action '{payload.action}' on resource '{payload.resource_id}' in region '{payload.region}'."
        f" Current state snapshot: {before_state}.{migration_note}{estimated}"
    )


def _recommendation_to_action_payload(recommendation: dict) -> tuple[dict, str]:
    """
    Convert a recommendation dict to an executable action.
    
    Maps recommendation types to AWS actions.
    
    Returns: (action_dict, safety_tag_str)
    """
    resource_id = recommendation.get("resource_id", "")
    resource_type = recommendation.get("resource_type", "EC2")  
    rec_type = recommendation.get("rec_type", "IDLE")
    saving_usd = recommendation.get("saving_usd", 0.0)
    reason = recommendation.get("reason", "")
    safety_tag = recommendation.get("safety_tag", "SAFE")
    
    # Build action object
    action = {
        "resource_type": resource_type,
        "rec_type": rec_type,
        "resource_id": resource_id,
        "reason": reason,
        "estimated_saving": saving_usd,
    }
    
    # Determine action type
    if resource_type == "EC2":
        if rec_type == "IDLE":
            action["action_type"] = "stop_ec2"
            action["description"] = f"Stop idle EC2 instance {resource_id}"
        elif rec_type == "RIGHTSIZE":
            action["action_type"] = "resize_ec2"
            action["description"] = f"Resize EC2 instance {resource_id} to smaller type"
            action["target_instance_type"] = "t3.micro"  # Default
    elif resource_type == "RDS":
        if rec_type == "IDLE":
            action["action_type"] = "stop_rds"
            action["description"] = f"Stop idle RDS instance {resource_id}"
    elif resource_type == "S3":
        if rec_type == "TIER":
            action["action_type"] = "s3_lifecycle"
            action["description"] = f"Apply lifecycle rules to S3 bucket {resource_id}"
    
    return action, safety_tag


def _execute_aws_action(action: dict, user_id: str) -> dict:
    """
    Execute an actual AWS action on the user's resources.
    
    Returns: {"success": bool, "message": str, "action_type": str}
    """
    try:
        from aws_session import get_boto3_session
        
        action_type = action.get("action_type")
        resource_id = action.get("resource_id")
        
        session = get_boto3_session(user_id, "us-east-1")
        
        if action_type == "stop_ec2":
            ec2 = session.client("ec2")
            response = ec2.stop_instances(InstanceIds=[resource_id])
            return {
                "success": True,
                "message": f"✅ EC2 instance {resource_id} stop request sent",
                "action_type": action_type,
                "response": response,
            }
        
        elif action_type == "resize_ec2":
            # Note: Resizing requires stopping the instance first
            ec2 = session.client("ec2")
            target_type = action.get("target_instance_type", "t3.micro")
            
            # Stop instance
            ec2.stop_instances(InstanceIds=[resource_id])
            # Wait for stopped state (simplified - in production use waiter)
            import time
            time.sleep(5)
            # Change instance type
            ec2.modify_instance_attribute(
                InstanceId=resource_id,
                InstanceType={"Value": target_type}
            )
            # Restart instance
            response = ec2.start_instances(InstanceIds=[resource_id])
            return {
                "success": True,
                "message": f"✅ EC2 instance {resource_id} resized to {target_type} and restarted",
                "action_type": action_type,
                "response": response,
            }
        
        elif action_type == "stop_rds":
            rds = session.client("rds")
            response = rds.stop_db_instance(DBInstanceIdentifier=resource_id)
            return {
                "success": True,
                "message": f"✅ RDS instance {resource_id} stop request sent",
                "action_type": action_type,
                "response": response,
            }
        
        elif action_type == "s3_lifecycle":
            s3 = session.client("s3")
            lifecycle_config = {
                "Rules": [
                    {
                        "Id": "tier-30days",
                        "Status": "Enabled",
                        "Prefix": "",
                        "Transitions": [
                            {
                                "Days": 30,
                                "StorageClass": "STANDARD_IA"
                            },
                            {
                                "Days": 90,
                                "StorageClass": "GLACIER"
                            }
                        ]
                    }
                ]
            }
            response = s3.put_bucket_lifecycle_configuration(
                Bucket=resource_id,
                LifecycleConfiguration=lifecycle_config
            )
            return {
                "success": True,
                "message": f"✅ S3 bucket {resource_id} lifecycle rules applied",
                "action_type": action_type,
                "response": response,
            }
        
        else:
            return {
                "success": False,
                "message": f"❌ Unknown action type: {action_type}",
                "action_type": action_type,
            }
    
    except Exception as e:
        return {
            "success": False,
            "message": f"❌ Error executing action: {str(e)}",
            "action_type": action.get("action_type", "unknown"),
            "error": str(e),
        }


@router.post("/execute-recommendation")
async def execute_recommendation(
    recommendation: dict,
    user: dict = Depends(_get_current_user)
):
    """
    Execute a recommendation by performing the actual AWS action.
    
    Takes a recommendation from the optimizer and executes the corresponding
    AWS action (stop instance, resize, apply lifecycle, etc.).
    """
    try:
        # Convert recommendation to action
        action, safety_tag = _recommendation_to_action_payload(recommendation)
        
        # Execute the action
        result = _execute_aws_action(action, user["id"])
        
        return {
            "success": result.get("success", False),
            "message": result.get("message", ""),
            "action_type": result.get("action_type", ""),
            "resource_id": action.get("resource_id", ""),
            "resource_type": action.get("resource_type", ""),
            "estimated_saving": action.get("estimated_saving", 0),
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Failed to execute recommendation: {str(e)}"
        )


def _recommendation_to_action_payload_legacy(recommendation: dict) -> tuple[ActionPayload, str]:
    """
    Convert a recommendation dict from the recommendation engine to an ActionPayload (for legacy endpoint).
    
    Maps recommendation types to AWS actions and enforces safety tags.
    
    Returns: (ActionPayload, safety_tag_str)
    Raises: HTTPException if safety_tag is MANUAL
    """
    resource_id = recommendation.get("resource_id", "")
    resource_type = recommendation.get("resource_type", "EC2")  
    rec_type = recommendation.get("rec_type", "IDLE")
    saving_usd = recommendation.get("saving_usd", 0.0)
    reason = recommendation.get("reason", "")
    safety_tag = recommendation.get("safety_tag", "MANUAL")
    
    # Enforce safety tags at endpoint level
    if safety_tag == "MANUAL":
        raise HTTPException(
            status_code=403,
            detail="This recommendation requires manual review. Automation is disabled."
        )
    
    # Map recommendation to action
    if resource_type == "EC2":
        if rec_type == "IDLE":
            action = "stop_ec2"
            params = {"instance_id": resource_id}
        elif rec_type == "RIGHTSIZE":
            action = "resize_ec2"
            params = {"instance_id": resource_id, "target_instance_type": "t3.micro"}
        else:
            action = "describe_ec2"
            params = {"instance_id": resource_id}
    elif resource_type == "RDS":
        if rec_type == "IDLE":
            action = "stop_rds"
            params = {"db_instance_id": resource_id}
        else:
            action = "describe_rds"
            params = {"db_instance_id": resource_id}
    elif resource_type == "S3":
        if rec_type == "TIER":
            action = "s3_lifecycle"
            params = {
                "bucket_name": resource_id,
                "transitions": [
                    {"days": 30, "storage_class": "STANDARD_IA"},
                    {"days": 90, "storage_class": "GLACIER"}
                ]
            }
        else:
            action = "describe_s3"
            params = {"bucket_name": resource_id}
    else:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown resource type: {resource_type}"
        )
    
    payload = ActionPayload(
        action=action,
        resource_id=resource_id,
        region="us-east-1",  # Default region
        reason=reason,
        estimated_saving_usd=saving_usd,
        params=params,
    )
    
    return payload, safety_tag


@router.post("/from-recommendation", response_model=PreviewResponse)
async def automate_recommendation(
    recommendation: dict,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(_get_current_user)
):
    """
    Convert a recommendation to an automation action and create preview.
    
    Handles safety tag logic:
    - SAFE: Returns preview ready to execute
    - CAUTION: Returns preview with warning for confirmation
    - MANUAL: Rejects with 403
    """
    try:
        payload, safety_tag = _recommendation_to_action_payload_legacy(recommendation)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    
    ak, sk = _fetch_aws_keys(user["id"])
    passed, warnings, before_state = await preflight.check(payload, ak, sk)
    
    log_row = AutomationLog(
        action=payload.action,
        resource_id=payload.resource_id,
        region=payload.region,
        reason=payload.reason,
        estimated_saving_usd=payload.estimated_saving_usd,
        params=payload.params,
        before_state=before_state,
        status="pending" if passed else "failed",
    )
    
    db.add(log_row)
    await db.commit()
    await db.refresh(log_row)
    
    if not passed:
        log_row.error_message = "; ".join(warnings)
        await db.commit()
        raise HTTPException(status_code=400, detail="; ".join(warnings))
    
    # Add safety tag info to warnings
    safety_warnings = []
    if safety_tag == "CAUTION":
        safety_warnings.append(f"⚠️  CAUTION: {safety_tag} - Requires confirmation before execution")
    
    return PreviewResponse(
        log_id=str(log_row.id),
        action=log_row.action,
        resource_id=log_row.resource_id,
        region=log_row.region,
        preview_message=_build_preview_message(payload, before_state),
        before_state=before_state,
        estimated_saving_usd=float(log_row.estimated_saving_usd) if log_row.estimated_saving_usd is not None else None,
        preflight_passed=True,
        preflight_warnings=safety_warnings + warnings,
    )


@router.post("/trigger", response_model=PreviewResponse)
async def trigger_action(payload: ActionPayload, db: AsyncSession = Depends(get_db), user: dict = Depends(_get_current_user)):
    ak, sk = _fetch_aws_keys(user["id"])
    passed, warnings, before_state = await preflight.check(payload, ak, sk)

    log_row = AutomationLog(
        action=payload.action,
        resource_id=payload.resource_id,
        region=payload.region,
        reason=payload.reason,
        estimated_saving_usd=payload.estimated_saving_usd,
        params=payload.params,
        before_state=before_state,
        status="pending" if passed else "failed",
    )

    db.add(log_row)
    await db.commit()
    await db.refresh(log_row)

    if not passed:
        log_row.error_message = "; ".join(warnings)
        await db.commit()
        raise HTTPException(status_code=400, detail=warnings)

    return PreviewResponse(
        log_id=str(log_row.id),
        action=log_row.action,
        resource_id=log_row.resource_id,
        region=log_row.region,
        preview_message=_build_preview_message(payload, before_state),
        before_state=before_state,
        estimated_saving_usd=float(log_row.estimated_saving_usd) if log_row.estimated_saving_usd is not None else None,
        preflight_passed=True,
        preflight_warnings=warnings,
    )


@router.post("/confirm/{log_id}", response_model=ActionResult)
async def confirm_action(log_id: UUID, db: AsyncSession = Depends(get_db), user: dict = Depends(_get_current_user)):
    ak, sk = _fetch_aws_keys(user["id"])

    row = await db.get(AutomationLog, str(log_id))
    if row is None:
        raise HTTPException(status_code=404, detail="Log entry not found")

    if row.status != "pending":
        raise HTTPException(status_code=400, detail=f"Action cannot be confirmed from status '{row.status}'")

    success, after_state, error = await executor.run(row, ak, sk)
    row.after_state = after_state if success else None
    row.status = "success" if success else "failed"
    row.error_message = None if success else error

    await db.commit()

    return ActionResult(
        log_id=str(row.id),
        status=row.status,
        message="Action executed successfully" if success else f"Action execution failed: {error}",
        after_state=row.after_state,
    )


@router.post("/rollback/{log_id}")
async def rollback_action(log_id: UUID, db: AsyncSession = Depends(get_db), user: dict = Depends(_get_current_user)):
    ak, sk = _fetch_aws_keys(user["id"])

    row = await db.get(AutomationLog, str(log_id))
    if row is None:
        raise HTTPException(status_code=404, detail="Log entry not found")

    if row.status != "success":
        raise HTTPException(status_code=400, detail="Only successful actions can be rolled back")

    ok, message = await rollback.run(row, ak, sk)
    if not ok:
        raise HTTPException(status_code=400, detail=message)

    row.status = "rolled_back"
    await db.commit()

    return {"log_id": str(row.id), "message": message}


@router.get("/log", response_model=list[LogEntry])
async def get_log(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(_get_current_user),
):
    query = select(AutomationLog).order_by(AutomationLog.created_at.desc()).limit(limit).offset(offset)
    result = await db.execute(query)
    rows = result.scalars().all()

    return [
        LogEntry(
            id=str(row.id),
            created_at=row.created_at,
            action=row.action,
            resource_id=row.resource_id,
            region=row.region,
            reason=row.reason,
            estimated_saving_usd=float(row.estimated_saving_usd) if row.estimated_saving_usd is not None else None,
            params=row.params or {},
            before_state=row.before_state or {},
            after_state=row.after_state,
            status=row.status,
            error_message=row.error_message,
        )
        for row in rows
    ]

