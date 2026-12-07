from datetime import datetime, timedelta, timezone
from hashlib import sha256
from os import getenv
from secrets import token_urlsafe

from fastapi import Cookie, Depends, HTTPException, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.models.session import LoginSession
from app.models.user import User

COOKIE_NAME = "linklist_session"
SESSION_DAYS = 7
COOKIE_SECURE = getenv("COOKIE_SECURE", "false").lower() == "true"


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def digest_token(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def get_current_user(
    session_token: str | None = Cookie(None, alias=COOKIE_NAME),
    db: Session = Depends(get_db),
) -> User:
    if session_token and len(session_token) <= 128:
        user = db.scalar(
            select(User).join(LoginSession, LoginSession.user_id == User.id).where(
                LoginSession.token_digest == digest_token(session_token),
                LoginSession.expires_at > now(),
            )
        )
        if user is not None:
            return user
    raise HTTPException(401, "Please sign in to continue")


def require_customer(user: User = Depends(get_current_user)) -> User:
    if user.role != "customer":
        raise HTTPException(403, "A customer account is required")
    return user


def require_provider(user: User = Depends(get_current_user)) -> User:
    if user.role != "provider":
        raise HTTPException(403, "A provider account is required")
    return user


def set_session(db: Session, response: Response, user: User, previous_token: str | None):
    if previous_token and len(previous_token) <= 128:
        db.execute(delete(LoginSession).where(LoginSession.token_digest == digest_token(previous_token)))
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now()))
    token = token_urlsafe(32)
    db.add(LoginSession(user_id=user.id, token_digest=digest_token(token), expires_at=now() + timedelta(days=SESSION_DAYS)))
    db.commit()
    response.set_cookie(
        COOKIE_NAME, token, max_age=SESSION_DAYS * 86400,
        httponly=True, secure=COOKIE_SECURE, samesite="lax",
    )


def clear_session(db: Session, response: Response, token: str | None):
    if token and len(token) <= 128:
        db.execute(delete(LoginSession).where(LoginSession.token_digest == digest_token(token)))
        db.commit()
    response.delete_cookie(COOKIE_NAME, httponly=True, secure=COOKIE_SECURE, samesite="lax")
