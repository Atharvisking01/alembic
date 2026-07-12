from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, extract, case, literal_column
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.asset import Asset
from app.models.asset_category import AssetCategory
from app.models.allocation import Allocation
from app.models.booking import Booking
from app.models.department import Department
from app.models.employee import Employee
from app.models.maintenance_request import MaintenanceRequest
from app.schemas.dashboard import (
    UtilizationReport, MaintenanceFrequencyReport,
    BookingHeatmapEntry, DepartmentSummary,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/utilization", response_model=List[UtilizationReport])
def utilization_report(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Asset utilization rate: allocated vs total, grouped by category.

    Real SQL aggregate, no placeholder numbers.
    """
    results = (
        db.query(
            AssetCategory.name.label("category"),
            func.count(Asset.id).label("total_assets"),
            func.count(
                case(
                    (Asset.status == "allocated", Asset.id),
                    else_=None,
                )
            ).label("allocated_assets"),
        )
        .join(AssetCategory, Asset.category_id == AssetCategory.id, isouter=True)
        .group_by(AssetCategory.name)
        .all()
    )

    return [
        UtilizationReport(
            category=r.category or "Uncategorized",
            total_assets=r.total_assets,
            allocated_assets=r.allocated_assets,
            utilization_rate=round(r.allocated_assets / r.total_assets * 100, 1) if r.total_assets > 0 else 0,
        )
        for r in results
    ]


@router.get("/maintenance-frequency", response_model=List[MaintenanceFrequencyReport])
def maintenance_frequency_report(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Maintenance request frequency by asset, sorted descending.

    Real SQL aggregate.
    """
    results = (
        db.query(
            Asset.id.label("asset_id"),
            Asset.asset_tag,
            Asset.name.label("asset_name"),
            func.count(MaintenanceRequest.id).label("total_requests"),
            func.count(
                case(
                    (MaintenanceRequest.status == "resolved", MaintenanceRequest.id),
                    else_=None,
                )
            ).label("resolved_requests"),
            func.count(
                case(
                    (MaintenanceRequest.status == "pending", MaintenanceRequest.id),
                    else_=None,
                )
            ).label("pending_requests"),
        )
        .join(MaintenanceRequest, MaintenanceRequest.asset_id == Asset.id)
        .group_by(Asset.id, Asset.asset_tag, Asset.name)
        .order_by(func.count(MaintenanceRequest.id).desc())
        .all()
    )

    return [
        MaintenanceFrequencyReport(
            asset_id=r.asset_id,
            asset_tag=r.asset_tag,
            asset_name=r.asset_name,
            total_requests=r.total_requests,
            resolved_requests=r.resolved_requests,
            pending_requests=r.pending_requests,
        )
        for r in results
    ]


@router.get("/booking-heatmap", response_model=List[BookingHeatmapEntry])
def booking_heatmap_report(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Booking heatmap: count bookings by day-of-week and hour-of-day.

    Real SQL aggregate using extract() on the slot lower bound.
    """
    results = (
        db.query(
            extract("dow", func.lower(Booking.slot)).label("day_of_week"),
            extract("hour", func.lower(Booking.slot)).label("hour_of_day"),
            func.count(Booking.id).label("booking_count"),
        )
        .filter(Booking.status != "cancelled")
        .group_by(
            extract("dow", func.lower(Booking.slot)),
            extract("hour", func.lower(Booking.slot)),
        )
        .order_by("day_of_week", "hour_of_day")
        .all()
    )

    return [
        BookingHeatmapEntry(
            day_of_week=int(r.day_of_week) if r.day_of_week is not None else 0,
            hour_of_day=int(r.hour_of_day) if r.hour_of_day is not None else 0,
            booking_count=r.booking_count,
        )
        for r in results
    ]


@router.get("/department-summary", response_model=List[DepartmentSummary])
def department_summary_report(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin", "asset_manager")),
):
    """Per-department summary: asset counts, allocation rates, costs, pending maintenance.

    Real SQL aggregates.
    """
    departments = db.query(Department).filter(Department.status == "active").all()
    result = []

    for dept in departments:
        # Count employees in department
        emp_count = db.query(Employee).filter(Employee.department_id == dept.id).count()

        # Get assets allocated to this department (via active allocations)
        dept_asset_ids = (
            db.query(Allocation.asset_id)
            .filter(Allocation.department_id == dept.id, Allocation.is_active == True)  # noqa: E712
            .all()
        )
        asset_ids = [a[0] for a in dept_asset_ids]

        total_assets = len(asset_ids)
        allocated_assets = (
            db.query(Asset)
            .filter(Asset.id.in_(asset_ids), Asset.status == "allocated")
            .count()
            if asset_ids
            else 0
        )
        total_cost = (
            db.query(func.coalesce(func.sum(Asset.acquisition_cost), 0))
            .filter(Asset.id.in_(asset_ids))
            .scalar()
            if asset_ids
            else 0
        )
        pending_maint = (
            db.query(MaintenanceRequest)
            .filter(
                MaintenanceRequest.asset_id.in_(asset_ids),
                MaintenanceRequest.status == "pending",
            )
            .count()
            if asset_ids
            else 0
        )

        result.append(DepartmentSummary(
            department_id=dept.id,
            department_name=dept.name,
            total_assets=total_assets,
            allocated_assets=allocated_assets,
            total_employees=emp_count,
            total_cost=float(total_cost),
            pending_maintenance=pending_maint,
        ))

    return result
