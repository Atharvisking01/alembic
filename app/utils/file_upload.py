import os
import uuid
from fastapi import UploadFile, HTTPException, status
from app.config import get_settings

settings = get_settings()

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".txt", ".csv"}
BLOCKED_MIMES = {"text/html", "application/javascript", "text/javascript", "application/xhtml+xml", "image/svg+xml"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


async def save_upload(file: UploadFile, subfolder: str = "") -> str:
    """Save an uploaded file with validation.

    Args:
        file: The uploaded file from FastAPI.
        subfolder: Optional subfolder within uploads (e.g., 'assets', 'maintenance').

    Returns:
        The relative URL path to the saved file (e.g., '/uploads/assets/abc123.jpg').

    Raises:
        HTTPException: if file type is not allowed or file exceeds size limit.
    """
    # Validate file extension
    ext = os.path.splitext(file.filename)[1].lower() if file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File type '{ext}' is not allowed. Allowed types: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    # Validate MIME type
    content_type = file.content_type or ""
    if content_type in BLOCKED_MIMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File type '{content_type}' is not allowed for security reasons.",
        )

    # Read with size limit
    content = b""
    total_size = 0
    while chunk := await file.read(8192):
        total_size += len(chunk)
        if total_size > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File too large. Maximum size is {MAX_FILE_SIZE // (1024 * 1024)} MB.",
            )
        content += chunk

    upload_dir = os.path.join(settings.UPLOAD_DIR, subfolder)
    os.makedirs(upload_dir, exist_ok=True)

    unique_name = f"{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(upload_dir, unique_name)

    with open(file_path, "wb") as f:
        f.write(content)

    return f"/uploads/{subfolder}/{unique_name}" if subfolder else f"/uploads/{unique_name}"
