from datetime import timezone, timedelta

from fastapi import HTTPException, Request, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Account, AuthSession, EquitySnapshot, Order, Position, Trade, User, utc_now
from app.schemas import RegisterRequest, UpdateProfileRequest
from app.security import create_refresh_token, hash_password, normalize_email, token_hash, validate_password_strength, verify_password
from app.trading import INITIAL_BALANCE, get_or_create_account


def user_response(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "display_name": user.display_name,
        "avatar_url": user.avatar_url,
        "preferred_language": user.preferred_language,
        "preferred_theme": user.preferred_theme,
        "is_guest": user.is_guest,
        "created_at": user.created_at,
        "last_login_at": user.last_login_at,
    }


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == normalize_email(email)))


def create_user(db: Session, request: RegisterRequest, is_guest: bool = False) -> User:
    email = normalize_email(request.email)
    if get_user_by_email(db, email):
        raise HTTPException(status_code=400, detail="Email is already registered")
    if request.username and db.scalar(select(User).where(User.username == request.username.strip())):
        raise HTTPException(status_code=400, detail="Username is already registered")
    try:
        password_hash = hash_password(request.password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    display_name = (request.display_name or email.split("@")[0]).strip()[:120] or "CryptoSim Trader"
    user = User(
        email=email,
        username=request.username.strip() if request.username else None,
        password_hash=password_hash,
        display_name=display_name,
        is_guest=is_guest,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    get_or_create_account(db, user.id)
    return user


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = get_user_by_email(db, email)
    if not user or user.is_deleted or not user.is_active:
        return None
    if not verify_password(password, user.password_hash):
        return None
    user.last_login_at = utc_now()
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def create_session(db: Session, user: User, request: Request | None = None) -> tuple[str, AuthSession]:
    settings = get_settings()
    refresh = create_refresh_token()
    session = AuthSession(
        user_id=user.id,
        token_hash=token_hash(refresh),
        expires_at=utc_now() + timedelta(days=settings.refresh_token_days),
        user_agent=request.headers.get("user-agent")[:300] if request and request.headers.get("user-agent") else None,
        ip_address=request.client.host if request and request.client else None,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return refresh, session


def get_valid_session(db: Session, refresh_token: str) -> AuthSession:
    session = db.scalar(select(AuthSession).where(AuthSession.token_hash == token_hash(refresh_token)))
    now = utc_now()
    expires_at = session.expires_at if session else None
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if not session or session.revoked_at or not expires_at or expires_at < now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
    return session


def revoke_session(db: Session, refresh_token: str) -> None:
    session = get_valid_session(db, refresh_token)
    session.revoked_at = utc_now()
    db.add(session)
    db.commit()


def revoke_all_sessions(db: Session, user_id: int) -> None:
    sessions = db.scalars(select(AuthSession).where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))).all()
    for session in sessions:
        session.revoked_at = utc_now()
        db.add(session)
    db.commit()


def update_user_profile(db: Session, user: User, request: UpdateProfileRequest) -> User:
    if request.username is not None and request.username != user.username:
        username = request.username.strip() or None
        if username and db.scalar(select(User).where(User.username == username, User.id != user.id)):
            raise HTTPException(status_code=400, detail="Username is already registered")
        user.username = username
    if request.display_name is not None:
        user.display_name = request.display_name.strip()[:120] or user.display_name
    if request.avatar_url is not None:
        user.avatar_url = request.avatar_url.strip()[:500] or None
    if request.preferred_language is not None:
        user.preferred_language = request.preferred_language
    if request.preferred_theme is not None:
        user.preferred_theme = request.preferred_theme
    user.updated_at = utc_now()
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    if not verify_password(current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    try:
        validate_password_strength(new_password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    user.password_hash = hash_password(new_password)
    user.updated_at = utc_now()
    db.add(user)
    revoke_all_sessions(db, user.id)


def delete_user_account(db: Session, user: User) -> None:
    db.execute(delete(Trade).where(Trade.user_id == user.id))
    db.execute(delete(Order).where(Order.user_id == user.id))
    db.execute(delete(Position).where(Position.user_id == user.id))
    db.execute(delete(EquitySnapshot).where(EquitySnapshot.user_id == user.id))
    db.execute(delete(Account).where(Account.user_id == user.id))
    revoke_all_sessions(db, user.id)
    user.email = f"deleted_user_{user.id}@deleted.local"
    user.username = None
    user.display_name = "Deleted User"
    user.is_deleted = True
    user.is_active = False
    user.deleted_at = utc_now()
    user.updated_at = utc_now()
    db.add(user)
    db.commit()
