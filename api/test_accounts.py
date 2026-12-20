import asyncio
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
import pytest

from api import app as service
from api.accounts import AccountService, AccountError, digest
from api.accounts import COOKIE

ORIGIN = "http://localhost:5173"
TOKEN = "test-account-cookie-session-value"
USER = {"_id": "sample-user", "email": "sample@example.test", "epoch": 1, "verified": True}


class Users:
    def __init__(self, existing=None):
        self.existing = existing
        self.deleted = None

    async def find_one(self, matches, *_args):
        if self.existing and all(self.existing.get(k) == v for k, v in matches.items()):
            return self.existing

    async def delete_one(self, matches):
        self.deleted = matches
        return type("Result", (), {"deleted_count": 1})()

    async def find_one_and_update(self, *_args, **_kwargs):
        return None


class Sessions:
    async def delete_many(self, _query):
        return None

    async def find_one(self, request):
        assert request["_id"] == digest(TOKEN)
        return {"account_id": USER["_id"], "epoch": USER["epoch"],
                "expires": datetime.now(UTC) + timedelta(seconds=60)}


def test_missing_user_or_changed_epoch_revokes_session():
    async def run():
        instance = AccountService(type("DB", (), {
            "accounts": Users(USER), "sessions": Sessions(), "auth_rate_limits": object(),
        }), ORIGIN)
        assert await instance.session(TOKEN) == USER
        instance.users.existing = {**USER, "epoch": 2}
        with pytest.raises(AccountError, match="sign_in_required"):
            await instance.session(TOKEN)

    asyncio.run(run())


def test_google_does_not_claim_unverified_existing_account():
    async def run():
        instance = AccountService(type("DB", (), {
            "accounts": Users({**USER, "verified": False}), "sessions": Sessions(), "auth_rate_limits": object(),
        }), ORIGIN)
        with pytest.raises(AccountError, match="google_link_conflict"):
            await instance.google_account({"sub": "google-account", "email": USER["email"], "email_verified": True})

    asyncio.run(run())


def test_account_delete_checks_origin_bounds_body_and_confirms_password(monkeypatch):
    class FakeAccounts:
        origin = ORIGIN
        users = Users(USER)
        sessions = Sessions()

        async def session(self, cookie):
            if cookie != TOKEN:
                raise AccountError(401, "sign_in_required")
            return USER

        async def authenticate(self, email, password):
            if email != USER["email"] or password != "fixture password":
                raise AccountError(401, "invalid_credentials")
            return USER

    async def open_test_accounts():
        return None, FakeAccounts()

    monkeypatch.setattr(service, "open_accounts", open_test_accounts)
    with TestClient(service.create_app(), client=("127.0.0.1", 50000)) as client:
        path = "/api/v1/account/deletion"
        assert client.post(path, json={"password": "fixture password"}).status_code == 403
        headers = {"Origin": ORIGIN, "Cookie": COOKIE + "=" + TOKEN}
        assert client.post(path, headers=headers, json={"password": "x" * 9000}).status_code == 413
        assert client.post(path, headers=headers, json={"password": "incorrect"}).status_code == 403
        response = client.post(path, headers=headers, json={"password": "fixture password"})
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
        assert FakeAccounts.users.deleted["_id"] == USER["_id"]
