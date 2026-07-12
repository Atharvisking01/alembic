"""
Background jobs for AssetFlow ONE.

Uses APScheduler (in-process) — no Redis/Celery dependency.
Jobs:
  1. check_overdue_allocations: hourly — notifies when expected_return_date < today
  2. update_booking_statuses: every 5 min — transitions upcoming→ongoing→completed
"""

import logging
from datetime import datetime, date, timezone
from sqlalchemy.orm import Session
from app.database import SessionLocal
from app.models.allocation import Allocation
from app.models.asset import Asset
from app.models.booking import Booking
from app.models.employee import Employee
from app.models.notification import Notification

logger = logging.getLogger(__name__)


def check_overdue_allocations():
    """Find active allocations past their expected return date and notify."""
    db: Session = SessionLocal()
    try:
        overdue = (
            db.query(Allocation)
            .filter(
                Allocation.is_active == True,  # noqa: E712
                Allocation.expected_return_date != None,  # noqa: E711
                Allocation.expected_return_date < date.today(),
            )
            .all()
        )

        for alloc in overdue:
            asset = db.query(Asset).filter(Asset.id == alloc.asset_id).first()
            asset_name = asset.name if asset else f"Asset #{alloc.asset_id}"

            existing = (
                db.query(Notification)
                .filter(
                    Notification.employee_id == alloc.employee_id,
                    Notification.type == "overdue_allocation",
                    Notification.message.contains(str(alloc.id)),
                )
                .first()
            )
            if not existing:
                db.add(Notification(
                    employee_id=alloc.employee_id,
                    type="overdue_allocation",
                    message=(
                        f"Asset '{asset_name}' (allocation #{alloc.id}) is overdue. "
                        f"Expected return date was {alloc.expected_return_date}."
                    ),
                ))

            if alloc.department_id:
                from app.models.department import Department
                dept = db.query(Department).filter(Department.id == alloc.department_id).first()
                if dept and dept.head_employee_id:
                    db.add(Notification(
                        employee_id=dept.head_employee_id,
                        type="overdue_allocation_dept",
                        message=(
                            f"Overdue asset: '{asset_name}' held by employee #{alloc.employee_id}, "
                            f"expected return was {alloc.expected_return_date}."
                        ),
                    ))

        db.commit()
        if overdue:
            logger.info("Found %d overdue allocations, notifications sent.", len(overdue))

    except Exception as e:
        db.rollback()
        logger.error("Error checking overdue allocations: %s", e)
    finally:
        db.close()


def update_booking_statuses():
    """Transition booking statuses based on current time.

    upcoming → ongoing: when the slot start time has passed
    ongoing → completed: when the slot end time has passed
    """
    db: Session = SessionLocal()
    try:
        now = datetime.now(timezone.utc)

        upcoming = (
            db.query(Booking)
            .filter(Booking.status == "upcoming")
            .all()
        )
        for booking in upcoming:
            if booking.slot and hasattr(booking.slot, "lower") and booking.slot.lower:
                if booking.slot.lower <= now:
                    booking.status = "ongoing"

        ongoing = (
            db.query(Booking)
            .filter(Booking.status == "ongoing")
            .all()
        )
        for booking in ongoing:
            if booking.slot and hasattr(booking.slot, "upper") and booking.slot.upper:
                if booking.slot.upper <= now:
                    booking.status = "completed"

        db.commit()

    except Exception as e:
        db.rollback()
        logger.error("Error updating booking statuses: %s", e)
    finally:
        db.close()
