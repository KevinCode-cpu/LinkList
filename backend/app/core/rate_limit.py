from hashlib import sha256
from time import time

from fastapi import HTTPException, Request
from sqlalchemy import case, delete
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models.auth_attempt import AuthAttempt

WINDOW_SECONDS = 600


def check_attempt(request: Request, db: Session, action: str, limit: int):
    client = request.client.host if request.client else "unknown"
    key = sha256(f"{action}:{client}".encode()).hexdigest()
    now = int(time())
    expires = (now // WINDOW_SECONDS + 1) * WINDOW_SECONDS
    insert = postgres_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    expired = AuthAttempt.expires_at <= now
    statement = insert(AuthAttempt).values(key=key, attempts=1, expires_at=expires)
    attempts = db.scalar(statement.on_conflict_do_update(
        index_elements=[AuthAttempt.key],
        set_={
            "attempts": case((expired, 1), else_=AuthAttempt.attempts + 1),
            "expires_at": case((expired, expires), else_=AuthAttempt.expires_at),
        },
    ).returning(AuthAttempt.attempts))
    db.execute(delete(AuthAttempt).where(AuthAttempt.expires_at < now - 86400))
    db.commit()
    if attempts > limit:
        raise HTTPException(429, "Too many attempts. Try again shortly.", headers={"Retry-After": str(expires - now)})
