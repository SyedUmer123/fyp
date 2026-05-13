"""
AWS session helper for CloudBuddy.
Retrieves decrypted credentials from the database and returns a configured
Boto3 session for a given user.
"""

import boto3
from database import get_credentials


def get_boto3_session(user_id: str, region: str = "us-east-1") -> boto3.Session:
    """
    Build and return a Boto3 session using the stored AWS credentials
    for the specified user.

    Raises:
        ValueError: If no credentials are stored for the user.
    """
    creds = get_credentials(user_id)
    if not creds:
        raise ValueError(f"No AWS credentials stored for user {user_id}")

    return boto3.Session(
        aws_access_key_id=creds["aws_access_key"],
        aws_secret_access_key=creds["aws_secret_key"],
        region_name=region,
    )


def test_aws_connection(user_id: str) -> dict:
    """
    Verify that the stored credentials are valid by calling STS GetCallerIdentity.

    Returns a dict with account info on success or raises on failure.
    """
    session = get_boto3_session(user_id)
    sts = session.client("sts")
    identity = sts.get_caller_identity()
    return {
        "success": True,
        "account": identity.get("Account"),
        "arn": identity.get("Arn"),
        "user_id": identity.get("UserId"),
    }
