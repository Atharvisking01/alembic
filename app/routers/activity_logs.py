from typing import List, Optional
from datetime import date, timedelta
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.dependencies import get_db, require_role
from app.models.activity_log import ActivityLog
from app.models.employee import Employee
from app.schemas.activity_log import ActivityLogResponse

router = APIRouter(prefix="/activity-logs", tags=["Activity Logs"])


@router.get("/", response_model=List[ActivityLogResponse])
def list_activity_logs(
    actor: Optional[int] = Query(None),
    entity: Optional[str] = Query(None),
    date_filter: Optional[date] = Query(None, alias="date"),
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin")),
):
    """List activity logs (admin only). Filterable by actor, entity type, and date."""
    query = db.query(ActivityLog)

    if actor:
        query = query.filter(ActivityLog.actor_id == actor)
    if entity:
        query = query.filter(ActivityLog.entity_type == entity)
    if date_filter:
        next_day = date_filter + timedelta(days=1)
        query = query.filter(
            ActivityLog.created_at >= date_filter,
            ActivityLog.created_at < next_day,
        )

    return query.order_by(ActivityLog.created_at.desc()).limit(200).all()
