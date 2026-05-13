"""
Pydantic schemas for the automation API.
Defines request/response shapes for trigger, confirm, rollback, and log endpoints.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class ActionPayload(BaseModel):
    action: Literal[
        "stop_ec2",
        "start_ec2",
        "resize_ec2",
        "migrate_ec2",
        "stop_rds",
        "start_rds",
        "migrate_rds",
        "s3_lifecycle",
    ]
    resource_id: str
    region: str
    reason: str
    estimated_saving_usd: float | None = None
    params: dict = Field(default_factory=dict)


class PreviewResponse(BaseModel):
    log_id: str
    action: str
    resource_id: str
    region: str
    preview_message: str
    before_state: dict
    estimated_saving_usd: float | None
    preflight_passed: bool
    preflight_warnings: list[str]


class ConfirmRequest(BaseModel):
    pass


class ActionResult(BaseModel):
    log_id: str
    status: str
    message: str
    after_state: dict | None


class LogEntry(BaseModel):
    id: str
    created_at: datetime
    action: str
    resource_id: str
    region: str
    reason: str
    estimated_saving_usd: float | None
    params: dict
    before_state: dict
    after_state: dict | None
    status: str
    error_message: str | None

    class Config:
        from_attributes = True
