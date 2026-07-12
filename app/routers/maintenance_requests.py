from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.asset import Asset
from app.models.maintenance_request import MaintenanceRequest
from app.models.employee import Employee
from app.schemas.maintenance_request import (
    MaintenanceRequestCreate, MaintenanceRequestResponse, TechnicianAssign,
)
from app.services.notification_service import create_notification
from app.services.activity_log_service import log_activity
from app.utils.file_upload import save_upload

router = APIRouter(prefix="/maintenance-requests", tags=["Maintenance"])


@router.get("/", response_model=List[MaintenanceRequestResponse])
def list_maintenance_requests(
    status: Optional[str] = None,
    asset_id: Optional[int] = None,
    priority: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List maintenance requests with filters and role scoping."""
    query = db.query(MaintenanceRequest)

    # Role scoping
    if current_user.role == "employee":
        query = query.filter(MaintenanceRequest.raised_by == current_user.id)
    elif current_user.role == "department_head":
        from app.models.allocation import Allocation
        dept_allocs = db.query(Allocation.asset_id).filter(
            Allocation.department_id == current_user.department_id,
            Allocation.is_active == True
        ).subquery()
        query = query.filter(
            (MaintenanceRequest.asset_id.in_(dept_allocs)) |
            (MaintenanceRequest.raised_by == current_user.id)
        )

    # Filters
    if status:
        query = query.filter(MaintenanceRequest.status == status)
    if asset_id:
        query = query.filter(MaintenanceRequest.asset_id == asset_id)
    if priority:
        query = query.filter(MaintenanceRequest.priority == priority)

    requests = query.order_by(MaintenanceRequest.created_at.desc()).all()

    result = []
    for req in requests:
        resp = MaintenanceRequestResponse.model_validate(req)
        
        raiser = db.query(Employee).filter(Employee.id == req.raised_by).first()
        if raiser:
            resp.raiser_name = raiser.name
            
        asset = db.query(Asset).filter(Asset.id == req.asset_id).first()
        if asset:
            resp.asset_name = asset.name
            resp.asset_tag = asset.asset_tag
            resp.asset_photo_url = asset.photo_url
            
        result.append(resp)

    return result



@router.post("/", response_model=MaintenanceRequestResponse, status_code=status.HTTP_201_CREATED)
def create_maintenance_request(
    payload: MaintenanceRequestCreate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Raise a maintenance request.

    PERMISSION MATRIX:
    - employee: own allocated asset only
    - department_head: own department's assets
    - asset_manager: any
    - admin: any
    """
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    # Employee can only raise maintenance for their own allocated asset
    if current_user.role == "employee":
        from app.models.allocation import Allocation
        own_alloc = (
            db.query(Allocation)
            .filter(
                Allocation.asset_id == payload.asset_id,
                Allocation.employee_id == current_user.id,
                Allocation.is_active == True,  # noqa: E712
            )
            .first()
        )
        if not own_alloc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only raise maintenance requests for assets allocated to you",
            )
    elif current_user.role == "department_head":
        from app.models.allocation import Allocation
        dept_alloc = (
            db.query(Allocation)
            .filter(
                Allocation.asset_id == payload.asset_id,
                Allocation.department_id == current_user.department_id,
                Allocation.is_active == True,  # noqa: E712
            )
            .first()
        )
        if not dept_alloc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only raise maintenance requests for assets in your department",
            )

    request = MaintenanceRequest(
        asset_id=payload.asset_id,
        raised_by=current_user.id,
        issue_description=payload.issue_description,
        priority=payload.priority or "medium",
    )
    db.add(request)
    db.commit()
    db.refresh(request)

    log_activity(db, current_user.id, "maintenance_raised", "maintenance_request", request.id)
    db.commit()

    resp = MaintenanceRequestResponse.model_validate(request)
    resp.raiser_name = current_user.name
    return resp


@router.put("/{request_id}/approve", response_model=MaintenanceRequestResponse)
def approve_maintenance(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Approve a maintenance request.

    CRITICAL: Updates maintenance_request.status AND asset.status
    in the same transaction to prevent partial failures.
    """
    request = db.query(MaintenanceRequest).filter(MaintenanceRequest.id == request_id).first()
    if not request:
        raise HTTPException(status_code=404, detail="Maintenance request not found")

    if request.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Request is already '{request.status}'",
        )

    # Same-transaction update: request status + asset status
    request.status = "approved"
    request.approved_by = current_user.id

    asset = db.query(Asset).filter(Asset.id == request.asset_id).first()
    if asset:
        asset.status = "under_maintenance"

    db.commit()
    db.refresh(request)

    create_notification(
        db, request.raised_by,
        "maintenance_approved",
        f"Your maintenance request for asset '{asset.name}' has been approved.",
    )
    log_activity(db, current_user.id, "maintenance_approved", "maintenance_request", request.id)
    db.commit()

    resp = MaintenanceRequestResponse.model_validate(request)
    return resp


@router.put("/{request_id}/reject", response_model=MaintenanceRequestResponse)
def reject_maintenance(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Reject a maintenance request."""
    request = db.query(MaintenanceRequest).filter(MaintenanceRequest.id == request_id).first()
    if not request:
        raise HTTPException(status_code=404, detail="Maintenance request not found")

    if request.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Request is already '{request.status}'",
        )

    request.status = "rejected"
    request.approved_by = current_user.id
    db.commit()
    db.refresh(request)

    create_notification(
        db, request.raised_by,
        "maintenance_rejected",
        "Your maintenance request has been rejected.",
    )
    log_activity(db, current_user.id, "maintenance_rejected", "maintenance_request", request.id)
    db.commit()

    return request


@router.put("/{request_id}/resolve", response_model=MaintenanceRequestResponse)
def resolve_maintenance(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Resolve a maintenance request.

    CRITICAL: Updates maintenance_request.status AND asset.status='available'
    in the same transaction.
    """
    request = db.query(MaintenanceRequest).filter(MaintenanceRequest.id == request_id).first()
    if not request:
        raise HTTPException(status_code=404, detail="Maintenance request not found")

    if request.status in ("pending", "rejected", "resolved"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot resolve a request with status '{request.status}'",
        )

    # Same-transaction update
    request.status = "resolved"
    request.resolved_at = datetime.now(timezone.utc)

    asset = db.query(Asset).filter(Asset.id == request.asset_id).first()
    if asset:
        from app.models.allocation import Allocation
        active_alloc = (
            db.query(Allocation)
            .filter(Allocation.asset_id == asset.id, Allocation.is_active == True)
            .first()
        )
        if active_alloc:
            asset.status = "allocated"
        else:
            asset.status = "available"

    db.commit()
    db.refresh(request)

    create_notification(
        db, request.raised_by,
        "maintenance_resolved",
        f"Maintenance for asset '{asset.name}' has been resolved.",
    )
    log_activity(db, current_user.id, "maintenance_resolved", "maintenance_request", request.id)
    db.commit()

    return MaintenanceRequestResponse.model_validate(request)


@router.put("/{request_id}/assign-technician", response_model=MaintenanceRequestResponse)
def assign_technician(
    request_id: int,
    payload: TechnicianAssign,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Assign a technician to a maintenance request."""
    request = db.query(MaintenanceRequest).filter(MaintenanceRequest.id == request_id).first()
    if not request:
        raise HTTPException(status_code=404, detail="Maintenance request not found")

    request.technician_name = payload.technician_name
    request.status = "technician_assigned"
    db.commit()
    db.refresh(request)

    log_activity(db, current_user.id, "technician_assigned", "maintenance_request", request.id)
    db.commit()

    return MaintenanceRequestResponse.model_validate(request)


@router.put("/{request_id}/in-progress", response_model=MaintenanceRequestResponse)
def start_maintenance(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Transition a maintenance request to in-progress status."""
    request = db.query(MaintenanceRequest).filter(MaintenanceRequest.id == request_id).first()
    if not request:
        raise HTTPException(status_code=404, detail="Maintenance request not found")

    if request.status not in ("approved", "technician_assigned"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot set maintenance request to in_progress from status '{request.status}'",
        )

    request.status = "in_progress"
    db.commit()
    db.refresh(request)

    log_activity(db, current_user.id, "maintenance_in_progress", "maintenance_request", request.id)
    db.commit()

    return MaintenanceRequestResponse.model_validate(request)


@router.post("/{request_id}/photo", response_model=MaintenanceRequestResponse)
async def upload_maintenance_photo(
    request_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Upload a photo for a maintenance request."""
    request = db.query(MaintenanceRequest).filter(MaintenanceRequest.id == request_id).first()
    if not request:
        raise HTTPException(status_code=404, detail="Maintenance request not found")

    if current_user.role == "employee" and request.raised_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only upload photos for your own maintenance requests",
        )

    photo_url = await save_upload(file, "maintenance")
    request.photo_url = photo_url
    db.commit()
    db.refresh(request)

    return MaintenanceRequestResponse.model_validate(request)
