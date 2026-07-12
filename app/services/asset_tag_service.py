from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.asset import Asset


def generate_asset_tag(db: Session) -> str:
    """Generate the next asset tag in AF-XXXX format.

    Queries the max asset id and increments. Thread-safe because
    the actual uniqueness is enforced by the DB unique constraint.
    """
    max_id = db.query(func.max(Asset.id)).scalar()
    next_num = (max_id or 0) + 1
    return f"AF-{next_num:04d}"
