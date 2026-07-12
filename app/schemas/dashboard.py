from pydantic import BaseModel
from typing import Optional, Any, List


class DashboardResponse(BaseModel):
    total_assets: int = 0
    available_assets: int = 0
    allocated_assets: int = 0
    under_maintenance: int = 0
    lost_assets: int = 0
    total_employees: int = 0
    active_allocations: int = 0
    pending_maintenance: int = 0
    open_audit_cycles: int = 0
    upcoming_bookings: int = 0
    recent_activity: Optional[List[Any]] = None


class UtilizationReport(BaseModel):
    category: Optional[str] = None
    department: Optional[str] = None
    total_assets: int = 0
    allocated_assets: int = 0
    utilization_rate: float = 0.0


class MaintenanceFrequencyReport(BaseModel):
    asset_id: int
    asset_tag: str
    asset_name: str
    total_requests: int = 0
    resolved_requests: int = 0
    pending_requests: int = 0


class BookingHeatmapEntry(BaseModel):
    day_of_week: int
    hour_of_day: int
    booking_count: int = 0


class DepartmentSummary(BaseModel):
    department_id: int
    department_name: str
    total_assets: int = 0
    allocated_assets: int = 0
    total_employees: int = 0
    total_cost: float = 0.0
    pending_maintenance: int = 0
