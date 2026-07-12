from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user
from app.models.notification import Notification
from app.models.employee import Employee
from app.schemas.notification import NotificationResponse

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("/", response_model=List[NotificationResponse])
def list_notifications(
    since: Optional[datetime] = Query(None),
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Get notifications for the current user, optionally since a timestamp.

    This is the polling endpoint — frontend calls every 20s with `since=<last_timestamp>`.
    """
    query = db.query(Notification).filter(Notification.employee_id == current_user.id)

    if since:
        query = query.filter(Notification.created_at > since)

    return query.order_by(Notification.created_at.desc()).limit(50).all()


@router.put("/read-all", response_model=List[NotificationResponse])
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Mark all notifications of the current user as read."""
    unread_notifications = (
        db.query(Notification)
        .filter(
            Notification.employee_id == current_user.id,
            Notification.is_read == False,
        )
        .all()
    )
    for noti in unread_notifications:
        noti.is_read = True
    db.commit()
    return db.query(Notification).filter(Notification.employee_id == current_user.id).order_by(Notification.created_at.desc()).all()


@router.put("/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """Mark a notification as read."""
    notification = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.employee_id == current_user.id,
        )
        .first()
    )
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    notification.is_read = True
    db.commit()
    db.refresh(notification)

    return notification
