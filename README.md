# Leaf Lab

Leaf Lab is the redesign of Plant Disease Detection and Cure Recommendation. Use it to preview
a leaf photo, try an illustrated result, or search the disease library. The experimental local
API runs the pinned 51-class TFLite model when explicitly enabled.

## Run locally

Use Node.js 22.12 or newer. From the repository root on the `redesign` branch:

```bash
cd web
npm ci
npm run dev
```

Open [Leaf Lab on localhost](http://localhost:5173). The illustrated sample and library work with
the frontend alone. For real local analysis, follow the [API setup](api/README.md), which covers
Windows Command Prompt, PowerShell, macOS, and Linux. See the [frontend guide](web/README.md)
for test commands and care guide review status.

The redesign uses the TFLite file in `saved_models/`. The original notebooks and Flask application
are retained in this repository. The [baseline audit](docs/baseline/README.md) documents which
training and evaluation records correspond to each run.

## Research

Aditya Yadav, Adnan Riyaz and Snehlata. **Plant Disease Detection Using CNN and Keras Tuner: A
Deep Learning-Based Approach**. 2025 IEEE 6th India Council International Subsections Conference
(INDISCON). DOI `10.1109/INDISCON66021.2025.11252071`.
[View paper on IEEE Xplore](https://doi.org/10.1109/INDISCON66021.2025.11252071)

The study uses a convolutional neural network tuned with Keras Tuner for leaf-image classification.
The exact training archive and split membership for the local serving artifact are unavailable in
the repository. The audit records historical notebook claims with their respective runs.

## Project credits and support

Aditya Yadav and Adnan Riyaz contributed to the project. Dr. Snehlata was the academic mentor.

For software issues, share reproduction steps and your browser and device in the public issue tracker.
Leave private photos, personal details, and credentials out of your report.
[Open GitHub issues](https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/issues)
