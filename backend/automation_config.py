"""
Automation-specific configuration.
Provides pydantic-settings based config and boto3 client factories
for the automation subsystem (EC2, RDS, S3 actions).

Credentials are supplied explicitly by the caller (fetched from the
database via the Profile page) rather than read from environment
variables, so that both analytics and automation share a single
credential source.
"""

from functools import lru_cache

import boto3
from pydantic_settings import BaseSettings, SettingsConfigDict


class AutomationSettings(BaseSettings):
    aws_default_region: str = "us-east-1"
    automation_database_url: str = "sqlite+aiosqlite:///./automation.db"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_automation_settings() -> AutomationSettings:
    return AutomationSettings()


automation_settings = get_automation_settings()


def _client_kwargs(region_name: str, aws_access_key_id: str, aws_secret_access_key: str) -> dict:
    return {
        "region_name": region_name,
        "aws_access_key_id": aws_access_key_id,
        "aws_secret_access_key": aws_secret_access_key,
    }


# Region-aware accessors for automation actions.
def get_ec2_client(region_name: str, aws_access_key_id: str, aws_secret_access_key: str):
    return boto3.client("ec2", **_client_kwargs(region_name, aws_access_key_id, aws_secret_access_key))


def get_rds_client(region_name: str, aws_access_key_id: str, aws_secret_access_key: str):
    return boto3.client("rds", **_client_kwargs(region_name, aws_access_key_id, aws_secret_access_key))


def get_s3_client(region_name: str, aws_access_key_id: str, aws_secret_access_key: str):
    return boto3.client("s3", **_client_kwargs(region_name, aws_access_key_id, aws_secret_access_key))


def get_sts_client(aws_access_key_id: str, aws_secret_access_key: str, region_name: str | None = None):
    if region_name is None:
        region_name = automation_settings.aws_default_region
    return boto3.client("sts", **_client_kwargs(region_name, aws_access_key_id, aws_secret_access_key))
