from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.asset import Asset
from app.models.allocation import Allocation
from app.models.employee import Employee
from app.schemas.allocation import AllocationCreate, AllocationReturn, AllocationResponse
from app.services.notification_service import create_notification
from app.services.activity_log_service import log_activity

router = APIRouter(prefix="/allocations", tags=["Allocations"])


@router.get("/", response_model=List[AllocationResponse])
def list_allocations(
    status: Optional[str] = None,
    asset_id: Optional[int] = None,
    employee_id: Optional[int] = None,
    department_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List allocations with filters and role-based scoping."""
    query = db.query(Allocation)

    # Role scoping
    if current_user.role == "employee":
        query = query.filter(Allocation.employee_id == current_user.id)
    elif current_user.role == "department_head":
        query = query.filter(Allocation.department_id == current_user.department_id)

    # Filters
    if status == "active":
        query = query.filter(Allocation.is_active == True)
    elif status == "returned":
        query = query.filter(Allocation.is_active == False)

    if asset_id:
        query = query.filter(Allocation.asset_id == asset_id)
    if employee_id:
        query = query.filter(Allocation.employee_id == employee_id)
    if department_id:
        query = query.filter(Allocation.department_id == department_id)

    allocations = query.order_by(Allocation.allocated_at.desc()).all()

    result = []
    for alloc in allocations:
        resp = AllocationResponse.model_validate(alloc)
        
        emp = db.query(Employee).filter(Employee.id == alloc.employee_id).first()
        if emp:
            resp.employee_name = emp.name
            
        asset = db.query(Asset).filter(Asset.id == alloc.asset_id).first()
        if asset:
            resp.asset_name = asset.name
            resp.asset_tag = asset.asset_tag
            
        result.append(resp)

    return result



@router.post("/", response_model=AllocationResponse, status_code=status.HTTP_201_CREATED)
def create_allocation(
    payload: AllocationCreate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager", "department_head")),
):
    """Allocate an asset to an employee.

    PERMISSION MATRIX:
    - employee: NOT allowed
    - department_head: own department only
    - asset_manager: any
    - admin: any

    CRITICAL BUSINESS LOGIC:
    - Runs inside a transaction with SELECT ... FOR UPDATE on the asset row
    - Prevents race conditions on simultaneous allocation requests
    - If asset already has an active allocation -> 409 with current holder's name
    """
    # Dept head scoping: can only allocate assets to employees in their own department
    if current_user.role == "department_head":
        target_employee = db.query(Employee).filter(Employee.id == payload.employee_id).first()
        if not target_employee:
            raise HTTPException(status_code=404, detail="Target employee not found")
        if target_employee.department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot allocate assets to employees outside your department",
            )

    # Lock the asset row to prevent concurrent allocation race conditions
    asset = (
        db.query(Asset)
        .filter(Asset.id == payload.asset_id)
        .with_for_update()
        .first()
    )
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    if asset.status not in ("available", "reserved"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Asset is currently '{asset.status}' and cannot be allocated",
        )

    # Check for existing active allocation
    existing = (
        db.query(Allocation)
        .filter(Allocation.asset_id == payload.asset_id, Allocation.is_active == True)  # noqa: E712
        .first()
    )
    if existing:
        holder = db.query(Employee).filter(Employee.id == existing.employee_id).first()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": "Asset is already allocated",
                "current_holder": holder.name if holder else "Unknown",
                "current_holder_id": existing.employee_id,
                "allocated_since": str(existing.allocated_at),
            },
        )

    # Verify target employee exists
    target_employee = db.query(Employee).filter(Employee.id == payload.employee_id).first()
    if not target_employee:
        raise HTTPException(status_code=404, detail="Target employee not found")

    # Create allocation and update asset status in same transaction
    allocation = Allocation(
        asset_id=payload.asset_id,
        employee_id=payload.employee_id,
        department_id=payload.department_id or target_employee.department_id,
        expected_return_date=payload.expected_return_date,
        is_active=True,
    )
    asset.status = "allocated"

    db.add(allocation)
    db.commit()
    db.refresh(allocation)

    # Send notification to the assigned employee
    create_notification(
        db, payload.employee_id,
        "asset_assigned",
        f"Asset '{asset.name}' ({asset.asset_tag}) has been assigned to you.",
    )
    log_activity(db, current_user.id, "asset_allocated", "asset", asset.id)
    db.commit()

    resp = AllocationResponse.model_validate(allocation)
    resp.employee_name = target_employee.name
    return resp


@router.put("/{allocation_id}/return", response_model=AllocationResponse)
def return_allocation(
    allocation_id: int,
    payload: AllocationReturn,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Return an allocated asset.

    PERMISSION MATRIX:
    - employee: own allocation only
    - department_head: own department's allocations only
    - asset_manager: any
    - admin: any
    """
    allocation = db.query(Allocation).filter(Allocation.id == allocation_id).first()
    if not allocation:
        raise HTTPException(status_code=404, detail="Allocation not found")

    if not allocation.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This allocation is already closed",
        )

    # Role-based scoping
    if current_user.role == "employee":
        if allocation.employee_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only return your own allocations",
            )
    elif current_user.role == "department_head":
        if allocation.department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only return allocations within your department",
            )
    # admin and asset_manager can return any allocation

    # Close allocation and update asset status in same transaction
    allocation.is_active = False
    allocation.returned_at = datetime.now(timezone.utc)
    allocation.return_condition_notes = payload.return_condition_notes

    asset = db.query(Asset).filter(Asset.id == allocation.asset_id).first()
    if asset:
        asset.status = "available"

    db.commit()
    db.refresh(allocation)

    log_activity(db, current_user.id, "asset_returned", "asset", allocation.asset_id)
    db.commit()

    return allocation
