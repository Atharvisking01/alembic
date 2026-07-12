from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class MaintenanceRequestCreate(BaseModel):
    asset_id: int
    issue_description: Optional[str] = None
    priority: Optional[str] = "medium"


class MaintenanceRequestResponse(BaseModel):
    id: int
    asset_id: int
    raised_by: int
    raiser_name: Optional[str] = None
    asset_name: Optional[str] = None
    asset_tag: Optional[str] = None
    asset_photo_url: Optional[str] = None
    issue_description: Optional[str] = None
    priority: Optional[str] = None
    photo_url: Optional[str] = None
    status: str
    approved_by: Optional[int] = None
    technician_name: Optional[str] = None
    created_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None

    class Config:
        from_attributes = True



class TechnicianAssign(BaseModel):
    technician_name: str
