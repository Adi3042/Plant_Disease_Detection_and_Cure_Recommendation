"""Record raw model outputs for photos in private, locally labeled folders."""

import argparse
import csv
import json
from pathlib import Path

from .model import LeafModel
from .uploads import PhotoError, UPLOAD_BYTES, prepare_pixels

IMAGE_SUFFIXES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("photos", type=Path, help="Root of folders containing the fixture photos")
    parser.add_argument("--aliases", type=Path, help="Optional JSON object mapping folder names to exact model labels")
    parser.add_argument("--output", type=Path, required=True, help="Path for a new CSV file")
    args = parser.parse_args()

    if not args.photos.is_dir():
        parser.error("Choose an existing folder of photos.")
    if args.output.exists():
        parser.error("Choose a new output filename.")
    images = sorted(
        path for path in args.photos.rglob("*") if path.is_file() and path.suffix.lower() in IMAGE_SUFFIXES
    )
    if not images:
        parser.error("The folder contains no JPEG, PNG, or WebP photos.")

    aliases = json.loads(args.aliases.read_text(encoding="utf-8")) if args.aliases else {}
    if not isinstance(aliases, dict) or not all(isinstance(value, str) for value in aliases.values()):
        parser.error("The aliases file must map folder names to text labels.")

    model = LeafModel()
    known_labels = {record.label for record in model.classes}
    if set(aliases.values()) - known_labels:
        parser.error("Use exact legacy_label values from docs/baseline/model-manifest.json in the aliases file.")

    counts = {"match": 0, "mismatch": 0, "unmapped": 0, "unreadable": 0}
    with args.output.open("x", newline="", encoding="utf-8") as output:
        writer = csv.writer(output)
        writer.writerow(["photo", "expected_label", "top_label", "raw_score", "top_two_gap", "outcome"])
        for image in images:
            expected_label = aliases.get(image.parent.name, image.parent.name)
            row = [image.relative_to(args.photos).as_posix(), expected_label]
            try:
                with image.open("rb") as source:
                    contents = source.read(UPLOAD_BYTES + 1)
                candidate = model.candidate(prepare_pixels(contents, IMAGE_SUFFIXES[image.suffix.lower()], model.size))
            except (OSError, PhotoError):
                counts["unreadable"] += 1
                writer.writerow([*row, "", "", "", "unreadable"])
                continue
            label = candidate.model_class.label
            outcome = "match" if label == expected_label else "mismatch" if expected_label in known_labels else "unmapped"
            counts[outcome] += 1
            writer.writerow([*row, label, f"{candidate.score:.7f}", f"{candidate.margin:.7f}", outcome])
    print("Checked", len(images), "photos.", ", ".join(f"{name}={count}" for name, count in counts.items()))


if __name__ == "__main__":
    main()
