from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.department import Department
from app.models.employee import Employee
from app.schemas.department import DepartmentCreate, DepartmentUpdate, DepartmentResponse
from app.services.activity_log_service import log_activity

router = APIRouter(prefix="/departments", tags=["Departments"])


@router.get("/", response_model=List[DepartmentResponse])
def list_departments(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List departments. Admin sees all, dept head sees own department."""
    query = db.query(Department)
    if current_user.role == "department_head":
        query = query.filter(Department.id == current_user.department_id)
    return query.all()


@router.post("/", response_model=DepartmentResponse, status_code=status.HTTP_201_CREATED)
def create_department(
    payload: DepartmentCreate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin")),
):
    """Create a new department (admin only)."""
    dept = Department(
        name=payload.name,
        parent_department_id=payload.parent_department_id,
        head_employee_id=payload.head_employee_id,
        status=payload.status or "active",
    )
    db.add(dept)
    db.commit()
    db.refresh(dept)

    log_activity(db, current_user.id, "department_created", "department", dept.id)
    db.commit()

    return dept


@router.put("/{department_id}", response_model=DepartmentResponse)
def update_department(
    department_id: int,
    payload: DepartmentUpdate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin")),
):
    """Update a department (admin only)."""
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")

    if payload.name is not None:
        dept.name = payload.name
    if payload.parent_department_id is not None:
        dept.parent_department_id = payload.parent_department_id
    if payload.head_employee_id is not None:
        dept.head_employee_id = payload.head_employee_id
    if payload.status is not None:
        dept.status = payload.status

    db.commit()
    db.refresh(dept)

    log_activity(db, current_user.id, "department_updated", "department", dept.id)
    db.commit()

    return dept
