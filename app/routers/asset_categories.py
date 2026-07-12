from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.asset_category import AssetCategory
from app.models.employee import Employee
from app.schemas.asset_category import (
    AssetCategoryCreate, AssetCategoryUpdate, AssetCategoryResponse,
)
from app.services.activity_log_service import log_activity

router = APIRouter(prefix="/asset-categories", tags=["Asset Categories"])


@router.get("/", response_model=List[AssetCategoryResponse])
def list_categories(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List all asset categories. Available to all authenticated users."""
    return db.query(AssetCategory).all()


@router.post("/", response_model=AssetCategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: AssetCategoryCreate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin")),
):
    """Create an asset category (admin only)."""
    category = AssetCategory(
        name=payload.name,
        custom_fields=payload.custom_fields or {},
    )
    db.add(category)
    db.commit()
    db.refresh(category)

    log_activity(db, current_user.id, "category_created", "asset_category", category.id)
    db.commit()

    return category


@router.put("/{category_id}", response_model=AssetCategoryResponse)
def update_category(
    category_id: int,
    payload: AssetCategoryUpdate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin")),
):
    """Update an asset category (admin only)."""
    category = db.query(AssetCategory).filter(AssetCategory.id == category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Asset category not found")

    if payload.name is not None:
        category.name = payload.name
    if payload.custom_fields is not None:
        category.custom_fields = payload.custom_fields

    db.commit()
    db.refresh(category)

    log_activity(db, current_user.id, "category_updated", "asset_category", category.id)
    db.commit()

    return category
