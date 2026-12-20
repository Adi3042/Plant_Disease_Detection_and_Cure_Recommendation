"""MongoDB account storage and server-issued sessions for Leaf Lab."""

from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from hashlib import sha256
import logging
import os
from secrets import token_urlsafe
import smtplib
import ssl
from typing import Annotated
from urllib.parse import urlsplit

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, BackgroundTasks, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, RedirectResponse
from httpx import HTTPError
from pwdlib import PasswordHash
from pydantic import BaseModel, EmailStr, Field, StringConstraints, ValidationError, field_validator
from pymongo import AsyncMongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError

router = APIRouter(prefix="/api/v1/account")
COOKIE = "leaf_lab_session"
SESSION_AGE = timedelta(days=7)
PASSWORDS = PasswordHash.recommended()
DUMMY_PASSWORD = PASSWORDS.hash(token_urlsafe(32))
NO_STORE = {"Cache-Control": "no-store"}
LOGGER = logging.getLogger(__name__)
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]


class AccountError(Exception):
    def __init__(self, status: int, code: str):
        self.status = status
        self.code = code


class EmailForm(BaseModel):
    email: EmailStr


class LoginForm(EmailForm):
    password: str = Field(min_length=1, max_length=128)


class SignupForm(EmailForm):
    password: str = Field(min_length=12, max_length=128)


class PasswordForm(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class PasswordChange(PasswordForm):
    new_password: str = Field(min_length=12, max_length=128)


class LinkForm(BaseModel):
    token: str = Field(min_length=32, max_length=128)


class PasswordReset(LinkForm):
    new_password: str = Field(min_length=12, max_length=128)


class ProfileForm(BaseModel):
    full_name: str = Field(default="", max_length=80)
    gender: str = Field(default="", max_length=32)
    profile_phone: str = Field(default="", max_length=25)
    website: ShortText = ""
    linkedin: ShortText = ""
    github: ShortText = ""

    @field_validator("website", "linkedin", "github")
    @classmethod
    def https_link(cls, value: str) -> str:
        if value:
            parts = urlsplit(value)
            if parts.scheme != "https" or not parts.hostname or parts.username or parts.password:
                raise ValueError("Enter a valid HTTPS link")
        return value


async def read_form(request: Request, schema):
    if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
        raise AccountError(415, "invalid_request")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > 8192:
            raise AccountError(413, "invalid_request")
        data.extend(chunk)
    try:
        return schema.model_validate_json(data)
    except ValidationError:
        raise AccountError(400, "invalid_request") from None


def digest(value: str) -> str:
    return sha256(value.encode()).hexdigest()


def public_account(user: dict):
    return {"id": user["_id"], "email": user["email"], "profile": user.get("profile", {})}


def send_link(email: str, subject: str, url: str):
    host = os.environ.get("LEAF_LAB_SMTP_HOST")
    sender = os.environ.get("LEAF_LAB_SMTP_FROM")
    if not host or not sender:
        raise AccountError(503, "email_unavailable")
    message = EmailMessage()
    message["From"] = sender
    message["To"] = email
    message["Subject"] = subject
    message.set_content(f"Open this Leaf Lab link from your own browser:\n\n{url}\n\nIf you did not request it, disregard the message.")
    try:
        with smtplib.SMTP(host, int(os.environ.get("LEAF_LAB_SMTP_PORT", "587")), timeout=8) as smtp:
            smtp.starttls(context=ssl.create_default_context())
            username = os.environ.get("LEAF_LAB_SMTP_USERNAME")
            if username:
                smtp.login(username, os.environ.get("LEAF_LAB_SMTP_PASSWORD", ""))
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException, ValueError):
        raise AccountError(503, "email_unavailable") from None


def deliver_email(email: str, url: str):
    try:
        send_link(email, "Your Leaf Lab account link", url)
    except AccountError:
        LOGGER.warning("Account email delivery was unavailable")


class AccountService:
    def __init__(self, database, origin: str, oauth=None):
        self.users = database.accounts
        self.sessions = database.sessions
        self.limits = database.auth_rate_limits
        self.origin = origin
        self.secure = origin.startswith("https://")
        self.oauth = oauth

    async def prepare(self):
        await self.users.create_index("email", unique=True)
        await self.users.create_index("google_sub", unique=True, sparse=True)
        await self.users.create_index("verify.digest", sparse=True)
        await self.users.create_index("reset.digest", sparse=True)
        await self.sessions.create_index("expires", expireAfterSeconds=0)
        await self.sessions.create_index("account_id")
        await self.limits.create_index("expires", expireAfterSeconds=0)

    async def limit(self, action: str, scope: str, maximum: int):
        now = datetime.now(UTC)
        bucket = int(now.timestamp()) // 900
        entry = await self.limits.find_one_and_update(
            {"_id": digest(f"{action}:{scope}:{bucket}")},
            {"$inc": {"count": 1}, "$setOnInsert": {"expires": now + timedelta(minutes=16)}},
            upsert=True, return_document=True,
        )
        if entry["count"] > maximum:
            raise AccountError(429, "rate_limited")

    async def session(self, raw: str):
        if not 32 <= len(raw) <= 128 or not raw.isascii():
            raise AccountError(401, "sign_in_required")
        session = await self.sessions.find_one({"_id": digest(raw), "expires": {"$gt": datetime.now(UTC)}})
        if not session:
            raise AccountError(401, "sign_in_required")
        user = await self.users.find_one({"_id": session["account_id"], "epoch": session["epoch"], "verified": True})
        if not user:
            raise AccountError(401, "sign_in_required")
        return user

    async def start_session(self, user: dict):
        raw = token_urlsafe(32)
        await self.sessions.insert_one({
            "_id": digest(raw), "account_id": user["_id"], "epoch": user["epoch"],
            "expires": datetime.now(UTC) + SESSION_AGE,
        })
        return raw

    async def authenticate(self, email: str, password: str):
        await self.limit("login-email", email, 12)
        user = await self.users.find_one({"email": email})
        stored_password = user.get("password") if user else None
        if not await run_in_threadpool(PASSWORDS.verify, password, stored_password or DUMMY_PASSWORD):
            raise AccountError(401, "invalid_credentials")
        if not user or not stored_password or not user.get("verified"):
            raise AccountError(401, "invalid_credentials")
        return user

    async def issue_link(self, email: str, purpose: str, tasks: BackgroundTasks):
        await self.limit(purpose, email, 4)
        raw = token_urlsafe(32)
        query = {"email": email}
        if purpose == "verify":
            query["verified"] = False
        else:
            query["verified"] = True
        result = await self.users.update_one(query, {"$set": {
            purpose: {"digest": digest(raw), "expires": datetime.now(UTC) + timedelta(minutes=40)},
        }})
        if result.matched_count:
            path = "/auth/callback" if purpose == "verify" else "/reset-password"
            tasks.add_task(deliver_email, email, self.origin + path + "#" + purpose + "=" + raw)

    async def verify_email(self, raw: str):
        result = await self.users.update_one(
            {"verify.digest": digest(raw), "verify.expires": {"$gt": datetime.now(UTC)}, "verified": False},
            {"$set": {"verified": True}, "$unset": {"verify": ""}},
        )
        if not result.modified_count:
            raise AccountError(400, "invalid_link")

    async def reset_password(self, raw: str, password: str):
        match = {"reset.digest": digest(raw), "reset.expires": {"$gt": datetime.now(UTC)}, "verified": True}
        if await self.users.find_one(match, {"_id": 1}) is None:
            raise AccountError(400, "invalid_link")
        password_hash = await run_in_threadpool(PASSWORDS.hash, password)
        result = await self.users.update_one(match, {
            "$set": {"password": password_hash}, "$inc": {"epoch": 1}, "$unset": {"reset": ""},
        })
        if not result.modified_count:
            raise AccountError(400, "invalid_link")

    async def google_account(self, claims):
        subject = claims.get("sub")
        email = claims.get("email")
        if not isinstance(subject, str) or not subject or claims.get("email_verified") is not True or not isinstance(email, str):
            raise AccountError(401, "invalid_credentials")
        user = await self.users.find_one({"google_sub": subject})
        if user:
            return user
        email = email.lower()
        existing = await self.users.find_one({"email": email})
        if existing:
            # Link only after the existing owner independently verified the same address.
            user = await self.users.find_one_and_update({
                "_id": existing["_id"], "verified": True, "google_sub": {"$exists": False},
            }, {"$set": {"google_sub": subject}}, return_document=True)
            if user:
                return user
            raise AccountError(409, "google_link_conflict")
        user = {
            "_id": token_urlsafe(18), "email": email, "verified": True, "google_sub": subject, "epoch": 0,
            "profile": {"full_name": str(claims.get("name") or "")[:80]},
        }
        await self.users.insert_one(user)
        return user


def configure_oauth():
    client_id = os.environ.get("LEAF_LAB_GOOGLE_CLIENT_ID")
    client_secret = os.environ.get("LEAF_LAB_GOOGLE_CLIENT_SECRET")
    if not client_id or not client_secret or not os.environ.get("LEAF_LAB_OAUTH_SESSION_SECRET"):
        return None
    oauth = OAuth()
    return oauth.register(
        name="google", client_id=client_id, client_secret=client_secret,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile", "code_challenge_method": "S256", "trust_env": False},
    )


async def open_accounts():
    uri = os.environ.get("LEAF_LAB_MONGO_URI")
    if not uri:
        return None, None
    origin = os.environ.get("LEAF_LAB_WEB_ORIGIN", "http://localhost:5173").rstrip("/")
    parts = urlsplit(origin)
    if parts.path or parts.query or parts.fragment or parts.username or parts.password or not parts.hostname:
        raise ValueError("LEAF_LAB_WEB_ORIGIN must be an origin")
    if parts.scheme != "https" and (parts.scheme != "http" or parts.hostname not in {"localhost", "127.0.0.1", "::1"}):
        raise ValueError("An HTTPS origin is required outside loopback")
    mongo = AsyncMongoClient(uri, serverSelectionTimeoutMS=4000, timeoutMS=5000)
    try:
        accounts = AccountService(mongo[os.environ.get("LEAF_LAB_MONGO_DATABASE", "leaf_lab_redesign")], origin, configure_oauth())
        await accounts.prepare()
        return mongo, accounts
    except (PyMongoError, ValueError):
        await mongo.close()
        raise


def service_for(request: Request, *, write: bool = False):
    service = request.app.state.accounts
    if service is None:
        raise AccountError(503, "accounts_unavailable")
    if write and request.headers.get("origin") != service.origin:
        raise AccountError(403, "invalid_origin")
    return service


async def require_account(request: Request):
    return await service_for(request, write=True).session(request.cookies.get(COOKIE, ""))


def set_session_cookie(response, service: AccountService, raw: str):
    response.set_cookie(
        COOKIE, raw, max_age=int(SESSION_AGE.total_seconds()), path="/api",
        httponly=True, secure=service.secure, samesite="lax",
    )
    return response


@router.get("/session")
async def session(request: Request):
    service = request.app.state.accounts
    user = None
    if service and request.cookies.get(COOKIE):
        try:
            user = await service.session(request.cookies[COOKIE])
        except AccountError as error:
            if error.status != 401:
                raise
    return JSONResponse({
        "available": service is not None, "google": bool(service and service.oauth),
        "account": public_account(user) if user else None,
    }, headers=NO_STORE)


@router.post("/signup", status_code=202)
async def signup(request: Request, tasks: BackgroundTasks):
    service = service_for(request, write=True)
    form = await read_form(request, SignupForm)
    email = form.email.lower()
    await service.limit("signup", request.client.host, 16)
    if not os.environ.get("LEAF_LAB_SMTP_HOST") or not os.environ.get("LEAF_LAB_SMTP_FROM"):
        raise AccountError(503, "email_unavailable")
    try:
        await service.users.insert_one({
            "_id": token_urlsafe(18), "email": email, "verified": False, "epoch": 0,
            "password": await run_in_threadpool(PASSWORDS.hash, form.password), "profile": {},
        })
    except DuplicateKeyError:
        pass
    await service.issue_link(email, "verify", tasks)
    return JSONResponse({"status": "check_email"}, status_code=202, headers=NO_STORE)


@router.post("/login")
async def login(request: Request):
    service = service_for(request, write=True)
    form = await read_form(request, LoginForm)
    await service.limit("login", request.client.host, 70)
    user = await service.authenticate(form.email.lower(), form.password)
    raw = await service.start_session(user)
    return set_session_cookie(JSONResponse(public_account(user), headers=NO_STORE), service, raw)


@router.post("/verify-email")
async def verify_email(request: Request):
    service = service_for(request, write=True)
    form = await read_form(request, LinkForm)
    await service.verify_email(form.token)
    return JSONResponse({"status": "verified"}, headers=NO_STORE)


@router.post("/request-reset", status_code=202)
async def request_reset(request: Request, tasks: BackgroundTasks):
    service = service_for(request, write=True)
    form = await read_form(request, EmailForm)
    await service.limit("reset-ip", request.client.host, 32)
    if not os.environ.get("LEAF_LAB_SMTP_HOST") or not os.environ.get("LEAF_LAB_SMTP_FROM"):
        raise AccountError(503, "email_unavailable")
    await service.issue_link(form.email.lower(), "reset", tasks)
    return JSONResponse({"status": "check_email"}, status_code=202, headers=NO_STORE)


@router.post("/reset-password")
async def reset_password(request: Request):
    service = service_for(request, write=True)
    form = await read_form(request, PasswordReset)
    await service.limit("finish-reset", request.client.host, 24)
    await service.reset_password(form.token, form.new_password)
    response = JSONResponse({"status": "updated"}, headers=NO_STORE)
    response.delete_cookie(COOKIE, path="/api")
    return response


@router.put("/profile")
async def profile(request: Request):
    service = service_for(request, write=True)
    user = await require_account(request)
    form = await read_form(request, ProfileForm)
    values = form.model_dump()
    match = {"_id": user["_id"], "epoch": user["epoch"]}
    result = await service.users.update_one(match, {"$set": {"profile": values}})
    if not result.matched_count:
        raise AccountError(401, "sign_in_required")
    return JSONResponse(public_account({**user, "profile": values}), headers=NO_STORE)


@router.post("/change-password")
async def change_password(request: Request):
    service = service_for(request, write=True)
    user = await require_account(request)
    form = await read_form(request, PasswordChange)
    await service.authenticate(user["email"], form.password)
    password = await run_in_threadpool(PASSWORDS.hash, form.new_password)
    changed = await service.users.find_one_and_update(
        {"_id": user["_id"], "epoch": user["epoch"], "password": user.get("password")},
        {"$set": {"password": password}, "$inc": {"epoch": 1}, "$unset": {"reset": ""}},
        return_document=True,
    )
    if not changed:
        raise AccountError(409, "account_changed")
    raw = await service.start_session(changed)
    return set_session_cookie(JSONResponse({"status": "updated"}, headers=NO_STORE), service, raw)


@router.post("/deletion")
async def remove_account(request: Request):
    service = service_for(request, write=True)
    user = await require_account(request)
    form = await read_form(request, PasswordForm)
    try:
        await service.authenticate(user["email"], form.password)
    except AccountError as error:
        if error.code != "invalid_credentials":
            raise
        raise AccountError(403, "password_confirmation_failed") from None
    result = await service.users.delete_one({"_id": user["_id"], "epoch": user["epoch"], "password": user.get("password")})
    if not result.deleted_count:
        raise AccountError(409, "account_changed")
    try:
        await service.sessions.delete_many({"account_id": user["_id"]})
    except PyMongoError:
        # Sessions are already unusable because their account is gone.
        LOGGER.warning("Revoked account sessions await database expiry")
    response = JSONResponse({"status": "deleted"}, headers=NO_STORE)
    response.delete_cookie(COOKIE, path="/api")
    return response


@router.post("/logout")
async def logout(request: Request):
    service = service_for(request, write=True)
    cookie = request.cookies.get(COOKIE)
    if cookie and len(cookie) <= 128:
        await service.sessions.delete_one({"_id": digest(cookie)})
    response = JSONResponse({"status": "signed_out"}, headers=NO_STORE)
    response.delete_cookie(COOKIE, path="/api")
    return response


@router.get("/google")
async def start_google(request: Request):
    service = service_for(request)
    if service.oauth is None:
        raise AccountError(503, "accounts_unavailable")
    await service.limit("start-google", request.client.host, 25)
    try:
        return await service.oauth.authorize_redirect(request, service.origin + "/api/v1/account/google/callback")
    except HTTPError:
        return RedirectResponse(service.origin + "/auth/callback?google=error", headers=NO_STORE)


@router.get("/google/callback")
async def google_callback(request: Request):
    service = service_for(request)
    if service.oauth is None:
        raise AccountError(503, "accounts_unavailable")
    try:
        token = await service.oauth.authorize_access_token(request)
        user = await service.google_account(token.get("userinfo", {}))
        raw = await service.start_session(user)
    except (OAuthError, AccountError, DuplicateKeyError, HTTPError):
        return RedirectResponse(service.origin + "/auth/callback?google=error", headers=NO_STORE)
    return set_session_cookie(RedirectResponse(service.origin + "/auth/callback?google=ok", headers=NO_STORE), service, raw)
