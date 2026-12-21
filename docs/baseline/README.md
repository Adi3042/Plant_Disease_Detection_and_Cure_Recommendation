# v0.1 baseline audit

Reviewed 20 December 2026 against the project SRS v1.0 and Git commit
[`1d57c74783654be98ebd44896018aae021232edd`](https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/tree/1d57c74783654be98ebd44896018aae021232edd).
The v0.1 exit criterion is met by recording the model contract, evidence gaps, and asset reuse manifest.
Live inference still requires the v0.3 checks for independently labeled inputs, raw output parity, and uncertain results.

| Requirement | Evidence | Status |
| --- | --- | --- |
| A-01 | [Asset reuse manifest](asset-reuse.csv). Checked all legacy gallery references against the pinned Git tree on Linux. | Inventory verified. Publication rights, attribution, and candidate aliases await review. |
| M-01 | [Data manifest](data-manifest.json). Pinned paths, sizes, and Git blobs for the notebooks, dataset reference, and saved artifacts. | Checked-in baseline verified. Original training archive and exact split membership are unavailable. |
| M-02 | [Model manifest](model-manifest.json). Inspected the shipped artifact and compared the notebook class order with the legacy adapter. | Tensor contract and documentary label order verified. Independent label and calibration checks remain open. |
| Q-01 | [Baseline verifier](../../scripts/verify_baseline.py). Checks source blobs, class order, paths, and optional runtime probes. | Artifact and synthetic probes recorded. Independently labeled fixture parity remains open. |

## Model and export lineage

- The original `saved_models/Disease_Classifier.tflite` is 5,136,376 bytes. Its SHA-256 is
  `54e096165e0b9ba2dc36a54b19a1bd6fc9e7db7177ea03c2ee6580dfb830ef51`.
  The TFLite artifact and `Notebooks/Model Building.ipynb` entered Git in
  [the same commit](https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/commit/100845216dba68d768cbaddaaafab0017e6f0023).
  The notebook records conversion from the same-named Keras checkpoint with `Optimize.DEFAULT`,
  the exact output path, and the same byte count. The FlatBuffer records TensorFlow 2.13.0 conversion metadata.
  The model has no embedded label list. The inspected evidence links the export without a regenerated binary.
- The allocated input is `[1, 128, 128, 3]` NHWC float32 and the output is `[1, 51]` float32.
  Both signatures permit a dynamic batch dimension. The input and output are unquantized, with quantized tensors
  inside the graph. The final operator is softmax. Preserve the legacy RGB decode, Pillow's RGB bicubic resize to
  128 × 128, and raw pixel values in the 0–255 range. The notebook places rescaling inside the model and the legacy
  adapter passes unscaled float32 input. The legacy path applies no EXIF transpose.
- All 51 indexes match between `utils.py` and the export notebook's saved `dataset.class_names` output.
  Original spellings are part of the mapping. In particular, `Orange Grenning` and
  `Orange Haunglongbing` remain separate model indices pending an agronomic and dataset review.
- The pinned export notebook has malformed JSON. The verifier reads the surviving saved class-list output directly
  from its text. A normal notebook replay and an exact re-export were unrun.

## Data and accuracy

The export notebook reports 28,041 images and 51 classes under `Dataset/train`. The accessible Git history
contains the dataset reference but no training archive or split manifest. The notebook describes an 80/10/10
batch-level split with a partition shuffle seed of 12. The initial directory shuffle has no explicit seed and
the exact file membership for each split is unavailable. The [TFDS PlantVillage catalog](https://www.tensorflow.org/datasets/catalog/plant_village)
lists 54,303 images in 38 categories. Its link in `Dataset.txt` provides public dataset context.

| Source | Recorded context |
| --- | --- |
| Legacy research page | 99.37% claim. The serving artifact and split have no traceable link to this claim. |
| `Notebooks/Training Final Data.ipynb` | 99.39% test accuracy for a separate 39-class Keras run with 61,486 files. The root copy is the same Git blob. |
| `Notebooks/Model Building.ipynb` | 98.56% Keras and 98.31% TFLite test accuracy in stored notebook outputs for the 51-class run. Both figures are historical and were unreplicated in this audit. |
| `Notebooks/Model Building copy.ipynb` and `Notebooks/ModelTraining.ipynb` | Separate 39-class and 32-class runs, respectively. |

The redesigned app should omit a headline accuracy figure until evaluation of the serving artifact is reproducible.

## Assets and legacy app

The [pinned baseline commit](https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/tree/1d57c74783654be98ebd44896018aae021232edd)
contains the Flask app, its templates and static assets, and the legacy inference adapter.
The verifier reads those archived files through Git. Use a full clone to run the baseline checks.

- All 114 leaf images across 14 crop folders decoded as JPEGs. Thirteen literals in
  `static/javascript/disease_info.js` differ in filename case. The manifest records each literal and its
  case-correct target. The candidate mapping covers 38 model indexes. No legacy gallery entry was found for
  13 classes, including every rice and sugarcane class.
- The referenced research PDF, logo, banner, and several other assets are missing from the pinned tree.
  Link to [Plant Disease Detection Using CNN and Keras Tuner: A Deep Learning-Based Approach](https://doi.org/10.1109/INDISCON66021.2025.11252071)
  by Aditya Yadav, Adnan Riyaz and Snehlata, published at 2025 IEEE INDISCON.
  The README cites MIT and the pinned tree lacks a standalone license file. Rights and attribution for images,
  portraits, and PDFs require their own evidence. The manifest excludes the two files under `static/uploads/`.
- The legacy Flask app starts with the model and includes MongoDB-backed accounts and support and a text-generation
  route. It writes uploads under `static/uploads/`. The SRS redesign uses a guest workflow with per-request
  image handling and reviewed guidance. No database or external text service is needed for core predictions.

## Reproduce the verification

Run the inventory check from the repository root.

```bash
python scripts/verify_baseline.py
git diff --check 1d57c74783654be98ebd44896018aae021232edd HEAD
```

For the two CPU probes on Linux x86_64, create disposable Python 3.12 and 3.9 environments.
These commands install only the dependencies used to audit the model and its legacy adapter.

```bash
python3.12 -m venv .venv-baseline-litert
.venv-baseline-litert/bin/python -m pip install ai-edge-litert==2.5.0 numpy==2.3.5 Pillow==13.0.0 flatbuffers==25.9.23
.venv-baseline-litert/bin/python scripts/verify_baseline.py --runtime litert --probe-output /tmp/plant-litert-probes.json

python3.9 -m venv .venv-baseline-tf
.venv-baseline-tf/bin/python -m pip install tensorflow-cpu==2.13.0 numpy==1.24.3 Pillow==8.2.0
.venv-baseline-tf/bin/python scripts/verify_baseline.py --runtime tensorflow --probe-output /tmp/plant-tf-probes.json
```

The runtime probe checks tensor metadata and finite softmax outputs for three flat colors and a synthetic PNG.
The TensorFlow run also called the legacy adapter on the PNG and its result matched the adapter's raw-vector
argmax and rounded score. Input tensor hashes matched between both runtimes for all four probes.

| LiteRT 2.5.0 CPU | TensorFlow 2.13.0 CPU | Largest absolute score difference over four probes |
| --- | --- | --- |
| Default XNNPACK | Default XNNPACK | 0.098235 |
| Delegates disabled | Delegates disabled | 0.000000119 |
| Delegates disabled | Default XNNPACK | 0.021149 |

The top index matched in these comparisons. Default LiteRT scored a flat gray non-leaf input at 0.859244,
which confirms the need for more than a high softmax score when deciding whether an input is within scope.
Fixture ground truth, field accuracy, uncertainty thresholds, full Flask routes, CI, browser tests, and
deployment checks were unrun.

## Next milestone

Start v0.2 with D-01, the responsive shell and theme, using the SRS React, TypeScript, Vite and Tailwind stack.
Use the v0.1 inventory when selecting assets and keep live analysis gated. Before v0.3 enables it, recover the
original archive or split and export records if available, and obtain independently labeled, permission-cleared
healthy and diseased photos, plus ambiguous and out-of-scope inputs. Record fixture bytes and checksums, expected
class or scope, provenance and rights. Compare raw vectors with the legacy runtime, measure false accepts and
rejects, and select a runtime and uncertainty policy from that evidence.
