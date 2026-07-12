from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.asset import Asset
from app.models.allocation import Allocation
from app.models.transfer_request import TransferRequest
from app.models.employee import Employee
from app.schemas.transfer_request import TransferRequestCreate, TransferRequestResponse
from app.services.notification_service import create_notification
from app.services.activity_log_service import log_activity

router = APIRouter(prefix="/transfer-requests", tags=["Transfer Requests"])


@router.get("/", response_model=List[TransferRequestResponse])
def list_transfer_requests(
    status: Optional[str] = None,
    asset_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List transfer requests with filters and role scoping."""
    query = db.query(TransferRequest)

    # Role scoping
    if current_user.role == "employee":
        query = query.filter(TransferRequest.requested_by == current_user.id)
    elif current_user.role == "department_head":
        dept_allocs = db.query(Allocation.asset_id).filter(
            Allocation.department_id == current_user.department_id,
            Allocation.is_active == True
        ).subquery()
        dept_employees = db.query(Employee.id).filter(
            Employee.department_id == current_user.department_id
        ).subquery()
        query = query.filter(
            (TransferRequest.asset_id.in_(dept_allocs)) |
            (TransferRequest.requested_by.in_(dept_employees)) |
            (TransferRequest.current_holder_id.in_(dept_employees))
        )

    # Filters
    if status:
        query = query.filter(TransferRequest.status == status)
    if asset_id:
        query = query.filter(TransferRequest.asset_id == asset_id)

    transfers = query.order_by(TransferRequest.created_at.desc()).all()

    result = []
    for transfer in transfers:
        resp = TransferRequestResponse.model_validate(transfer)
        
        req_emp = db.query(Employee).filter(Employee.id == transfer.requested_by).first()
        if req_emp:
            resp.requester_name = req_emp.name
            
        holder_emp = db.query(Employee).filter(Employee.id == transfer.current_holder_id).first()
        if holder_emp:
            resp.current_holder_name = holder_emp.name
            
        asset = db.query(Asset).filter(Asset.id == transfer.asset_id).first()
        if asset:
            resp.asset_name = asset.name
            resp.asset_tag = asset.asset_tag
            
        result.append(resp)

    return result



@router.post("/", response_model=TransferRequestResponse, status_code=status.HTTP_201_CREATED)
def create_transfer_request(
    payload: TransferRequestCreate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Create a transfer request for an asset."""
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    # Verify actual current holder from allocation, not client payload
    from app.models.allocation import Allocation
    active_alloc = (
        db.query(Allocation)
        .filter(Allocation.asset_id == payload.asset_id, Allocation.is_active == True)
        .first()
    )
    actual_holder_id = active_alloc.employee_id if active_alloc else None
    if not actual_holder_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Asset is not currently allocated to anyone",
        )
    if payload.current_holder_id != actual_holder_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current holder does not match the actual asset holder",
        )

    transfer = TransferRequest(
        asset_id=payload.asset_id,
        requested_by=current_user.id,
        current_holder_id=actual_holder_id,
    )
    db.add(transfer)
    db.commit()
    db.refresh(transfer)

    # Notify the current holder
    create_notification(
        db, payload.current_holder_id,
        "transfer_requested",
        f"A transfer has been requested for asset '{asset.name}' ({asset.asset_tag}).",
    )
    log_activity(db, current_user.id, "transfer_requested", "transfer_request", transfer.id)
    db.commit()

    return transfer


@router.put("/{request_id}/approve", response_model=TransferRequestResponse)
def approve_transfer(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager", "department_head")),
):
    """Approve and execute a transfer request.

    PERMISSION MATRIX:
    - department_head: own department only (via allocation)
    - asset_manager: any
    - admin: any

    ATOMIC OPERATION in one transaction:
    1. Close the old allocation (is_active = false)
    2. Create a new allocation for the requester
    3. Update the transfer request status
    """
    transfer = db.query(TransferRequest).filter(TransferRequest.id == request_id).first()
    if not transfer:
        raise HTTPException(status_code=404, detail="Transfer request not found")

    if transfer.status != "requested":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Transfer request is already '{transfer.status}'",
        )

    # Dept head scoping: can only approve transfers for assets in their department
    if current_user.role == "department_head":
        from app.models.allocation import Allocation
        asset_alloc = (
            db.query(Allocation)
            .filter(
                Allocation.asset_id == transfer.asset_id,
                Allocation.department_id == current_user.department_id,
                Allocation.is_active == True,  # noqa: E712
            )
            .first()
        )
        if not asset_alloc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only approve transfers for assets in your department",
            )

    # Lock the asset row
    asset = (
        db.query(Asset)
        .filter(Asset.id == transfer.asset_id)
        .with_for_update()
        .first()
    )

    # Close old allocation
    old_allocation = (
        db.query(Allocation)
        .filter(
            Allocation.asset_id == transfer.asset_id,
            Allocation.is_active == True,  # noqa: E712
        )
        .first()
    )
    if old_allocation:
        old_allocation.is_active = False
        old_allocation.returned_at = datetime.now(timezone.utc)

    # Create new allocation for the requester
    requester = db.query(Employee).filter(Employee.id == transfer.requested_by).first()
    new_allocation = Allocation(
        asset_id=transfer.asset_id,
        employee_id=transfer.requested_by,
        department_id=requester.department_id if requester else None,
        is_active=True,
    )
    db.add(new_allocation)

    # Update transfer request
    transfer.status = "reallocated"
    transfer.approved_by = current_user.id
    transfer.resolved_at = datetime.now(timezone.utc)

    # Ensure asset status is 'allocated'
    if asset:
        asset.status = "allocated"

    db.commit()
    db.refresh(transfer)

    # Notify both parties
    create_notification(
        db, transfer.requested_by,
        "transfer_approved",
        f"Your transfer request for asset '{asset.name}' has been approved.",
    )
    create_notification(
        db, transfer.current_holder_id,
        "transfer_completed",
        f"Asset '{asset.name}' has been transferred to another employee.",
    )
    log_activity(db, current_user.id, "transfer_approved", "transfer_request", transfer.id)
    db.commit()

    return transfer


@router.put("/{request_id}/reject", response_model=TransferRequestResponse)
def reject_transfer(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager", "department_head")),
):
    """Reject a transfer request.

    PERMISSION MATRIX:
    - department_head: own department only (via allocation)
    - asset_manager: any
    - admin: any
    """
    transfer = db.query(TransferRequest).filter(TransferRequest.id == request_id).first()
    if not transfer:
        raise HTTPException(status_code=404, detail="Transfer request not found")

    if transfer.status != "requested":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Transfer request is already '{transfer.status}'",
        )

    # Dept head scoping: can only reject transfers for assets in their department
    if current_user.role == "department_head":
        from app.models.allocation import Allocation
        asset_alloc = (
            db.query(Allocation)
            .filter(
                Allocation.asset_id == transfer.asset_id,
                Allocation.department_id == current_user.department_id,
                Allocation.is_active == True,  # noqa: E712
            )
            .first()
        )
        if not asset_alloc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only reject transfers for assets in your department",
            )

    transfer.status = "rejected"
    transfer.approved_by = current_user.id
    transfer.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(transfer)

    create_notification(
        db, transfer.requested_by,
        "transfer_rejected",
        "Your transfer request has been rejected.",
    )
    log_activity(db, current_user.id, "transfer_rejected", "transfer_request", transfer.id)
    db.commit()

    return transfer
