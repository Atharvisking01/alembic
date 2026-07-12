from sqlalchemy.orm import Session
from app.models.notification import Notification


def create_notification(
    db: Session,
    employee_id: int,
    type: str,
    message: str,
) -> Notification:
    """Create a notification for an employee.

    Used by routers to notify users of asset assignments, maintenance
    approvals, booking reminders, etc.
    """
    notification = Notification(
        employee_id=employee_id,
        type=type,
        message=message,
    )
    db.add(notification)
    return notification
