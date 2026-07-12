from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class BookingCreate(BaseModel):
    asset_id: int
    slot_start: datetime
    slot_end: datetime
    purpose: Optional[str] = None


class BookingResponse(BaseModel):
    id: int
    asset_id: int
    booked_by: int
    booker_name: Optional[str] = None
    slot_start: Optional[datetime] = None
    slot_end: Optional[datetime] = None
    status: str
    purpose: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
