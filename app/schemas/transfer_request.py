from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class TransferRequestCreate(BaseModel):
    asset_id: int
    current_holder_id: int


class TransferRequestResponse(BaseModel):
    id: int
    asset_id: int
    requested_by: int
    current_holder_id: int
    status: str
    approved_by: Optional[int] = None
    created_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    asset_name: Optional[str] = None
    asset_tag: Optional[str] = None
    requester_name: Optional[str] = None
    current_holder_name: Optional[str] = None

    class Config:
        from_attributes = True

