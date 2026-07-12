import uuid
import hashlib
from datetime import datetime, timedelta, timezone
from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, Response, Request, status
from sqlalchemy.orm import Session
from app.dependencies import get_db, get_current_user
from app.models.employee import Employee
from app.models.password_reset import PasswordReset
from app.schemas.auth import (
    SignupRequest, LoginRequest, TokenResponse,
    ForgotPasswordRequest, ForgotPasswordResponse,
    ResetPasswordRequest, ResetPasswordResponse,
)
from app.services.auth_service import (
    hash_password, verify_password,
    create_access_token, create_refresh_token, decode_token,
)
from app.services.activity_log_service import log_activity
from jose import JWTError
from sqlalchemy.exc import IntegrityError

router = APIRouter(prefix="/auth", tags=["Auth"])

# --- In-memory rate limiter for login attempts ---
# {key: (attempt_count, lockout_until_timestamp)}
_login_attempts: dict[str, tuple[int, float]] = defaultdict(lambda: (0, 0.0))
_signup_attempts: dict[str, tuple[int, float]] = defaultdict(lambda: (0, 0.0))
MAX_ATTEMPTS = 5
LOCKOUT_SECONDS = 15 * 60  # 15 minutes


def _check_rate_limit(key: str) -> None:
    """Raise 429 if the key is rate-limited."""
    now = datetime.now(timezone.utc).timestamp()
    attempts, lockout_until = _login_attempts[key]
    if now < lockout_until:
        remaining = int(lockout_until - now)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed attempts. Try again in {remaining} seconds.",
        )


def _record_failed_attempt(key: str) -> None:
    """Increment failure count; lock out after MAX_ATTEMPTS."""
    now = datetime.now(timezone.utc).timestamp()
    attempts, lockout_until = _login_attempts[key]
    if now >= lockout_until:
        # Previous lockout expired — reset
        attempts = 0
    attempts += 1
    if attempts >= MAX_ATTEMPTS:
        _login_attempts[key] = (attempts, now + LOCKOUT_SECONDS)
    else:
        _login_attempts[key] = (attempts, lockout_until)


def _clear_attempts(key: str) -> None:
    """Clear rate limit on successful login."""
    _login_attempts.pop(key, None)


def _check_rate_limit_custom(attempts_dict: dict, key: str) -> None:
    """Raise 429 if the key is rate-limited (generic version)."""
    now = datetime.now(timezone.utc).timestamp()
    attempts, lockout_until = attempts_dict[key]
    if now < lockout_until:
        remaining = int(lockout_until - now)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many attempts. Try again in {remaining} seconds.",
        )


def _hash_token(token: str) -> str:
    """SHA-256 hash of the raw reset token (what we store in the DB)."""
    return hashlib.sha256(token.encode()).hexdigest()


# ---------------------------------------------------------------------------
# Signup
# ---------------------------------------------------------------------------
@router.post("/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, response: Response, db: Session = Depends(get_db)):
    """Register a new user. Always creates with role='employee'.

    CRITICAL: Any role field sent by the client is ignored.
    """
    # Rate limit signup attempts by email
    _check_rate_limit_custom(_signup_attempts, f"signup:{payload.email}")

    # Email uniqueness (also enforced at DB level by UNIQUE constraint)
    existing = db.query(Employee).filter(Employee.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    # Password validation already handled by Pydantic field_validator in schema
    employee = Employee(
        name=payload.name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="employee",  # HARDCODED — never trust client-sent role
    )
    db.add(employee)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )
    db.refresh(employee)

    log_activity(db, employee.id, "user_signup", "employee", employee.id)
    db.commit()

    # Generate tokens
    token_data = {
        "sub": str(employee.id),
        "email": employee.email,
        "role": employee.role,
        "department_id": employee.department_id,
    }
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    # Set refresh token as httpOnly cookie
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=True,
        samesite="lax",
        max_age=7 * 24 * 60 * 60,  # 7 days
    )

    return TokenResponse(access_token=access_token)


# ---------------------------------------------------------------------------
# Login
# ---------------------------------------------------------------------------
@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    """Authenticate user and return access token + refresh cookie.

    Rate-limited: 5 failed attempts per email → 15 min lockout.
    """
    # Check rate limit on email
    _check_rate_limit(payload.email)

    employee = db.query(Employee).filter(Employee.email == payload.email).first()
    if not employee or not verify_password(payload.password, employee.password_hash):
        _record_failed_attempt(payload.email)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if employee.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive",
        )

    # Successful login — clear rate limit
    _clear_attempts(payload.email)

    token_data = {
        "sub": str(employee.id),
        "email": employee.email,
        "role": employee.role,
        "department_id": employee.department_id,
    }
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=True,
        samesite="lax",
        max_age=7 * 24 * 60 * 60,
    )

    return TokenResponse(access_token=access_token)


# ---------------------------------------------------------------------------
# Refresh
# ---------------------------------------------------------------------------
@router.post("/refresh", response_model=TokenResponse)
def refresh(request: Request, db: Session = Depends(get_db)):
    """Issue a new access token using the refresh token from httpOnly cookie."""
    refresh_token = request.cookies.get("refresh_token")
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token not found",
        )

    try:
        payload = decode_token(refresh_token)
        if payload.get("type") != "refresh":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type",
            )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token: missing subject",
        )
    try:
        user_id = int(user_id)
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token: malformed subject",
        )
    employee = db.query(Employee).filter(Employee.id == user_id).first()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    token_data = {
        "sub": str(employee.id),
        "email": employee.email,
        "role": employee.role,
        "department_id": employee.department_id,
    }
    new_access_token = create_access_token(token_data)

    return TokenResponse(access_token=new_access_token)


# ---------------------------------------------------------------------------
# Forgot Password
# ---------------------------------------------------------------------------
@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Generate a short-lived password reset token.

    Stores a SHA-256 hash of the token in the password_resets table.
    In dev mode the raw token is returned in the response (no email service).
    """
    employee = db.query(Employee).filter(Employee.email == payload.email).first()
    if not employee:
        # Never reveal whether email exists — return same message
        return ForgotPasswordResponse(
            message="If the email exists, a reset link has been sent."
        )

    # Generate raw token, store its hash
    raw_token = uuid.uuid4().hex + uuid.uuid4().hex  # 64 chars
    token_hash = _hash_token(raw_token)

    reset_entry = PasswordReset(
        employee_id=employee.id,
        token_hash=token_hash,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
    )
    db.add(reset_entry)
    db.commit()

    return ForgotPasswordResponse(
        message="If the email exists, a reset link has been sent.",
    )


# ---------------------------------------------------------------------------
# Reset Password
# ---------------------------------------------------------------------------
@router.post("/reset-password", response_model=ResetPasswordResponse)
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Validate the reset token and update the user's password."""
    token_hash = _hash_token(payload.token)

    reset_entry = (
        db.query(PasswordReset)
        .filter(
            PasswordReset.token_hash == token_hash,
            PasswordReset.used == False,  # noqa: E712
        )
        .first()
    )

    if not reset_entry:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not create booking due to an unexpected error",
        )

    # Check expiry
    if datetime.now(timezone.utc) > reset_entry.expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token has expired",
        )

    # Update password
    employee = db.query(Employee).filter(Employee.id == reset_entry.employee_id).first()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User not found",
        )

    employee.password_hash = hash_password(payload.new_password)
    reset_entry.used = True
    db.commit()

    return ResetPasswordResponse(message="Password has been reset successfully.")
