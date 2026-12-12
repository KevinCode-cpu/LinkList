from datetime import datetime, timedelta, timezone
from os import getenv

import bcrypt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.models.user import User

ALGORITHM = "HS256"
security = HTTPBearer(auto_error=False)


def signing_key() -> str:
    secret = getenv("JWT_SECRET")
    if not secret:
        raise HTTPException(503, "Sign-in is temporarily unavailable")
    return secret


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode()[:72], bcrypt.gensalt()).decode()


def verify_password(password: str, hashed_password: str | None) -> bool:
    if not hashed_password:
        return False
    try:
        return bcrypt.checkpw(password.encode()[:72], hashed_password.encode())
    except ValueError:
        return False


def create_access_token(data: dict, lifetime: timedelta = timedelta(hours=24)) -> str:
    payload = {**data, "exp": datetime.now(timezone.utc) + lifetime}
    return jwt.encode(payload, signing_key(), algorithm=ALGORITHM)


def session_claims(credentials: HTTPAuthorizationCredentials | None):
    unauthorized = HTTPException(401, "Invalid or expired session", headers={"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorized
    try:
        claims = jwt.decode(
            credentials.credentials, signing_key(), algorithms=[ALGORITHM], options={"require_exp": True},
        )
        user_id = claims.get("user_id")
        if type(user_id) is not int or user_id <= 0:
            raise unauthorized
    except JWTError as exc:
        raise unauthorized from exc
    return claims


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    user = db.get(User, session_claims(credentials)["user_id"])
    if user is None:
        raise HTTPException(401, "Invalid or expired session", headers={"WWW-Authenticate": "Bearer"})
    return user


def is_admin_email(email: str | None) -> bool:
    configured_email = getenv("LINKLIST_ADMIN_EMAIL", "").strip().casefold()
    return bool(configured_email and email and email.strip().casefold() == configured_email)


def require_admin(
    user: User = Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> User:
    if session_claims(credentials).get("verified_google_admin") is not True or not is_admin_email(user.email):
        raise HTTPException(403, "Sign in with the configured Google admin account")
    return user
