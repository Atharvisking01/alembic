from pydantic import BaseModel
from typing import Optional, Any, List
from datetime import date, datetime
from decimal import Decimal


class AssetCreate(BaseModel):
    name: str
    category_id: Optional[int] = None
    serial_number: Optional[str] = None
    acquisition_date: Optional[date] = None
    acquisition_cost: Optional[Decimal] = None
    condition: Optional[str] = None
    location: Optional[str] = None
    is_bookable: Optional[bool] = False
    documents: Optional[List[Any]] = None


class AssetUpdate(BaseModel):
    name: Optional[str] = None
    category_id: Optional[int] = None
    serial_number: Optional[str] = None
    acquisition_date: Optional[date] = None
    acquisition_cost: Optional[Decimal] = None
    condition: Optional[str] = None
    location: Optional[str] = None
    is_bookable: Optional[bool] = None
    documents: Optional[List[Any]] = None


class AssetResponse(BaseModel):
    id: int
    asset_tag: str
    name: str
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    serial_number: Optional[str] = None
    acquisition_date: Optional[date] = None
    acquisition_cost: Optional[Decimal] = None
    condition: Optional[str] = None
    location: Optional[str] = None
    photo_url: Optional[str] = None
    documents: Optional[Any] = None
    is_bookable: bool
    status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AssetDetailResponse(AssetResponse):
    """Extended response including allocation and maintenance history."""
    current_allocation: Optional[Any] = None
    allocation_history: Optional[List[Any]] = None
    maintenance_history: Optional[List[Any]] = None
