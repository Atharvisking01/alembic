from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.dependencies import get_db, get_current_active_user
from app.models.asset import Asset
from app.models.allocation import Allocation
from app.models.employee import Employee
from app.models.maintenance_request import MaintenanceRequest
from app.models.booking import Booking
from app.models.audit import AuditCycle
from app.models.activity_log import ActivityLog
from app.schemas.dashboard import DashboardResponse

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/", response_model=DashboardResponse)
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Role-aware dashboard aggregates.

    CRITICAL: Department Head scope is auto-determined server-side from JWT.
    Never trust a client-passed department_id for scoping.
    """
    # Base queries scoped by role
    if current_user.role == "department_head":
        # Dept head sees only their department's data
        dept_id = current_user.department_id

        # Assets allocated to this department
        dept_asset_ids = (
            db.query(Allocation.asset_id)
            .filter(Allocation.department_id == dept_id, Allocation.is_active == True)  # noqa: E712
            .subquery()
        )
        total_assets = db.query(Asset).filter(Asset.id.in_(dept_asset_ids)).count()
        available = db.query(Asset).filter(
            Asset.id.in_(dept_asset_ids), Asset.status == "available"
        ).count()
        allocated = db.query(Asset).filter(
            Asset.id.in_(dept_asset_ids), Asset.status == "allocated"
        ).count()
        under_maint = db.query(Asset).filter(
            Asset.id.in_(dept_asset_ids), Asset.status == "under_maintenance"
        ).count()
        lost = db.query(Asset).filter(
            Asset.id.in_(dept_asset_ids), Asset.status == "lost"
        ).count()
        total_employees = db.query(Employee).filter(Employee.department_id == dept_id).count()
        active_allocs = db.query(Allocation).filter(
            Allocation.department_id == dept_id, Allocation.is_active == True  # noqa: E712
        ).count()
        pending_maint = db.query(MaintenanceRequest).filter(
            MaintenanceRequest.asset_id.in_(dept_asset_ids),
            MaintenanceRequest.status == "pending",
        ).count()
        upcoming_bookings = db.query(Booking).filter(
            Booking.asset_id.in_(dept_asset_ids), Booking.status == "upcoming"
        ).count()
        open_audits = db.query(AuditCycle).filter(
            AuditCycle.scope_department_id == dept_id, AuditCycle.status == "open"
        ).count()

    elif current_user.role == "employee":
        # Employee sees only their own data
        total_assets = 0
        available = 0
        allocated = db.query(Allocation).filter(
            Allocation.employee_id == current_user.id, Allocation.is_active == True  # noqa: E712
        ).count()
        under_maint = 0
        lost = 0
        total_employees = 0
        active_allocs = allocated
        pending_maint = db.query(MaintenanceRequest).filter(
            MaintenanceRequest.raised_by == current_user.id,
            MaintenanceRequest.status == "pending",
        ).count()
        upcoming_bookings = db.query(Booking).filter(
            Booking.booked_by == current_user.id, Booking.status == "upcoming"
        ).count()
        open_audits = 0

    else:
        # Admin / Asset Manager: org-wide view
        total_assets = db.query(Asset).count()
        available = db.query(Asset).filter(Asset.status == "available").count()
        allocated = db.query(Asset).filter(Asset.status == "allocated").count()
        under_maint = db.query(Asset).filter(Asset.status == "under_maintenance").count()
        lost = db.query(Asset).filter(Asset.status == "lost").count()
        total_employees = db.query(Employee).count()
        active_allocs = db.query(Allocation).filter(Allocation.is_active == True).count()  # noqa: E712
        pending_maint = db.query(MaintenanceRequest).filter(
            MaintenanceRequest.status == "pending"
        ).count()
        upcoming_bookings = db.query(Booking).filter(Booking.status == "upcoming").count()
        open_audits = db.query(AuditCycle).filter(AuditCycle.status == "open").count()

    # Recent activity (last 10 for all roles)
    recent = (
        db.query(ActivityLog)
        .order_by(ActivityLog.created_at.desc())
        .limit(10)
        .all()
    )
    recent_activity = [
        {
            "id": log.id,
            "actor_id": log.actor_id,
            "action": log.action,
            "entity_type": log.entity_type,
            "entity_id": log.entity_id,
            "created_at": str(log.created_at) if log.created_at else None,
        }
        for log in recent
    ]

    return DashboardResponse(
        total_assets=total_assets,
        available_assets=available,
        allocated_assets=allocated,
        under_maintenance=under_maint,
        lost_assets=lost,
        total_employees=total_employees,
        active_allocations=active_allocs,
        pending_maintenance=pending_maint,
        open_audit_cycles=open_audits,
        upcoming_bookings=upcoming_bookings,
        recent_activity=recent_activity,
    )
