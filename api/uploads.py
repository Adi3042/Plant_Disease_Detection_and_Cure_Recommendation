"""Validate one in-memory photo before passing its pixels to LiteRT."""

import asyncio
from io import BytesIO

from fastapi import Request
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException as FormError
from starlette.requests import ClientDisconnect

UPLOAD_BYTES = 10_000_000
REQUEST_BYTES = UPLOAD_BYTES + 64_000
PHOTO_PIXELS = 20_000_000
MIME_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


class PhotoError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code


def _too_large() -> PhotoError:
    return PhotoError(413, "photo_too_large", "Choose a photo that is 10 MB or smaller.")


def _invalid_photo() -> PhotoError:
    return PhotoError(400, "invalid_image", "We couldn’t open this image. Try a JPEG, PNG, or WebP.")


def _unsupported_photo() -> PhotoError:
    return PhotoError(415, "unsupported_format", "Choose a JPEG, PNG, or WebP image.")


async def read_upload(request: Request) -> tuple[bytes, str, str | None]:
    """Bound the request before invoking the multipart parser."""
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "multipart/form-data":
        raise PhotoError(415, "invalid_content_type", "Send one photo using multipart form data.")

    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            size = int(content_length)
        except ValueError:
            raise PhotoError(400, "invalid_request", "The upload request is invalid.") from None
        if size < 0:
            raise PhotoError(400, "invalid_request", "The upload request is invalid.")
        if size > REQUEST_BYTES:
            raise _too_large()

    body = bytearray()
    try:
        async with asyncio.timeout(15):
            async for chunk in request.stream():
                if len(body) + len(chunk) > REQUEST_BYTES:
                    raise _too_large()
                body.extend(chunk)
    except TimeoutError:
        raise PhotoError(503, "service_unavailable", "The upload timed out. Try again.") from None
    except ClientDisconnect:
        raise PhotoError(400, "invalid_request", "The upload was interrupted. Try again.") from None

    async def receive():
        payload = bytes(body)
        body.clear()
        return {"type": "http.request", "body": payload, "more_body": False}

    replay = Request(request.scope, receive)
    try:
        async with replay.form(max_files=1, max_fields=1, max_part_size=1024) as form:
            image = form.get("image")
            crop = form.get("crop_id")
            if set(form.keys()) - {"image", "crop_id"} or not isinstance(image, UploadFile):
                raise PhotoError(400, "invalid_request", "Send one photo in the image field.")
            if crop is not None and (not isinstance(crop, str) or not 1 <= len(crop) <= 32):
                raise PhotoError(400, "invalid_crop", "Choose a crop from the list.")
            mime_type = image.content_type or ""
            if mime_type not in MIME_TYPES.values():
                raise _unsupported_photo()
            contents = await image.read(UPLOAD_BYTES + 1)
            if len(contents) > UPLOAD_BYTES:
                raise _too_large()
            return contents, mime_type, crop
    except FormError:
        raise PhotoError(400, "invalid_request", "We couldn’t read the upload. Choose one photo.") from None


def prepare_pixels(contents: bytes, mime_type: str, size: tuple[int, int]) -> np.ndarray:
    """Keep the legacy RGB, bicubic and raw-value input contract for oriented photos."""
    if len(contents) > UPLOAD_BYTES:
        raise _too_large()
    if mime_type not in MIME_TYPES.values():
        raise _unsupported_photo()
    try:
        with Image.open(BytesIO(contents)) as image:
            if MIME_TYPES.get(image.format) != mime_type:
                raise _unsupported_photo()
            if image.width * image.height > PHOTO_PIXELS:
                raise PhotoError(413, "image_dimensions_too_large", "Choose a photo under 20 megapixels.")
            if getattr(image, "is_animated", False):
                raise PhotoError(415, "animated_image", "Choose a still photo.")
            pixels = ImageOps.exif_transpose(image).convert("RGB").resize(size, Image.Resampling.BICUBIC)
            return np.asarray(pixels, dtype=np.float32)[None, ...]
    except Image.DecompressionBombError:
        raise PhotoError(413, "image_dimensions_too_large", "Choose a photo under 20 megapixels.") from None
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError):
        raise _invalid_photo() from None
