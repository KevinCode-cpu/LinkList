from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.core.dependencies import COOKIE_NAME, clear_session, get_current_user, set_session
from app.core.firebase import google_auth
from app.core.rate_limit import check_attempt
from app.core.security import hash_password, verify_password
from app.models.user import User
from app.schemas.auth import GoogleLoginRequest, LoginRequest
from app.schemas.user import UserCreate

router = APIRouter(prefix="/auth", tags=["Authentication"])


def account(user: User):
    return {"id": user.id, "name": user.full_name, "role": user.role, "photo": user.profile_image}


@router.post("/register", status_code=201)
def register(data: UserCreate, request: Request, db: Session = Depends(get_db)):
    check_attempt(request, db, "register", 12)
    email = data.email.lower()
    if db.scalar(select(User.id).where(func.lower(User.email) == email)):
        raise HTTPException(409, "An account already uses this email")
    user = User(
        full_name=data.full_name, email=email, phone=data.phone,
        password_hash=hash_password(data.password), role=data.role,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account already uses this email or phone number")
    return {"message": "Account created"}


@router.post("/login")
def login(
    data: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db),
    previous_token: str | None = Cookie(None, alias=COOKIE_NAME),
):
    check_attempt(request, db, "login", 50)
    user = db.scalar(select(User).where(func.lower(User.email) == data.email.strip().lower()))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    if user.password_hash.startswith(("$2a$", "$2b$", "$2y$")) and len(data.password.encode()) <= 72:
        user.password_hash = hash_password(data.password)
    set_session(db, response, user, previous_token)
    return account(user)


@router.post("/google")
def google_login(
    data: GoogleLoginRequest, request: Request, response: Response, db: Session = Depends(get_db),
    previous_token: str | None = Cookie(None, alias=COOKIE_NAME),
):
    sdk = google_auth()
    if sdk is None:
        raise HTTPException(503, "Google sign-in is currently unavailable")
    check_attempt(request, db, "google", 50)
    auth, app = sdk
    try:
        claims = auth.verify_id_token(data.id_token, app=app)
    except (ValueError, auth.InvalidIdTokenError, auth.ExpiredIdTokenError):
        raise HTTPException(401, "Google sign-in could not be verified")
    email = (claims.get("email") or "").lower()
    if not email or claims.get("email_verified") is not True:
        raise HTTPException(401, "A verified Google email address is required")
    if claims.get("firebase", {}).get("sign_in_provider") != "google.com":
        raise HTTPException(401, "Please sign in with Google")
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None:
        user = User(full_name=claims.get("name") or email, email=email, role=data.role, profile_image=claims.get("picture"))
        db.add(user)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            user = db.scalar(select(User).where(func.lower(User.email) == email))
            if user is None:
                raise
    if user.password_hash and user.password_hash != "GOOGLE_LOGIN":
        raise HTTPException(409, "This email already has a password. Sign in with that password.")
    set_session(db, response, user, previous_token)
    return account(user)


@router.get("/session")
def session(user: User = Depends(get_current_user)):
    return account(user)


@router.post("/logout", status_code=204)
def logout(
    response: Response, db: Session = Depends(get_db),
    token: str | None = Cookie(None, alias=COOKIE_NAME),
):
    clear_session(db, response, token)
