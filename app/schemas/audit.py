from pydantic import BaseModel
from typing import Optional, List
from datetime import date, datetime


class AuditCycleCreate(BaseModel):
    scope_department_id: Optional[int] = None
    scope_location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class AuditCycleResponse(BaseModel):
    id: int
    scope_department_id: Optional[int] = None
    scope_location: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: str
    created_by: int
    closed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AuditAuditorAdd(BaseModel):
    auditor_ids: List[int]


class AuditItemUpdate(BaseModel):
    result: str  # 'verified', 'missing', 'damaged'
    note: Optional[str] = None


class AuditItemResponse(BaseModel):
    id: int
    audit_cycle_id: int
    asset_id: int
    asset_tag: Optional[str] = None
    asset_name: Optional[str] = None
    result: str
    note: Optional[str] = None
    checked_by: Optional[int] = None
    checked_at: Optional[datetime] = None

    class Config:
        from_attributes = True
