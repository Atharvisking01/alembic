from pydantic import BaseModel
from typing import Optional, Any
from datetime import datetime


class AssetCategoryCreate(BaseModel):
    name: str
    custom_fields: Optional[dict] = {}


class AssetCategoryUpdate(BaseModel):
    name: Optional[str] = None
    custom_fields: Optional[dict] = None


class AssetCategoryResponse(BaseModel):
    id: int
    name: str
    custom_fields: Optional[Any] = {}
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
