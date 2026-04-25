import base64
import hashlib
import hmac
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

try:
    import bcrypt
except ImportError:  # pragma: no cover - dependency fallback for constrained local envs
    bcrypt = None

from app.config import get_settings


COMMON_PASSWORDS = {"password", "password123", "12345678", "qwerty123", "cryptosim", "letmein123"}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def validate_password_strength(password: str) -> None:
    if len(password or "") < 8:
        raise ValueError("Password must be at least 8 characters")
    if password.strip().lower() in COMMON_PASSWORDS:
        raise ValueError("Password is too common")
    if password.strip() == "":
        raise ValueError("Password must not be empty")


def hash_password(password: str) -> str:
    validate_password_strength(password)
    if bcrypt is not None:
        return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 390000)
    return f"pbkdf2_sha256${salt}${base64.urlsafe_b64encode(digest).decode('ascii')}"


def verify_password(password: str, password_hash: str) -> bool:
    if password_hash.startswith("$2") and bcrypt is not None:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    if password_hash.startswith("pbkdf2_sha256$"):
        _, salt, expected = password_hash.split("$", 2)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 390000)
        return hmac.compare_digest(base64.urlsafe_b64encode(digest).decode("ascii"), expected)
    return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _unb64(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(user_id: int) -> str:
    settings = get_settings()
    payload = {"sub": str(user_id), "exp": int((utc_now() + timedelta(minutes=settings.access_token_minutes)).timestamp())}
    header = {"alg": "HS256", "typ": "JWT"}
    body = f"{_b64(json.dumps(header, separators=(',', ':')).encode())}.{_b64(json.dumps(payload, separators=(',', ':')).encode())}"
    signature = hmac.new(settings.auth_secret_key.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).digest()
    return f"{body}.{_b64(signature)}"


def decode_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        header_b64, payload_b64, signature_b64 = token.split(".")
        body = f"{header_b64}.{payload_b64}"
        expected = _b64(hmac.new(settings.auth_secret_key.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).digest())
        if not hmac.compare_digest(expected, signature_b64):
            raise ValueError("Invalid token signature")
        payload = json.loads(_unb64(payload_b64))
        if int(payload.get("exp", 0)) < int(utc_now().timestamp()):
            raise ValueError("Token expired")
        return payload
    except Exception as exc:
        raise ValueError("Invalid access token") from exc


def create_refresh_token() -> str:
    return secrets.token_urlsafe(48)
