from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_active_user, require_role
from app.models.employee import Employee
from app.schemas.employee import EmployeeResponse, EmployeeRoleUpdate, EmployeeStatusUpdate
from app.services.activity_log_service import log_activity

router = APIRouter(prefix="/employees", tags=["Employees"])

VALID_ROLES = {"employee", "department_head", "asset_manager", "admin"}


@router.get("/", response_model=List[EmployeeResponse])
def list_employees(
    db: Session = Depends(get_db),
    current_user: Employee = Depends(get_current_active_user),
):
    """List employees. Admin sees all, dept head sees own department only."""
    query = db.query(Employee)
    if current_user.role == "department_head":
        query = query.filter(Employee.department_id == current_user.department_id)
    elif current_user.role == "employee":
        # Regular employees can only see themselves
        query = query.filter(Employee.id == current_user.id)
    return query.all()


@router.put("/{employee_id}/role", response_model=EmployeeResponse)
def update_employee_role(
    employee_id: int,
    payload: EmployeeRoleUpdate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin")),
):
    """Promote/demote an employee's role (admin only)."""
    if payload.role not in VALID_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role. Must be one of: {', '.join(VALID_ROLES)}",
        )

    employee = db.query(Employee).filter(Employee.id == employee_id).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    if employee.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot change your own role",
        )

    old_role = employee.role
    employee.role = payload.role
    db.commit()
    db.refresh(employee)

    log_activity(
        db, current_user.id,
        f"role_changed_{old_role}_to_{payload.role}",
        "employee", employee.id,
    )
    db.commit()

    return employee


@router.put("/{employee_id}/status", response_model=EmployeeResponse)
def update_employee_status(
    employee_id: int,
    payload: EmployeeStatusUpdate,
    db: Session = Depends(get_db),
    current_user: Employee = Depends(require_role("admin")),
):
    """Deactivate or activate an employee's account (admin only)."""
    if payload.status not in ("active", "inactive"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid status. Must be 'active' or 'inactive'",
        )

    employee = db.query(Employee).filter(Employee.id == employee_id).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    old_status = employee.status
    employee.status = payload.status
    db.commit()
    db.refresh(employee)

    log_activity(
        db, current_user.id,
        f"status_changed_{old_status}_to_{payload.status}",
        "employee", employee.id,
    )
    db.commit()

    return employee

