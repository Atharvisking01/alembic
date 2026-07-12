from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class DepartmentCreate(BaseModel):
    name: str
    parent_department_id: Optional[int] = None
    head_employee_id: Optional[int] = None
    status: Optional[str] = "active"


class DepartmentUpdate(BaseModel):
    name: Optional[str] = None
    parent_department_id: Optional[int] = None
    head_employee_id: Optional[int] = None
    status: Optional[str] = None


class DepartmentResponse(BaseModel):
    id: int
    name: str
    parent_department_id: Optional[int] = None
    head_employee_id: Optional[int] = None
    status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
