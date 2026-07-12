from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.asset import Asset
from app.models.asset_category import AssetCategory
from app.models.allocation import Allocation
from app.models.maintenance_request import MaintenanceRequest
from app.models.employee import Employee
from app.schemas.asset import AssetCreate, AssetUpdate, AssetResponse, AssetDetailResponse
from app.services.asset_tag_service import generate_asset_tag
from app.services.activity_log_service import log_activity
from app.utils.file_upload import save_upload

router = APIRouter(prefix="/assets", tags=["Assets"])


@router.get("/", response_model=List[AssetResponse])
def list_assets(
    search: Optional[str] = Query(None),
    category: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    department: Optional[int] = Query(None),
    location: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List assets with search and filters.

    Role scoping:
    - Admin/Asset Manager: see all assets
    - Department Head: auto-filtered to own department (server-side from JWT)
    - Employee: see all assets (read-only)
    """
    query = db.query(Asset)

    # Role-based scoping: dept heads only see their department's assets
    if current_user.role == "department_head":
        # Join through allocations to filter by department
        query = query.join(
            Allocation,
            (Allocation.asset_id == Asset.id) & (Allocation.is_active == True),  # noqa: E712
            isouter=True,
        ).filter(
            (Allocation.department_id == current_user.department_id)
            | (Allocation.id == None)  # noqa: E711 — include unallocated assets
        )

    # Apply filters
    if search:
        query = query.filter(
            Asset.name.ilike(f"%{search}%") | Asset.asset_tag.ilike(f"%{search}%")
        )
    if category:
        query = query.filter(Asset.category_id == category)
    if status_filter:
        query = query.filter(Asset.status == status_filter)
    if location:
        query = query.filter(Asset.location.ilike(f"%{location}%"))

    assets = query.all()

    # Enrich with category name
    result = []
    for asset in assets:
        resp = AssetResponse.model_validate(asset)
        if asset.category:
            resp.category_name = asset.category.name
        result.append(resp)
    return result


@router.post("/", response_model=AssetResponse, status_code=status.HTTP_201_CREATED)
async def create_asset(
    payload: AssetCreate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Create a new asset. Asset tag is auto-generated server-side (AF-XXXX)."""
    asset_tag = generate_asset_tag(db)

    asset = Asset(
        asset_tag=asset_tag,
        name=payload.name,
        category_id=payload.category_id,
        serial_number=payload.serial_number,
        acquisition_date=payload.acquisition_date,
        acquisition_cost=payload.acquisition_cost,
        condition=payload.condition,
        location=payload.location,
        is_bookable=payload.is_bookable or False,
        documents=payload.documents or [],
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)

    log_activity(db, current_user.id, "asset_created", "asset", asset.id)
    db.commit()

    return asset


@router.get("/{asset_id}", response_model=AssetDetailResponse)
def get_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Get asset detail including current allocation and maintenance history."""
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    resp = AssetDetailResponse.model_validate(asset)
    if asset.category:
        resp.category_name = asset.category.name

    # Current active allocation
    active_alloc = (
        db.query(Allocation)
        .filter(Allocation.asset_id == asset_id, Allocation.is_active == True)  # noqa: E712
        .first()
    )
    if active_alloc:
        holder = db.query(Employee).filter(Employee.id == active_alloc.employee_id).first()
        resp.current_allocation = {
            "id": active_alloc.id,
            "employee_id": active_alloc.employee_id,
            "employee_name": holder.name if holder else None,
            "department_id": active_alloc.department_id,
            "allocated_at": str(active_alloc.allocated_at) if active_alloc.allocated_at else None,
            "expected_return_date": str(active_alloc.expected_return_date) if active_alloc.expected_return_date else None,
        }

    # Allocation history
    alloc_history = (
        db.query(Allocation)
        .filter(Allocation.asset_id == asset_id)
        .order_by(Allocation.allocated_at.desc())
        .all()
    )
    resp.allocation_history = [
        {
            "id": a.id,
            "employee_id": a.employee_id,
            "allocated_at": str(a.allocated_at) if a.allocated_at else None,
            "returned_at": str(a.returned_at) if a.returned_at else None,
            "is_active": a.is_active,
        }
        for a in alloc_history
    ]

    # Maintenance history
    maint_history = (
        db.query(MaintenanceRequest)
        .filter(MaintenanceRequest.asset_id == asset_id)
        .order_by(MaintenanceRequest.created_at.desc())
        .all()
    )
    resp.maintenance_history = [
        {
            "id": m.id,
            "issue_description": m.issue_description,
            "priority": m.priority,
            "status": m.status,
            "created_at": str(m.created_at) if m.created_at else None,
            "resolved_at": str(m.resolved_at) if m.resolved_at else None,
        }
        for m in maint_history
    ]

    return resp


@router.put("/{asset_id}", response_model=AssetResponse)
def update_asset(
    asset_id: int,
    payload: AssetUpdate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Update an asset (admin/asset_manager only)."""
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    allowed_fields = {
        "name", "category_id", "serial_number", "acquisition_date",
        "acquisition_cost", "condition", "location", "is_bookable", "documents",
    }
    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if field in allowed_fields:
            setattr(asset, field, value)

    db.commit()
    db.refresh(asset)

    log_activity(db, current_user.id, "asset_updated", "asset", asset.id)
    db.commit()

    return asset


@router.post("/{asset_id}/photo", response_model=AssetResponse)
async def upload_asset_photo(
    asset_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Upload a photo for an asset."""
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    photo_url = await save_upload(file, "assets")
    asset.photo_url = photo_url
    db.commit()
    db.refresh(asset)

    return asset
