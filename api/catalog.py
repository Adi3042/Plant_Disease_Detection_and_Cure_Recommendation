"""Validate the shared catalog and resolve guides for local predictions."""

from datetime import date
import json
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, HttpUrl, StringConstraints, model_validator

from .model import CROPS, MANIFEST, ROOT, _class_at

CATALOG_PATH = ROOT / "web" / "catalog-v0.4.json"
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")]
AssetName = Annotated[str, StringConstraints(pattern=r"^guide-[a-z0-9-]+\.webp$")]


def _https(url: HttpUrl) -> HttpUrl:
    if url.scheme != "https":
        raise ValueError("Source and license URLs must use HTTPS")
    return url


SourceUrl = Annotated[HttpUrl, AfterValidator(_https)]


class CatalogRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Crop(CatalogRecord):
    id: Slug
    label: Text
    aliases: list[Text]


class Source(CatalogRecord):
    title: Text
    publisher: Text
    url: SourceUrl


class Photo(CatalogRecord):
    asset: AssetName
    alt: Text
    credit: Text
    title: Text
    source_url: SourceUrl
    license: Text
    license_url: SourceUrl
    changes: Text


class ClassEntry(CatalogRecord):
    id: Slug
    index: int = Field(ge=0)
    original_label: Text
    slug: Slug
    label: Text
    crop_id: Slug
    kind: Literal["healthy", "disease", "under_review"]
    aliases: list[Text]
    reference_photo: Photo | None = None


class Review(CatalogRecord):
    source_checked_on: date
    agronomic_approval_on: date | None
    agronomic_reviewer: Text | None
    region: Text


class Guide(CatalogRecord):
    slug: Slug
    class_ids: list[Slug] = Field(min_length=1)
    publication: Literal["preview", "published"]
    review: Review
    summary: Text
    symptoms: list[Text] = Field(min_length=1)
    prevention: list[Text] = Field(min_length=1)
    next_steps: list[Text] = Field(min_length=1)
    seek_help: Text
    sources: list[Source] = Field(min_length=1)
    photos: list[Photo]

    @model_validator(mode="after")
    def verify_approval(self):
        review = self.review
        if self.publication == "published" and (
            not review.agronomic_reviewer
            or not review.agronomic_approval_on
            or review.agronomic_approval_on < review.source_checked_on
        ):
            raise ValueError("Published guides require recorded agronomic approval")
        return self


class Catalog(CatalogRecord):
    schema_version: Literal[1]
    version: Text
    crops: list[Crop]
    classes: list[ClassEntry]
    guides: list[Guide]

    @model_validator(mode="after")
    def verify_references(self):
        crops = {crop.id for crop in self.crops}
        ids = [entry.id for entry in self.classes]
        slugs = [entry.slug for entry in self.classes]
        if len(crops) != len(self.crops) or crops != set(CROPS):
            raise ValueError("Catalog crops must match the inference contract")
        if len(set(ids)) != len(ids) or len(set(slugs)) != len(slugs) or crops.intersection(slugs):
            raise ValueError("Catalog identifiers and routes must be unique")
        if any(entry.crop_id not in crops for entry in self.classes):
            raise ValueError("Every class must reference a catalog crop")

        classes = {entry.id: entry for entry in self.classes}
        claimed = set()
        guide_slugs = set()
        for guide in self.guides:
            links = set(guide.class_ids)
            if (
                len(links) != len(guide.class_ids)
                or not links.issubset(classes)
                or claimed.intersection(links)
                or guide.slug in guide_slugs
                or guide.slug != classes[guide.class_ids[0]].slug
                or any(classes[id].kind == "under_review" for id in links)
            ):
                raise ValueError("Guide class references must be verified, unique and use the canonical slug")
            if len({photo.asset for photo in guide.photos}) != len(guide.photos):
                raise ValueError("Duplicate image in a guide")
            claimed.update(links)
            guide_slugs.add(guide.slug)
        return self

    def guide_id_for(self, class_id: str, *, allow_preview: bool = False) -> str | None:
        for guide in self.guides:
            if class_id in guide.class_ids and (guide.publication == "published" or allow_preview):
                return guide.slug
        return None


def load_catalog(path: Path = CATALOG_PATH) -> Catalog:
    catalog = Catalog.model_validate_json(path.read_text(encoding="utf-8"))
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    expected = [(item["index"], item["legacy_label"]) for item in manifest["ordered_classes"]]
    if [(entry.index, entry.original_label) for entry in catalog.classes] != expected:
        raise ValueError("Catalog class order differs from the pinned model manifest")
    for entry in catalog.classes:
        label = _class_at(entry.index, entry.original_label)
        if entry.id != label.id or entry.crop_id != label.crop_id or (entry.kind == "healthy") != label.healthy:
            raise ValueError("Catalog class IDs, crops or healthy labels differ from the inference contract")
    return catalog
