from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime


class AllocationCreate(BaseModel):
    asset_id: int
    employee_id: int
    department_id: Optional[int] = None
    expected_return_date: Optional[date] = None


class AllocationReturn(BaseModel):
    return_condition_notes: Optional[str] = None


class AllocationResponse(BaseModel):
    id: int
    asset_id: int
    employee_id: int
    employee_name: Optional[str] = None
    asset_name: Optional[str] = None
    asset_tag: Optional[str] = None
    department_id: Optional[int] = None
    allocated_at: Optional[datetime] = None
    expected_return_date: Optional[date] = None
    returned_at: Optional[datetime] = None
    return_condition_notes: Optional[str] = None
    is_active: bool

    class Config:
        from_attributes = True

