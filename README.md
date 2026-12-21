# Leaf Lab

**Plant Disease Detection and Cure Recommendation** is a local web app for analyzing leaf photos and browsing a searchable library. Upload a photo, try the illustrated sample, or explore the 51 labels supported by the pinned TFLite model.

[![Verify Leaf Lab redesign](https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/actions/workflows/redesign.yml/badge.svg?branch=redesign)](https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/actions/workflows/redesign.yml?query=branch%3Aredesign)

![Leaf Lab home in dark mode, with a leaf photo picker and a framing example](docs/leaf-lab-home.png)

[Features](#features) · [Run with Docker](#run-with-docker) · [Develop without Docker](#develop-without-docker) · [Tests](#tests-and-model-checks) · [Research](#research)

## Features

- Upload or drag in one JPEG, PNG, or WebP photo up to 10 MB. Supported mobile browsers also offer camera capture. Choose a crop if you know it.
- Get a healthy match, a possible disease match, or an uncertain result. Once analysis finishes, your photo replaces the framing example until you remove or replace it.
- Try the illustrated sample before starting the API. Search the disease library by crop or condition and open individual entries without leaving the page.
- Use light, dark, or system theme, keyboard navigation, and reduced-motion support. Contact Us links to the GitHub issue tracker.

![Leaf Lab disease library filtered to tomato entries](docs/leaf-lab-library.png)

## Run with Docker

Docker runs the built React frontend, FastAPI, and the model together. The commands below bind the app to your computer on port 8080. Install Git and Docker first.

| Operating system | Install Docker |
| --- | --- |
| Windows | Install [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) and start it with the WSL 2 backend and Linux containers. If WSL is missing, run `wsl --install` in an administrator terminal, restart if prompted, and open Docker Desktop. |
| macOS | Install [Docker Desktop for Mac](https://docs.docker.com/desktop/setup/install/mac-install/) for your processor and start it. The app image targets `linux/amd64`, which can build more slowly on Apple Silicon. |
| Linux | Install [Docker Engine](https://docs.docker.com/engine/install/) for your distribution and start the daemon. |

Run these commands from your terminal. The period at the end of `docker build` makes the repository root the build context.

```text
git --version
docker version
git clone https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation.git
cd Plant_Disease_Detection_and_Cure_Recommendation
docker build --platform linux/amd64 -f api/Dockerfile -t leaf-lab:v0.9-candidate .
docker run --rm --name leaf-lab-v09 -p 127.0.0.1:8080:8080 -e LEAF_LAB_STAGING_INFERENCE=1 leaf-lab:v0.9-candidate
```

Open [Leaf Lab](http://localhost:8080/) and check [model readiness](http://localhost:8080/readyz) for `"status":"ready"`. Try **Analyze leaf** with a clear photo. Use **Ctrl+C** in the terminal or run `docker stop leaf-lab-v09` from another terminal when finished.

If you already have a clone, update it from the repository root before rebuilding.

```text
git fetch origin
git switch redesign
git pull --ff-only origin redesign
```

| Symptom | What to do |
| --- | --- |
| Docker cannot connect to the engine | Start Docker Desktop or the Linux Docker daemon and check `docker version` again. |
| `exec: node.exe: not found` during the build | Pull the latest `redesign` and rebuild from the repository root using `-f api/Dockerfile`. The updated build context excludes host-installed frontend dependencies. |
| Port 8080 is already in use | Change the mapping to `-p 127.0.0.1:8081:8080` and open [port 8081](http://localhost:8081/). |
| The page opens but analysis is unavailable | Check `/readyz` and confirm the run command included `-e LEAF_LAB_STAGING_INFERENCE=1`. Inspect startup with `docker logs leaf-lab-v09` while the container is running. |

## Develop without Docker

Install [Node.js](https://nodejs.org/en/download) 22.12 or newer and [uv](https://docs.astral.sh/uv/getting-started/installation/). The API uses Python 3.12, which uv can install. On Windows, run `winget install --id astral-sh.uv --exact` and open a fresh terminal after installation.

**Terminal 1 · API.** From the repository root, prepare the locked environment.

```text
uv python install 3.12
uv sync --locked --project api --python 3.12
```

Set the local inference flag in the terminal you are using.

| Shell | Command |
| --- | --- |
| Windows Command Prompt | `set "LEAF_LAB_LOCAL_INFERENCE=1"` |
| Windows PowerShell | `$env:LEAF_LAB_LOCAL_INFERENCE = "1"` |
| macOS or Linux | `export LEAF_LAB_LOCAL_INFERENCE=1` |

```text
uv run --locked --project api uvicorn api.app:app --host 127.0.0.1 --port 8000
```

**Terminal 2 · Web.** Open a second terminal in the repository root.

```text
cd web
npm ci
npm run dev
```

Open [the development app](http://localhost:5173/). The Vite server forwards prediction requests to FastAPI on port 8000. On Windows PowerShell, use `npm.cmd` if script execution blocks `npm`. The sample and library can run with just the web server.

## How it works

| Area | Implementation |
| --- | --- |
| Interface | React, TypeScript, Vite, and Tailwind CSS in [`web/`](web/) |
| Prediction API | FastAPI validates multipart uploads, Pillow prepares RGB input, and LiteRT runs the model on CPU in [`api/`](api/) |
| Model | [`Disease_Classifier.tflite`](saved_models/Disease_Classifier.tflite) with a 128 × 128 RGB input and 51 ordered outputs |
| Disease library | Versioned [catalog](web/catalog-v0.4.json) with stable IDs, reference photo credits, and guide publication status |
| Verification | GitHub Actions checks the baseline, runs API and browser tests, and builds and smokes the Linux Docker image |
| Research baseline | [Model manifest and audit](docs/baseline/README.md), [original notebooks](Notebooks/), and the [legacy Flask snapshot](https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/tree/1d57c74783654be98ebd44896018aae021232edd) |

The file-picker preview lives in the browser. A real analysis submits the image to the local API for the duration of the request. The model returns a class match or an uncertain result. Guide text follows its review and publication status. Interpret results as a starting point for checking symptoms.

## Tests and model checks

Run from the repository root after installing the development dependencies.

```text
uv run --locked --project api python scripts/verify_baseline.py
uv run --locked --project api python -m pytest api -q
cd web
npm run build
npx playwright install chromium
npm test
```

With the Docker preview running, a second terminal in the repository root can run the HTTP smoke check.

```text
uv run --locked --project api python -m api.check_staging
```

For a labeled photo folder stored privately on your machine, see the [fixture checker](api/README.md#check-your-class-folders-privately). The repository preserves the original model and notebooks. The exact training archive and split membership for the serving artifact are unavailable, so historical notebook scores stay tied to their individual runs. Use independently labeled photos to evaluate the shipped model.

## Research

Aditya Yadav, Adnan Riyaz, and Snehlata. **Plant Disease Detection Using CNN and Keras Tuner: A Deep Learning-Based Approach.** 2025 IEEE 6th India Council International Subsections Conference (INDISCON). DOI `10.1109/INDISCON66021.2025.11252071`. [IEEE Xplore](https://doi.org/10.1109/INDISCON66021.2025.11252071)

## Acknowledgment and support

**Academic mentor:** Dr. Snehlata.

For a software issue, share reproduction steps, your browser, and your device. Keep private photos and personal details out of the report. [GitHub Issues](https://github.com/Adi3042/Plant_Disease_Detection_and_Cure_Recommendation/issues)
