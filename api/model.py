"""Load the pinned 51-class model and preserve its output index order."""

from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
from threading import Lock

from ai_edge_litert.interpreter import Interpreter, OpResolverType
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "docs" / "baseline" / "model-manifest.json"
CROPS = {
    "apple": "Apple",
    "blueberry": "Blueberry",
    "cherry": "Cherry",
    "corn": "Corn (maize)",
    "grape": "Grape",
    "orange": "Orange",
    "peach": "Peach",
    "pepper": "Bell pepper",
    "potato": "Potato",
    "raspberry": "Raspberry",
    "rice": "Rice",
    "soybean": "Soybean",
    "squash": "Squash",
    "strawberry": "Strawberry",
    "sugarcane": "Sugarcane",
    "tomato": "Tomato",
}


@dataclass(frozen=True)
class ModelClass:
    id: str
    label: str
    crop_id: str
    healthy: bool


@dataclass(frozen=True)
class Candidate:
    model_class: ModelClass
    score: float
    margin: float


def _class_at(index: int, label: str) -> ModelClass:
    apple_aliases = {"Healthy Apple", "Cedar Apple"}
    crop_id = "apple" if label in apple_aliases else label.split()[0].lower()
    if crop_id not in CROPS:
        raise ValueError("Unknown crop in the model manifest")
    return ModelClass(
        id=f"class-{index:02d}", label=label, crop_id=crop_id,
        healthy=label == "Healthy Apple" or label.endswith(" Healthy"),
    )


def _verify_tensor(details: dict, expected: dict) -> None:
    if (
        details["name"] != expected["name"]
        or details["index"] != expected["index"]
        or details["shape"].tolist() != expected["shape"]
        or details["shape_signature"].tolist() != expected["shape_signature"]
        or np.dtype(details["dtype"]).name != expected["dtype"]
        or details["quantization_parameters"]["scales"].size
    ):
        raise ValueError("Pinned tensor contract does not match the artifact")


class LeafModel:
    def __init__(self) -> None:
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
        self.version = manifest["artifact_version"]
        self.size = tuple(manifest["input"]["legacy_preprocessing"]["resize"])
        labels = manifest["ordered_classes"]
        if [entry["index"] for entry in labels] != list(range(51)):
            raise ValueError("Pinned class order is invalid")
        self.classes = tuple(_class_at(entry["index"], entry["legacy_label"]) for entry in labels)
        path = ROOT / manifest["path"]
        artifact = path.read_bytes()
        if len(artifact) != manifest["size_bytes"] or hashlib.sha256(artifact).hexdigest() != manifest["sha256"]:
            raise ValueError("Pinned model checksum mismatch")

        self._engine = Interpreter(
            model_content=artifact,
            num_threads=1,
            experimental_op_resolver_type=OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES,
        )
        self._engine.allocate_tensors()
        (input_details,) = self._engine.get_input_details()
        (output_details,) = self._engine.get_output_details()
        _verify_tensor(input_details, manifest["input"])
        _verify_tensor(output_details, manifest["output"])
        self._input = input_details["index"]
        self._output = output_details["index"]
        self._lock = Lock()

    def candidate(self, pixels: np.ndarray) -> Candidate:
        with self._lock:
            self._engine.set_tensor(self._input, pixels)
            self._engine.invoke()
            scores = self._engine.get_tensor(self._output)[0]
        if not np.isfinite(scores).all() or np.min(scores) < 0 or abs(float(scores.sum()) - 1) > 1e-5:
            raise RuntimeError("Invalid model scores")
        index = int(scores.argmax())
        runner_up = float(scores[np.argpartition(scores, -2)[-2]])
        score = float(scores[index])
        return Candidate(self.classes[index], score, score - runner_up)
