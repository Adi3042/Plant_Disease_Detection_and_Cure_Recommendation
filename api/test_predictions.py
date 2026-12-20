from concurrent.futures import ThreadPoolExecutor
from io import BytesIO

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image
import pytest

from api import app as service
from api.model import Candidate, LeafModel, ModelClass
from api.uploads import PHOTO_PIXELS, REQUEST_BYTES, UPLOAD_BYTES, prepare_pixels

ENDPOINT = "/api/v1/predictions"
HEADERS = {"Origin": "http://localhost:5173", "Cookie": "leaf_lab_session=fixture-session"}


def make_photo(fmt="PNG", color="red", size=(8, 5), **kwargs):
    output = BytesIO()
    with Image.new("RGB", size, color) as image:
        image.save(output, fmt, **kwargs)
    return output.getvalue()


class LocalModel:
    size = (128, 128)
    version = "test-version"

    def candidate(self, pixels):
        red, green, _ = pixels[0, 0, 0]
        if red > green:
            return Candidate(ModelClass("class-42", "Tomato Early Blight", "tomato", False), .99, .80)
        return Candidate(ModelClass("class-43", "Tomato Healthy", "tomato", True), .99, .80)


class LocalAccounts:
    origin = "http://localhost:5173"

    async def session(self, token):
        if token != "fixture-session":
            raise service.AccountError(401, "sign_in_required")
        return "user-id", "sample@example.test"


@pytest.fixture(autouse=True)
def mock_accounts(monkeypatch):
    async def open_test_accounts():
        return None, LocalAccounts()

    monkeypatch.setattr(service, "open_accounts", open_test_accounts)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("LEAF_LAB_LOCAL_INFERENCE", "1")
    monkeypatch.setattr(service, "LeafModel", LocalModel)
    with TestClient(service.create_app(), client=("127.0.0.1", 50001)) as client:
        client.headers.update(HEADERS)
        yield client


def post_photo(client, image=None, mime="image/png", crop=None):
    files = {"image": ("local.jpg", make_photo() if image is None else image, mime)}
    return client.post(ENDPOINT, headers=HEADERS, files=files, data={"crop_id": crop} if crop is not None else None)


def assert_error(response, status, code):
    assert response.status_code == status
    assert response.json()["error"]["code"] == code
    assert response.headers["cache-control"] == "no-store"
    assert "local.jpg" not in response.text


def test_default_gate_and_process_health(monkeypatch):
    monkeypatch.delenv("LEAF_LAB_LOCAL_INFERENCE", raising=False)
    with TestClient(service.create_app(), client=("127.0.0.1", 50001)) as client:
        assert client.get("/healthz").json() == {"status": "ok"}
        assert client.get("/readyz").status_code == 503
        assert_error(post_photo(client), 503, "service_unavailable")


def test_local_only_gate_and_readiness(client):
    assert client.get("/readyz").json() == {"status": "ready", "model_version": "test-version"}
    with TestClient(service.create_app(), client=("192.0.2.10", 50001)) as external:
        assert_error(post_photo(external), 503, "service_unavailable")


def test_results_preserve_class_identity_and_crop_is_optional(client):
    likely = post_photo(client).json()
    assert likely == {
        "status": "likely",
        "model_version": "test-version",
        "reason": None,
        "leaf_class": {"id": "class-42", "label": "Tomato Early Blight"},
        "crop": {"id": "tomato", "label": "Tomato"},
        "guide_id": "tomato-early-blight",
    }
    response = post_photo(client, make_photo(color="green"), crop="tomato")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["status"] == "healthy"
    assert response.json()["guide_id"] is None

    different_crop = post_photo(client, crop="potato").json()
    assert different_crop["status"] == "uncertain"
    assert different_crop["reason"] == "crop_mismatch"
    assert different_crop["leaf_class"] is None and different_crop["crop"] is None
    assert different_crop["guide_id"] is None
    assert_error(post_photo(client, crop="guardrail"), 400, "invalid_crop")


def test_low_score_abstains():
    label = ModelClass("class-42", "Tomato Early Blight", "tomato", False)
    result = service._result(Candidate(label, .30, .10), "local-test", "tomato")
    assert result.status == "uncertain"
    assert result.reason == "weak_match"
    assert result.leaf_class is None and result.guide_id is None


@pytest.mark.parametrize(("fmt", "mime"), [("PNG", "image/png"), ("JPEG", "image/jpeg"), ("WEBP", "image/webp")])
def test_supported_formats(client, fmt, mime):
    assert post_photo(client, make_photo(fmt), mime=mime).status_code == 200


def test_invalid_and_when_partially_read_recover(client):
    assert_error(post_photo(client, b"unreadable"), 400, "invalid_image")
    assert_error(post_photo(client, make_photo(), mime="image/jpeg"), 415, "unsupported_format")
    assert_error(post_photo(client, make_photo("GIF"), mime="image/gif"), 415, "unsupported_format")
    assert_error(client.post(ENDPOINT, files=[("image", ("one.png", make_photo(), "image/png")),
                                            ("image", ("two.png", make_photo(), "image/png"))]),
                 400, "invalid_request")
    assert_error(client.post(ENDPOINT, content=b"{}", headers={"content-type": "application/json"}),
                 415, "invalid_content_type")
    assert post_photo(client).status_code == 200


def test_animation_and_decoded_pixels(client):
    animated = make_photo(save_all=True, append_images=[Image.new("RGB", (8, 5), "blue")], duration=100)
    assert_error(post_photo(client, animated), 415, "animated_image")
    output = BytesIO()
    Image.new("1", (5001, PHOTO_PIXELS // 5000)).save(output, "PNG")
    assert_error(post_photo(client, output.getvalue()), 413, "image_dimensions_too_large")


def test_exif_transpose_and_normalization():
    orientation = Image.Exif()
    orientation[274] = 6
    contents = make_photo("JPEG", exif=orientation)
    with Image.open(BytesIO(contents)) as original:
        expected = np.asarray(original.transpose(Image.Transpose.ROTATE_270).convert("RGB"))
    pixels = prepare_pixels(contents, "image/jpeg", (5, 8))
    assert pixels.dtype == np.float32 and pixels.shape == (1, 8, 5, 3)
    np.testing.assert_array_equal(pixels[0], expected)
    assert pixels.max() > 1


def test_body_and_file_limits_enforce_chunked_and_declared_lengths(client):
    assert_error(post_photo(client, b"0" * (UPLOAD_BYTES + 1)), 413, "photo_too_large")
    headers = {"content-type": "multipart/form-data; boundary=leaf-test"}
    too_large = {**headers, "content-length": str(REQUEST_BYTES + 1)}
    assert_error(client.post(ENDPOINT, content=b"", headers=too_large), 413, "photo_too_large")

    def stream():
        for _ in range(11):
            yield b"0" * 1_000_000

    assert_error(client.post(ENDPOINT, content=stream(), headers=headers), 413, "photo_too_large")
    assert post_photo(client).status_code == 200


def test_over_capacity_exposes_retry_after(client):
    client.app.state.active_analyses = service.MAX_ACTIVE_ANALYSES
    response = post_photo(client)
    assert_error(response, 429, "rate_limited")
    assert response.headers["retry-after"] == "1"


def test_parallel_requests_do_not_mix_uploads(client):
    uploads = [("red","likely"), ("green","healthy")] * 3
    with ThreadPoolExecutor(max_workers=4) as pool:
        actual = list(pool.map(lambda item: post_photo(client, make_photo(color=item[0])).json()["status"], uploads))
    assert actual == [status for _, status in uploads]
    assert client.app.state.active_analyses == 0


def test_pinned_interpreter_is_thread_safe():
    model = LeafModel()
    images = [np.full((1, 128, 128, 3), x, dtype=np.float32) for x in (0, 128, 255)]
    sequential = [model.candidate(image) for image in images]
    assert len({item.model_class.id for item in sequential}) > 1
    with ThreadPoolExecutor(max_workers=4) as pool:
        assert list(pool.map(model.candidate, images * 2)) == sequential * 2


def test_missing_catalog_keeps_local_predictions_available(monkeypatch):
    def unavailable():
        raise FileNotFoundError

    monkeypatch.setenv("LEAF_LAB_LOCAL_INFERENCE", "1")
    monkeypatch.setattr(service, "LeafModel", LocalModel)
    monkeypatch.setattr(service, "load_catalog", unavailable)
    with TestClient(service.create_app(), client=("127.0.0.1", 50001)) as client:
        assert client.get("/readyz").status_code == 200
        prediction = post_photo(client).json()
        assert prediction["status"] == "likely"
        assert prediction["guide_id"] is None


def test_signed_out_and_unverified_requests_are_rejected_before_reading_photo(client, monkeypatch):
    async def forbidden_read(_request):
        raise AssertionError("Anonymous request reached upload parser")

    monkeypatch.setattr(service, "read_upload", forbidden_read)
    for value in ["", "leaf_lab_session=invalid-session"]:
        response = client.post(ENDPOINT, content=b"not parsed", headers={**HEADERS, "Cookie": value})
        assert_error(response, 401, "sign_in_required")
