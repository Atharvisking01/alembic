from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class EmployeeResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    department_id: Optional[int] = None
    role: str
    status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class EmployeeRoleUpdate(BaseModel):
    role: str


class EmployeeStatusUpdate(BaseModel):
    status: str

