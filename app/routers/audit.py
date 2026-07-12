from typing import List
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.asset import Asset
from app.models.audit import AuditCycle, AuditCycleAuditor, AuditItem
from app.models.employee import Employee
from app.schemas.audit import (
    AuditCycleCreate, AuditCycleResponse,
    AuditAuditorAdd, AuditItemUpdate, AuditItemResponse,
)
from app.services.notification_service import create_notification
from app.services.activity_log_service import log_activity

router = APIRouter(prefix="/audit-cycles", tags=["Audit"])


def _is_auditor_for_cycle(db: Session, user_id: int, cycle_id: int) -> bool:
    """Check if a user is assigned as an auditor for the given audit cycle."""
    return (
        db.query(AuditCycleAuditor)
        .filter(
            AuditCycleAuditor.audit_cycle_id == cycle_id,
            AuditCycleAuditor.auditor_id == user_id,
        )
        .first()
        is not None
    )


def _check_cycle_access(db: Session, user: Employee, cycle: AuditCycle) -> None:
    """Raise 403 if the user should not access this audit cycle."""
    if user.role in ("admin", "asset_manager"):
        return  # full access
    if user.role == "department_head":
        if cycle.scope_department_id != user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only access audit cycles scoped to your department",
            )
        return
    # employee: must be assigned as auditor
    if not _is_auditor_for_cycle(db, user.id, cycle.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned as an auditor for this cycle",
        )


@router.post("/", response_model=AuditCycleResponse, status_code=status.HTTP_201_CREATED)
def create_audit_cycle(
    payload: AuditCycleCreate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Create a new audit cycle and auto-populate audit items from matching assets."""
    cycle = AuditCycle(
        scope_department_id=payload.scope_department_id,
        scope_location=payload.scope_location,
        start_date=payload.start_date,
        end_date=payload.end_date,
        created_by=current_user.id,
    )
    db.add(cycle)
    db.commit()
    db.refresh(cycle)

    # Auto-populate audit items with assets matching the scope
    asset_query = db.query(Asset).filter(Asset.status != "disposed", Asset.status != "retired")
    if payload.scope_location:
        asset_query = asset_query.filter(Asset.location.ilike(f"%{payload.scope_location}%"))
    # If scope_department_id, filter via active allocations
    if payload.scope_department_id:
        from app.models.allocation import Allocation
        asset_ids = (
            db.query(Allocation.asset_id)
            .filter(
                Allocation.is_active == True,  # noqa: E712
                Allocation.department_id == payload.scope_department_id,
            )
            .subquery()
        )
        asset_query = asset_query.filter(Asset.id.in_(asset_ids))

    assets = asset_query.all()
    for asset in assets:
        item = AuditItem(
            audit_cycle_id=cycle.id,
            asset_id=asset.id,
        )
        db.add(item)

    db.commit()

    log_activity(db, current_user.id, "audit_cycle_created", "audit_cycle", cycle.id)
    db.commit()

    return cycle


@router.get("/", response_model=List[AuditCycleResponse])
def list_audit_cycles(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List audit cycles with role-based scoping.

    PERMISSION MATRIX:
    - employee: only cycles they are assigned to as auditor
    - department_head: only cycles scoped to their department
    - asset_manager: all
    - admin: all
    """
    query = db.query(AuditCycle)

    if current_user.role == "employee":
        # Only cycles where user is an assigned auditor
        my_cycle_ids = (
            db.query(AuditCycleAuditor.audit_cycle_id)
            .filter(AuditCycleAuditor.auditor_id == current_user.id)
            .subquery()
        )
        query = query.filter(AuditCycle.id.in_(my_cycle_ids))
    elif current_user.role == "department_head":
        query = query.filter(
            AuditCycle.scope_department_id == current_user.department_id
        )
    # admin / asset_manager: no filter

    return query.order_by(AuditCycle.id.desc()).all()


@router.get("/{cycle_id}/items", response_model=List[AuditItemResponse])
def list_audit_items(
    cycle_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List all audit items for a cycle (with access check)."""
    cycle = db.query(AuditCycle).filter(AuditCycle.id == cycle_id).first()
    if not cycle:
        raise HTTPException(status_code=404, detail="Audit cycle not found")

    _check_cycle_access(db, current_user, cycle)

    items = db.query(AuditItem).filter(AuditItem.audit_cycle_id == cycle_id).all()
    result = []
    for item in items:
        asset = db.query(Asset).filter(Asset.id == item.asset_id).first()
        resp = AuditItemResponse.model_validate(item)
        if asset:
            resp.asset_tag = asset.asset_tag
            resp.asset_name = asset.name
        result.append(resp)
    return result


@router.post("/{cycle_id}/auditors", status_code=status.HTTP_201_CREATED)
def add_auditors(
    cycle_id: int,
    payload: AuditAuditorAdd,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Assign auditors to an audit cycle."""
    cycle = db.query(AuditCycle).filter(AuditCycle.id == cycle_id).first()
    if not cycle:
        raise HTTPException(status_code=404, detail="Audit cycle not found")

    if cycle.status == "closed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot modify a closed audit cycle",
        )

    for auditor_id in payload.auditor_ids:
        # Check if already assigned
        existing = (
            db.query(AuditCycleAuditor)
            .filter(
                AuditCycleAuditor.audit_cycle_id == cycle_id,
                AuditCycleAuditor.auditor_id == auditor_id,
            )
            .first()
        )
        if not existing:
            db.add(AuditCycleAuditor(audit_cycle_id=cycle_id, auditor_id=auditor_id))
            create_notification(
                db, auditor_id,
                "audit_assigned",
                f"You have been assigned as an auditor for audit cycle #{cycle_id}.",
            )

    db.commit()
    return {"message": f"Auditors assigned to cycle #{cycle_id}"}


@router.put("/items/{item_id}", response_model=AuditItemResponse)
def update_audit_item(
    item_id: int,
    payload: AuditItemUpdate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Mark an audit item as verified/missing/damaged.

    PERMISSION MATRIX:
    - employee: only if assigned as auditor for the cycle
    - department_head: only if assigned as auditor for the cycle
    - asset_manager: any
    - admin: any

    CRITICAL: Rejects updates if the parent audit cycle is closed (irreversible).
    """
    item = db.query(AuditItem).filter(AuditItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Audit item not found")

    # Check if cycle is closed — audit close is irreversible
    cycle = db.query(AuditCycle).filter(AuditCycle.id == item.audit_cycle_id).first()
    if cycle and cycle.status == "closed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot update items in a closed audit cycle. Audit close is irreversible.",
        )

    # Permission check: employee/department_head must be assigned as auditor
    if current_user.role in ("employee", "department_head"):
        if not _is_auditor_for_cycle(db, current_user.id, item.audit_cycle_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not assigned as an auditor for this audit cycle",
            )

    valid_results = {"pending", "verified", "missing", "damaged"}
    if payload.result not in valid_results:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid result. Must be one of: {', '.join(valid_results)}",
        )

    item.result = payload.result
    item.note = payload.note
    item.checked_by = current_user.id
    item.checked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(item)

    asset = db.query(Asset).filter(Asset.id == item.asset_id).first()
    resp = AuditItemResponse.model_validate(item)
    if asset:
        resp.asset_tag = asset.asset_tag
        resp.asset_name = asset.name
    return resp


@router.post("/{cycle_id}/close")
def close_audit_cycle(
    cycle_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Close an audit cycle.

    ATOMIC TRANSACTION:
    1. Lock the cycle
    2. Update assets.status='lost' for all confirmed-missing items
    3. Set cycle status='closed', closed_at=now()
    4. Generate discrepancy summary
    """
    cycle = db.query(AuditCycle).filter(AuditCycle.id == cycle_id).with_for_update().first()
    if not cycle:
        raise HTTPException(status_code=404, detail="Audit cycle not found")

    if cycle.status == "closed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Audit cycle is already closed",
        )

    # Find all items and generate summary
    items = db.query(AuditItem).filter(AuditItem.audit_cycle_id == cycle_id).all()
    missing_items = [i for i in items if i.result == "missing"]
    damaged_items = [i for i in items if i.result == "damaged"]
    verified_items = [i for i in items if i.result == "verified"]
    pending_items = [i for i in items if i.result == "pending"]

    # Update all missing assets to 'lost'
    for item in missing_items:
        asset = db.query(Asset).filter(Asset.id == item.asset_id).first()
        if asset:
            asset.status = "lost"

    # Close the cycle
    cycle.status = "closed"
    cycle.closed_at = datetime.now(timezone.utc)

    db.commit()

    log_activity(db, current_user.id, "audit_cycle_closed", "audit_cycle", cycle.id)
    db.commit()

    return {
        "message": f"Audit cycle #{cycle_id} closed successfully",
        "summary": {
            "total_items": len(items),
            "verified": len(verified_items),
            "missing": len(missing_items),
            "damaged": len(damaged_items),
            "pending": len(pending_items),
            "assets_marked_lost": len(missing_items),
        },
    }
