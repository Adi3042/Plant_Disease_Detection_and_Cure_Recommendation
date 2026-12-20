"""Verify the pinned v0.1 evidence and optionally probe the classifier on CPU."""

import argparse
import ast
import csv
import hashlib
import io
import json
import logging
import os
import re
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs" / "baseline"


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args], text=True)


def verify_sources(model):
    data = json.loads((DOCS / "data-manifest.json").read_text(encoding="utf-8"))
    check(data["source_commit"] == model["source_commit"], "Manifest commits differ")
    for entry in [data["public_dataset_context"], *data["notebooks"], *data["preserved_model_artifacts"]]:
        path = ROOT / entry["path"]
        check(path.stat().st_size == entry["size_bytes"], f"Byte size changed: {entry['path']}")
        blob = git("hash-object", str(path)).strip()
        check(blob == entry["git_blob"], f"Git blob changed: {entry['path']}")

    model_file = ROOT / model["path"]
    check(model_file.stat().st_size == model["size_bytes"], "Model size changed")
    check(hashlib.sha256(model_file.read_bytes()).hexdigest() == model["sha256"], "Model SHA-256 changed")

    source = ast.parse((ROOT / "utils.py").read_text(encoding="utf-8"))
    assignment = next(
        node for node in source.body if isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id == "class_names" for target in node.targets)
    )
    expected = [entry["legacy_label"] for entry in model["ordered_classes"]]
    indices = [entry["index"] for entry in model["ordered_classes"]]
    check(indices == list(range(len(expected))), "Manifest class indices are out of order")
    check(ast.literal_eval(assignment.value) == expected, "Legacy label order differs")

    # The pinned notebook has malformed JSON outside the saved class-list output.
    notebook = (ROOT / model["lineage"]["notebook_path"]).read_text(encoding="utf-8")
    label_output = re.search(
        r'^\s*"\[\'Apple Black Rot\',.*?^\s*" \'Tomato Yellow Leaf Curl Virus\'\]"',
        notebook,
        flags=re.MULTILINE | re.DOTALL,
    )
    check(label_output is not None, "Pinned notebook class output is missing")
    labels = "".join(json.loads(line.strip().rstrip(",")) for line in label_output.group().splitlines() if line.strip())
    check(ast.literal_eval(labels) == expected, "Notebook export lineage label order differs")
    print(f"Preserved source blobs, model checksum, and {len(expected)} ordered labels verified.")
    return source


def verify_assets(model):
    prefix = "static/assets/diseases/"
    tracked = set(git("ls-tree", "-r", "--name-only", model["source_commit"]).splitlines())
    guide = (ROOT / "static" / "javascript" / "disease_info.js").read_text(encoding="utf-8")
    references = {}
    for name, images in re.findall(r'name:\s*"([^"]+)"\s*,\s*images:\s*\[([^\]]+)\]', guide):
        for image in re.findall(r'"([^"]+)"', images):
            reference = prefix + image
            check(reference not in references, f"Duplicate gallery reference: {reference}")
            references[reference] = name

    with (DOCS / "asset-reuse.csv").open(encoding="utf-8", newline="") as manifest:
        assets = list(csv.DictReader(manifest))
    gallery = [row for row in assets if row["original_path"].startswith(prefix)]
    check(len(gallery) == len(references), "Gallery reference count differs")
    check({row["legacy_reference_path"] for row in gallery} == set(references), "Gallery references differ")
    check({row["original_path"] for row in gallery} == {p for p in tracked if p.startswith(prefix)},
          "Pinned gallery paths differ")
    for row in gallery:
        path, reference = row["original_path"], row["legacy_reference_path"]
        check(reference.casefold() == path.casefold(), f"Wrong gallery target: {reference}")
        check(references[reference] == row["legacy_guide_label"], f"Wrong guide label: {reference}")
        expected_status = "exact" if reference == path else "case_mismatch"
        check(row["path_status"] == expected_status, f"Wrong path status: {reference}")
        label = model["ordered_classes"][int(row["candidate_class_index"])]["legacy_label"]
        check(label == row["candidate_model_label"], f"Wrong candidate model label: {reference}")

    for row in assets:
        path, status = row["original_path"], row["path_status"]
        if status == "missing":
            check(path not in tracked, f"Declared missing asset exists: {path}")
        elif status == "tracked_excluded":
            check(any(p.startswith(path) for p in tracked), f"Excluded asset path missing: {path}")
        else:
            check(path in tracked, f"Asset path missing from baseline: {path}")
            check((ROOT / path).is_file(), f"Asset missing from checkout: {path}")

    case_mismatches = sum(row["path_status"] == "case_mismatch" for row in gallery)
    print(f"{len(gallery)} gallery paths verified. {case_mismatches} legacy references differ by case.")


def probe(model, source, runtime):
    os.environ.setdefault("CUDA_VISIBLE_DEVICES", "-1")
    import numpy as np
    from PIL import Image, __version__ as pillow_version

    if runtime == "litert":
        from ai_edge_litert import interpreter as backend
        from ai_edge_litert import schema_py_generated as schema
        from importlib.metadata import version

        runtime_version = version("ai-edge-litert")
        graph = schema.Model.GetRootAs((ROOT / model["path"]).read_bytes(), 0)
        subgraph = graph.Subgraphs(0)
        last_op = subgraph.Operators(subgraph.OperatorsLength() - 1)
        opcode = graph.OperatorCodes(last_op.OpcodeIndex()).BuiltinCode()
        check(opcode == schema.BuiltinOperator.SOFTMAX, "Model output operator differs")
    else:
        import tensorflow as tf
        from tensorflow.lite.python import interpreter as backend

        runtime_version = tf.__version__

    env = {
        "np": np,
        "os": os,
        "logger": logging.getLogger(__name__),
        "class_names": [item["legacy_label"] for item in model["ordered_classes"]],
    }
    if runtime == "tensorflow":
        env["tf"] = tf
    definitions = [
        node for node in source.body
        if isinstance(node, ast.FunctionDef) and node.name in {"predict", "load_tflite_model"}
    ]
    exec(compile(ast.Module(body=definitions, type_ignores=[]), str(ROOT / "utils.py"), "exec"), env)

    y, x = np.indices((173, 211))
    pattern = np.stack(((x * 19 + y * 7) % 256, (x * 3) % 256, (y * 5) % 256), axis=-1).astype(np.uint8)
    encoded = io.BytesIO()
    Image.fromarray(pattern).save(encoded, format="PNG")
    encoded.seek(0)
    with Image.open(encoded) as opened:
        photo = opened.convert("RGB")
    size = tuple(model["input"]["legacy_preprocessing"]["resize"])
    cases = {f"flat_{value}": np.full(model["input"]["shape"], value, dtype=np.float32) for value in (0, 128, 255)}
    cases["rgb_pattern_png"] = np.asarray(photo.resize(size), dtype=np.float32)[None, ...]

    output = {
        "runtime": runtime,
        "runtime_version": runtime_version,
        "python_version": sys.version.split()[0],
        "pillow_version": pillow_version,
        "input_sha256": {name: hashlib.sha256(batch.tobytes()).hexdigest() for name, batch in cases.items()},
        "vectors": {},
    }
    model_path = str(ROOT / model["path"])
    for mode, resolver in (
        ("no_delegate", backend.OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES),
        ("default", backend.OpResolverType.AUTO),
    ):
        if runtime == "tensorflow" and mode == "default":
            engine = env["load_tflite_model"](model_path)
        else:
            engine = backend.Interpreter(model_path=model_path, num_threads=1, experimental_op_resolver_type=resolver)
            engine.allocate_tensors()
        inputs, outputs = engine.get_input_details(), engine.get_output_details()
        check(len(inputs) == len(outputs) == 1, "Tensor count differs")
        for kind, observed in (("input", inputs[0]), ("output", outputs[0])):
            expected = model[kind]
            check(observed["name"] == expected["name"] and observed["index"] == expected["index"],
                  f"{kind} tensor identity differs")
            check(observed["shape"].tolist() == expected["shape"], f"{kind} shape differs")
            check(observed["shape_signature"].tolist() == expected["shape_signature"],
                  f"{kind} shape signature differs")
            check(np.dtype(observed["dtype"]).name == expected["dtype"], f"{kind} tensor dtype differs")
            check(not observed["quantization_parameters"]["scales"].size, f"{kind} tensor is quantized")
        vectors = {}
        for name, batch in cases.items():
            engine.set_tensor(inputs[0]["index"], batch)
            engine.invoke()
            vector = engine.get_tensor(outputs[0]["index"])[0]
            check(np.isfinite(vector).all() and (vector >= 0).all() and abs(float(vector.sum()) - 1) < 1e-5,
                  f"{mode}/{name} produced invalid softmax scores")
            vectors[name] = vector.tolist()
            print(f"{runtime} {mode} {name}: index={vector.argmax()}, score={vector.max():.6f}")
        if runtime == "tensorflow":
            label, score = env["predict"](engine, photo)
            vector = np.asarray(vectors["rgb_pattern_png"])
            expected_label = model["ordered_classes"][int(vector.argmax())]["legacy_label"]
            check((label, score) == (expected_label, round(100 * float(vector.max()), 2)),
                  "Legacy prediction adapter differs on synthetic PNG")
        output["vectors"][mode] = vectors
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", choices=("litert", "tensorflow"))
    parser.add_argument("--probe-output", type=Path)
    args = parser.parse_args()
    if args.probe_output and not args.runtime:
        parser.error("--probe-output requires --runtime")
    model = json.loads((DOCS / "model-manifest.json").read_text(encoding="utf-8"))
    source = verify_sources(model)
    verify_assets(model)
    if args.runtime:
        evidence = probe(model, source, args.runtime)
        if args.probe_output:
            args.probe_output.write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
