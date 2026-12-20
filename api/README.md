# Leaf Lab · Local prediction workflow

D-01, T-01, F-01, F-02, and F-03 connect the responsive shell to a loopback-only FastAPI
preview. The app uses the original 51-class TFLite artifact. The dataset, notebooks, class order,
and stored artifacts remain at their baselines.

## Run the workflow locally

Use Node.js 22.12 or newer and Python 3.12 with [uv](https://docs.astral.sh/uv/getting-started/installation/).
If Windows does not recognize `uv`, install it from Command Prompt and then open a new terminal.

```cmd
winget install --id astral-sh.uv --exact
```

From the repository root in Command Prompt, start the API. UV can install and manage Python
3.12 even when the Windows `py` launcher has no matching runtime.

```cmd
uv python install 3.12
uv sync --locked --project api --python 3.12
set "LEAF_LAB_LOCAL_INFERENCE=1"
uv run --locked --project api uvicorn api.app:app --host 127.0.0.1 --port 8000 --no-access-log
```

In PowerShell, the equivalent commands are below.

```powershell
uv sync --locked --project api
$env:LEAF_LAB_LOCAL_INFERENCE = "1"
uv run --locked --project api uvicorn api.app:app --host 127.0.0.1 --port 8000 --no-access-log
```

On macOS or Linux, start it with `LEAF_LAB_LOCAL_INFERENCE=1 uv run --locked --project api uvicorn api.app:app --host 127.0.0.1 --port 8000 --no-access-log`.
In a second terminal, start the frontend from the repository root.

```powershell
cd web
npm.cmd ci
npm.cmd run dev
```

Open [http://localhost:5173/detect](http://localhost:5173/detect). On macOS or Linux use
`npm` for the two frontend commands. The illustrated sample works with the frontend alone.

`GET /healthz` reports process health. `GET /readyz` confirms the opt-in model is loaded and account verification is configured.
The Detect page sends one multipart `image` and an optional `crop_id` to
`POST /api/v1/predictions` after sign-in. Follow the account configuration below before trying
a real photo.

## Matching guides in v0.4

An eligible local likely match includes the stable guide slug when a preview exists for that class.
The web app checks the class ID before showing the guide link. Uncertain and unsupported matches
fall back to the library index. Review status, sources, and reference photo credits live in the
[shared catalog](../web/catalog-v0.4.json).

## Check your class folders privately

The command below reads JPEG, PNG, and WebP files under a folder. It records the raw winning
label, score, top-two margin, and whether the label agrees with the photo's parent folder.
Use the exact `legacy_label` names from [the model manifest](../docs/baseline/model-manifest.json).
For existing folder names, pass an optional JSON alias file with `--aliases`, for example
`{"Apple___Apple_scab": "Apple Scab", "Tomato___healthy": "Tomato Healthy"}`.
Photos in folders with other names, such as backgrounds, show up as unmapped so you can review
the raw result. Keep this local report with your private source images.

```powershell
uv run --locked --project api python -m api.check_fixtures "D:\leaf-fixtures" --output "leaf-fixture-results.csv"
```

## Model and verification

The API verifies the artifact checksum, tensor metadata, and ordered class indexes at startup.
It preserves raw RGB values and bicubic resizing. The upload path applies EXIF orientation before
resizing and uses the pinned modern Pillow decoder. The LiteRT interpreter runs on CPU with
delegates disabled. This configuration matched legacy TensorFlow's undelegated runtime on
identical input tensors in the preflight. JPEG decoding and EXIF handling are checked separately.

The local mode uses a provisional minimum score of 0.98 plus crop agreement when supplied.
These settings help exercise the result flow. The preflight background
photos obtained scores as high as 0.9996, so a high score alone cannot establish that an upload
shows a supported leaf. The API starts with predictions disabled and accepts experimental
prediction requests only over loopback when explicitly enabled. It processes photos for the request,
closes temporary upload data, and returns prediction responses with `Cache-Control: no-store`.

```bash
uv run --locked --project api python -m pytest api -q
cd web
npm run build
npx playwright install chromium
npm test
```

Q-01 serving accuracy, full independent label coverage, and rejection calibration are still
open. Staging and production remain later SRS milestones.

## Configure Leaf Lab accounts

Use a dedicated MongoDB database. For local development in Windows Command Prompt, set the
following variables before launching the API. Put actual secrets in your private environment.

```cmd
set "LEAF_LAB_MONGO_URI=mongodb://127.0.0.1:27017"
set "LEAF_LAB_MONGO_DATABASE=leaf_lab_redesign"
set "LEAF_LAB_WEB_ORIGIN=http://localhost:5173"
set "LEAF_LAB_LOCAL_INFERENCE=1"
uv sync --locked --project api --python 3.12
uv run --locked --project api uvicorn api.app:app --host 127.0.0.1 --port 8000 --no-access-log
```

Use your MongoDB connection string in place of the example if you use Atlas. The account service
creates unique email and Google identity indexes and TTL indexes for sessions and throttling.

For Google sign-in, create a Web application OAuth client in Google Cloud. Register the exact
redirect URL `http://localhost:5173/api/v1/account/google/callback`. Set
`LEAF_LAB_GOOGLE_CLIENT_ID`, `LEAF_LAB_GOOGLE_CLIENT_SECRET`, and
`LEAF_LAB_OAUTH_SESSION_SECRET` in the API environment, then restart. Use a fresh random value for
the OAuth session secret. Google-only accounts can set a local password using email recovery before
requesting account deletion. Existing email accounts must independently verify the email before
Google sign-in can link to them.

Set `LEAF_LAB_SMTP_HOST`, `LEAF_LAB_SMTP_FROM`, and where needed `LEAF_LAB_SMTP_PORT`,
`LEAF_LAB_SMTP_USERNAME`, and `LEAF_LAB_SMTP_PASSWORD` for confirmation and recovery mail.
The mail transport requires STARTTLS. In local tests, configure your own email sandbox if desired.

The browser uses an HttpOnly session cookie. Mutating requests must come from the configured
web origin. FastAPI verifies account sessions before reading an upload. The sample and library
still work when the account service is unavailable. The model remains opt-in and loopback-only.
