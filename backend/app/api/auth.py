from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from firebase_admin import auth as firebase_auth
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.firebase import google_app
from app.core.security import create_access_token, hash_password, is_admin_email, verify_password
from app.models.user import User
from app.schemas.auth import GoogleLoginRequest, LoginRequest, Token
from app.schemas.user import UserCreate

router = APIRouter(prefix="/auth", tags=["Authentication"])


def find_user(db: Session, email: str):
    return db.scalar(select(User).where(func.lower(User.email) == email.strip().lower()).order_by(User.id).limit(1))


def login_response(user: User, *, admin: bool = False):
    claims = {"user_id": user.id}
    if admin:
        claims["verified_google_admin"] = True
    return {
        "access_token": create_access_token(claims, timedelta(hours=1) if admin else timedelta(hours=24)),
        "token_type": "bearer",
        "role": user.role,
        "name": user.full_name or "",
        "user_id": user.id,
        "is_admin": admin,
    }


@router.post("/register")
def register(user: UserCreate, db: Session = Depends(get_db)):
    if user.role not in {"customer", "provider"}:
        raise HTTPException(422, "Select a customer or provider account")
    if not user.full_name.strip() or len(user.full_name.strip()) > 100:
        raise HTTPException(422, "Enter your full name")
    min_length = 8 if user.role == "provider" else 6
    if len(user.password) < min_length or len(user.password.encode()) > 72:
        raise HTTPException(422, f"Use at least {min_length} characters and at most 72 bytes for your password")
    if find_user(db, user.email):
        raise HTTPException(400, "Email already registered")
    phone = user.phone.strip() or None
    if phone and db.scalar(select(User.id).where(User.phone == phone)):
        raise HTTPException(400, "Phone already registered")
    db.add(User(
        full_name=user.full_name.strip(), email=user.email.strip().lower(), phone=phone,
        password_hash=hash_password(user.password), role=user.role,
    ))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(400, "Email or phone already registered") from exc
    return {"message": "User registered successfully"}


@router.post("/login", response_model=Token, response_model_exclude_defaults=True)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = find_user(db, data.email)
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(400, "Invalid email or password")
    return login_response(user)


@router.post("/google", response_model=Token, response_model_exclude_defaults=True)
def google_login(data: GoogleLoginRequest, db: Session = Depends(get_db)):
    try:
        app = google_app()
    except (OSError, ValueError) as exc:
        raise HTTPException(503, "Google sign-in is temporarily unavailable") from exc
    if app is None:
        raise HTTPException(503, "Google sign-in is temporarily unavailable")
    try:
        claims = firebase_auth.verify_id_token(data.id_token, app=app)
    except (ValueError, firebase_auth.InvalidIdTokenError) as exc:
        raise HTTPException(401, "Google sign-in could not be verified") from exc
    email = claims.get("email")
    if not email or claims.get("email_verified") is not True:
        raise HTTPException(401, "A verified Google email is required")
    if claims.get("firebase", {}).get("sign_in_provider") != "google.com":
        raise HTTPException(401, "Sign in with a Google account")
    admin = is_admin_email(email)
    user = find_user(db, email)
    if user is None:
        user = User(
            full_name=claims.get("name") or email, email=email.strip().lower(),
            password_hash="GOOGLE_LOGIN", role=data.role, is_verified=True,
        )
        db.add(user)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            user = find_user(db, email)
            if user is None:
                raise HTTPException(409, "Google sign-in could not be completed") from exc
    if user.password_hash and user.password_hash != "GOOGLE_LOGIN" and not admin:
        raise HTTPException(409, "This email already has a password. Sign in with that password.")
    return login_response(user, admin=admin)
