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


def create_access_token(data: dict) -> str:
    payload = {**data, "exp": datetime.now(timezone.utc) + timedelta(hours=24)}
    return jwt.encode(payload, signing_key(), algorithm=ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User:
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
    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
    return user
