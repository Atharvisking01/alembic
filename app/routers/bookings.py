from typing import List, Optional
from datetime import datetime, date
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.dependencies import get_db, get_current_active_user
from app.models.asset import Asset
from app.models.booking import Booking
from app.models.allocation import Allocation
from app.models.employee import Employee
from app.schemas.booking import BookingCreate, BookingResponse
from app.services.notification_service import create_notification
from app.services.activity_log_service import log_activity

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.post("/", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Create a booking for a bookable asset.

    PERMISSION MATRIX (all authenticated users can book):
    - employee: own bookings only (self)
    - department_head: on behalf of dept
    - asset_manager: any
    - admin: any

    CRITICAL BUSINESS LOGIC:
    - Validates the asset is bookable (is_bookable = true)
    - Attempts insert; catches Postgres exclusion constraint violation (23P01)
    - Returns 409 with human-readable overlap message on conflict
    """
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    if not asset.is_bookable:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This asset is not bookable",
        )

    if payload.slot_start >= payload.slot_end:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Slot start must be before slot end",
        )

    # Build the tsrange string for Postgres
    slot_str = f"[{payload.slot_start.isoformat()}, {payload.slot_end.isoformat()})"

    booking = Booking(
        asset_id=payload.asset_id,
        booked_by=current_user.id,
        slot=slot_str,
        purpose=payload.purpose,
    )
    db.add(booking)

    try:
        db.commit()
    except IntegrityError as e:
        db.rollback()
        # Check for exclusion constraint violation (Postgres error code 23P01)
        if hasattr(e.orig, "pgcode") and e.orig.pgcode == "23P01":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Booking conflict: asset '{asset.name}' ({asset.asset_tag}) "
                    f"already has an overlapping booking for the requested time slot "
                    f"({payload.slot_start.strftime('%Y-%m-%d %H:%M')} — "
                    f"{payload.slot_end.strftime('%Y-%m-%d %H:%M')}). "
                    f"Please choose a different time."
                ),
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not create booking: {str(e)}",
        )

    db.refresh(booking)

    create_notification(
        db, current_user.id,
        "booking_confirmed",
        f"Your booking for '{asset.name}' ({payload.slot_start.strftime('%Y-%m-%d %H:%M')} — {payload.slot_end.strftime('%Y-%m-%d %H:%M')}) is confirmed.",
    )
    log_activity(db, current_user.id, "booking_created", "booking", booking.id)
    db.commit()

    resp = BookingResponse(
        id=booking.id,
        asset_id=booking.asset_id,
        booked_by=booking.booked_by,
        booker_name=current_user.name,
        slot_start=payload.slot_start,
        slot_end=payload.slot_end,
        status=booking.status,
        purpose=booking.purpose,
        created_at=booking.created_at,
    )
    return resp


@router.get("/", response_model=List[BookingResponse])
def list_bookings(
    asset_id: Optional[int] = Query(None),
    date_filter: Optional[date] = Query(None, alias="date"),
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List bookings with role-based scoping.

    PERMISSION MATRIX:
    - employee: own bookings only
    - department_head: bookings for assets in own department
    - asset_manager: all bookings
    - admin: all bookings
    """
    query = db.query(Booking)

    # Role-based scoping (server-side only, never from client params)
    if current_user.role == "employee":
        query = query.filter(Booking.booked_by == current_user.id)
    elif current_user.role == "department_head":
        # Bookings for assets allocated to this department
        dept_asset_ids = (
            db.query(Allocation.asset_id)
            .filter(
                Allocation.department_id == current_user.department_id,
                Allocation.is_active == True,  # noqa: E712
            )
            .subquery()
        )
        query = query.filter(Booking.asset_id.in_(dept_asset_ids))
    # admin / asset_manager: no filter — see all

    if asset_id:
        query = query.filter(Booking.asset_id == asset_id)
    if date_filter:
        # Filter bookings that overlap with the given date
        day_start = datetime.combine(date_filter, datetime.min.time())
        day_end = datetime.combine(date_filter, datetime.max.time())
        day_range = f"[{day_start.isoformat()}, {day_end.isoformat()})"
        query = query.filter(
            Booking.slot.op("&&")(day_range)
        )

    bookings = query.order_by(Booking.created_at.desc()).all()

    result = []
    for b in bookings:
        booker = db.query(Employee).filter(Employee.id == b.booked_by).first()
        # Extract start/end from the tsrange
        slot_lower = None
        slot_upper = None
        if b.slot:
            # psycopg2 returns Range objects
            if hasattr(b.slot, "lower"):
                slot_lower = b.slot.lower
                slot_upper = b.slot.upper
        result.append(BookingResponse(
            id=b.id,
            asset_id=b.asset_id,
            booked_by=b.booked_by,
            booker_name=booker.name if booker else None,
            slot_start=slot_lower,
            slot_end=slot_upper,
            status=b.status,
            purpose=b.purpose,
            created_at=b.created_at,
        ))
    return result


@router.put("/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Cancel a booking.

    PERMISSION MATRIX:
    - employee: own bookings only
    - department_head: bookings for assets in own department
    - asset_manager: any
    - admin: any
    """
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if booking.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Booking is already cancelled",
        )

    if booking.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot cancel a completed booking",
        )

    # Role-based scoping
    if current_user.role == "employee":
        if booking.booked_by != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only cancel your own bookings",
            )
    elif current_user.role == "department_head":
        # Check if the booking's asset is in the user's department
        asset_alloc = (
            db.query(Allocation)
            .filter(
                Allocation.asset_id == booking.asset_id,
                Allocation.department_id == current_user.department_id,
                Allocation.is_active == True,  # noqa: E712
            )
            .first()
        )
        if not asset_alloc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only cancel bookings for assets in your department",
            )
    # admin and asset_manager can cancel any booking

    booking.status = "cancelled"
    db.commit()
    db.refresh(booking)

    log_activity(db, current_user.id, "booking_cancelled", "booking", booking.id)
    db.commit()

    slot_lower = None
    slot_upper = None
    if booking.slot and hasattr(booking.slot, "lower"):
        slot_lower = booking.slot.lower
        slot_upper = booking.slot.upper

    return BookingResponse(
        id=booking.id,
        asset_id=booking.asset_id,
        booked_by=booking.booked_by,
        slot_start=slot_lower,
        slot_end=slot_upper,
        status=booking.status,
        purpose=booking.purpose,
        created_at=booking.created_at,
    )
