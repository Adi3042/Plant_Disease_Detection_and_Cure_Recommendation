from datetime import date
import json

from PIL import Image
from pydantic import ValidationError
import pytest

from api.catalog import CATALOG_PATH, Guide, load_catalog


def test_catalog_resolves_only_verified_links_and_assets():
    catalog = load_catalog()
    assert len(catalog.classes) == 51
    assert len(catalog.crops) == 16
    assert catalog.guide_id_for("class-42") is None
    assert catalog.guide_id_for("class-42", allow_preview=True) == "tomato-early-blight"
    assert catalog.guide_id_for("class-43", allow_preview=True) is None
    assets = {photo.asset for guide in catalog.guides for photo in guide.photos}
    assets.update(entry.reference_photo.asset for entry in catalog.classes if entry.reference_photo)
    assert assets == {path.name for path in CATALOG_PATH.parent.glob("guide-*.webp")}
    for asset in assets:
        with Image.open(CATALOG_PATH.with_name(asset)) as image:
            assert image.format == "WEBP"
            assert image.width <= 1080 and image.height <= 1080
            image.load()


def test_publication_requires_a_reviewer_and_valid_approval_date():
    draft = load_catalog().guides[0].model_dump()
    draft["publication"] = "published"
    with pytest.raises(ValidationError, match="recorded agronomic approval"):
        Guide.model_validate(draft)
    draft["review"]["agronomic_reviewer"] = "Test reviewer"
    draft["review"]["agronomic_approval_on"] = date(2000, 1, 1)
    with pytest.raises(ValidationError, match="recorded agronomic approval"):
        Guide.model_validate(draft)
    draft["review"]["agronomic_approval_on"] = draft["review"]["source_checked_on"]
    assert Guide.model_validate(draft).publication == "published"


def test_catalog_rejects_swapped_model_outputs(tmp_path):
    data = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    data["classes"][0], data["classes"][1] = data["classes"][1], data["classes"][0]
    changed = tmp_path / CATALOG_PATH.name
    changed.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ValueError, match="class order"):
        load_catalog(changed)
