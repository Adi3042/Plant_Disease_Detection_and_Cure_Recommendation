from fastapi.testclient import TestClient
import pytest

from api import app as service
from api.test_predictions import LocalModel, assert_error, make_photo, post_photo


@pytest.fixture
def web_build(tmp_path):
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "index-abc.js").write_text("export {}")
    (tmp_path / "index.html").write_text("<title>Leaf Lab</title>")
    return tmp_path


def test_packaged_routes_and_legacy_redirects(web_build, monkeypatch):
    monkeypatch.delenv("LEAF_LAB_LOCAL_INFERENCE", raising=False)
    monkeypatch.delenv("LEAF_LAB_STAGING_INFERENCE", raising=False)
    with TestClient(service.create_app(web_build), follow_redirects=False) as client:
        for path in ("/", "/research", "/disease-library/apple", "/disease-library/tomato-early-blight"):
            response = client.get(path)
            assert response.status_code == 200
            assert response.headers["cache-control"] == "no-cache"
            assert "<title>Leaf Lab</title>" in response.text
        assert client.head("/").status_code == 200
        assert client.get("/assets/index-abc.js").text == "export {}"
        for path in ("/unknown", "/api/v1/unknown", "/disease-library/unknown", "/assets/missing.js", "/docs"):
            assert client.get(path).status_code == 404
        for path, section in service.LEGACY_PAGES.items():
            response = client.get(path)
            assert response.status_code == 308
            assert response.headers["location"] == "/#" + section
        assert_error(post_photo(client), 503, "service_unavailable")


def test_private_staging_requires_packaged_web_and_omits_draft_guides(web_build, monkeypatch):
    monkeypatch.delenv("LEAF_LAB_LOCAL_INFERENCE", raising=False)
    monkeypatch.setenv("LEAF_LAB_STAGING_INFERENCE", "1")
    monkeypatch.setattr(service, "LeafModel", LocalModel)
    with TestClient(service.create_app(web_build.parent), client=("192.0.2.10", 50001)) as client:
        assert_error(post_photo(client), 503, "service_unavailable")
    with TestClient(service.create_app(web_build), client=("192.0.2.10", 50001)) as client:
        assert client.get("/readyz").status_code == 200
        prediction = post_photo(client).json()
        assert prediction["status"] == "likely"
        assert prediction["guide_id"] is None
        cross_site = client.post(
            "/api/v1/predictions",
            files={"image": ("leaf.png", make_photo(), "image/png")},
            headers={"Sec-Fetch-Site": "cross-site"},
        )
        assert_error(cross_site, 403, "invalid_request")


def test_staging_readiness_requires_catalog_and_model(web_build, monkeypatch):
    def unavailable():
        raise FileNotFoundError

    monkeypatch.setenv("LEAF_LAB_STAGING_INFERENCE", "1")
    monkeypatch.setattr(service, "LeafModel", LocalModel)
    monkeypatch.setattr(service, "load_catalog", unavailable)
    with TestClient(service.create_app(web_build)) as client:
        assert client.get("/healthz").status_code == 200
        assert client.get("/readyz").status_code == 503
        assert_error(post_photo(client), 503, "service_unavailable")
