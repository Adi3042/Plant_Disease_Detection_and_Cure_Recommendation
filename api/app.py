"""Versioned API for local model verification."""

from contextlib import asynccontextmanager
import logging
import os
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError
from starlette.middleware.sessions import SessionMiddleware
from pydantic import BaseModel

from .accounts import AccountError, open_accounts, require_account, router as accounts_router
from .catalog import load_catalog
from .model import CROPS, Candidate, LeafModel
from .uploads import PhotoError, prepare_pixels, read_upload

LOGGER = logging.getLogger(__name__)
NO_STORE = {"Cache-Control": "no-store"}
MAX_ACTIVE_ANALYSES = 4
# Provisional threshold for local model verification.
LOCAL_MIN_SCORE = 0.98


class Finding(BaseModel):
    id: str
    label: str


class Prediction(BaseModel):
    status: Literal["healthy", "likely", "uncertain"]
    model_version: str
    reason: Literal["weak_match", "crop_mismatch"] | None = None
    leaf_class: Finding | None = None
    crop: Finding | None = None
    guide_id: str | None = None


def _result(
    candidate: Candidate, model_version: str, crop_id: str | None, guide_id: str | None = None,
) -> Prediction:
    match = candidate.model_class
    if crop_id and crop_id != match.crop_id:
        return Prediction(status="uncertain", model_version=model_version, reason="crop_mismatch")
    if candidate.score < LOCAL_MIN_SCORE:
        return Prediction(status="uncertain", model_version=model_version, reason="weak_match")
    return Prediction(
        status="healthy" if match.healthy else "likely",
        model_version=model_version,
        leaf_class=Finding(id=match.id, label=match.label),
        crop=Finding(id=match.crop_id, label=CROPS[match.crop_id]),
        guide_id=guide_id,
    )


def _error(status: int, code: str, message: str) -> JSONResponse:
    headers = {**NO_STORE, "Retry-After": "1"} if status == 429 else NO_STORE
    return JSONResponse(
        status_code=status, content={"error": {"code": code, "message": message}}, headers=headers,
    )


def _local_client(request: Request) -> bool:
    return request.client is not None and request.client.host in {"127.0.0.1", "::1"}


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.model = None
        app.state.catalog = None
        app.state.active_analyses = 0
        if os.environ.get("LEAF_LAB_LOCAL_INFERENCE") == "1":
            try:
                app.state.model = await run_in_threadpool(LeafModel)
            except Exception as error:
                LOGGER.error("Could not load the pinned model (%s)", type(error).__name__)
            try:
                app.state.catalog = await run_in_threadpool(load_catalog)
            except (OSError, ValueError) as error:
                LOGGER.error("Could not load the guide catalog (%s)", type(error).__name__)
        mongo = None
        app.state.accounts = None
        try:
            mongo, app.state.accounts = await open_accounts()
        except (ValueError, PyMongoError) as error:
            LOGGER.error("Could not initialize accounts (%s)", type(error).__name__)
        try:
            yield
        finally:
            if mongo is not None:
                await mongo.close()
            app.state.model = None
            app.state.catalog = None
            app.state.accounts = None

    app = FastAPI(title="Leaf Lab API", version="0.6.0", lifespan=lifespan)
    app.include_router(accounts_router)
    if oauth_secret := os.environ.get("LEAF_LAB_OAUTH_SESSION_SECRET"):
        app.add_middleware(
            SessionMiddleware, secret_key=oauth_secret, session_cookie="leaf_lab_oauth",
            max_age=600, path="/api/v1/account/google", same_site="lax",
            https_only=os.environ.get("LEAF_LAB_WEB_ORIGIN", "").startswith("https://"),
        )

    @app.get("/healthz")
    async def health():
        return {"status": "ok"}

    @app.get("/readyz")
    async def ready(request: Request):
        if request.app.state.model is None or request.app.state.accounts is None:
            return _error(503, "service_unavailable", "Local analysis is unavailable.")
        return {"status": "ready", "model_version": request.app.state.model.version}

    @app.exception_handler(AccountError)
    async def account_error(_request: Request, error: AccountError):
        messages = {
            "sign_in_required": "Sign in to analyze an uploaded photo.",
            "password_confirmation_failed": "The account password could not be confirmed.",
            "invalid_request": "The password confirmation request was invalid.",
        }
        return _error(error.status, error.code, messages.get(error.code, "The account service is unavailable."))

    @app.exception_handler(PyMongoError)
    async def database_error(_request: Request, _error_details: PyMongoError):
        return _error(503, "accounts_unavailable", "The account service is unavailable.")

    @app.post("/api/v1/predictions", response_model=Prediction)
    async def analyze(request: Request):
        state = request.app.state
        model = state.model
        catalog = state.catalog
        if model is None or not _local_client(request):
            return _error(503, "service_unavailable", "Analysis is temporarily unavailable. Try the sample.")

        # The check and increment run on this worker's event loop without an await in between.
        if state.active_analyses >= MAX_ACTIVE_ANALYSES:
            return _error(429, "rate_limited", "Please wait a moment before analyzing another photo.")
        state.active_analyses += 1
        try:
            await require_account(request)
            contents, mime_type, crop = await read_upload(request)
            if crop is not None and crop not in CROPS:
                return _error(400, "invalid_crop", "Choose a crop from the list.")
            pixels = await run_in_threadpool(prepare_pixels, contents, mime_type, model.size)
            candidate = await run_in_threadpool(model.candidate, pixels)
            guide_id = catalog.guide_id_for(candidate.model_class.id, allow_preview=True) if catalog else None
            prediction = _result(candidate, model.version, crop, guide_id)
            return JSONResponse(content=prediction.model_dump(), headers=NO_STORE)
        except PhotoError as error:
            return _error(error.status, error.code, str(error))
        except (AccountError, PyMongoError):
            raise
        except Exception as error:
            LOGGER.error("Could not complete analysis (%s)", type(error).__name__)
            return _error(503, "service_unavailable", "Analysis is temporarily unavailable. Try again.")
        finally:
            state.active_analyses -= 1

    return app


app = create_app()
