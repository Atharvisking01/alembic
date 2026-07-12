from sqlalchemy.orm import Session
from app.models.activity_log import ActivityLog


def log_activity(
    db: Session,
    actor_id: int,
    action: str,
    entity_type: str,
    entity_id: int,
) -> ActivityLog:
    """Append an activity log entry. This is append-only — no updates or deletes."""
    log = ActivityLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
    )
    db.add(log)
    return log
