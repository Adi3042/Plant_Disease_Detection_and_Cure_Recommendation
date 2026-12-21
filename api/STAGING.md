# Leaf Lab v0.9 staging

Applicable requirements are T-01 and Q-01 through Q-07. Validate the Linux candidate on a private
Cloud Run service before proposing a production rollout. CI builds and exercises the candidate
locally on a standard GitHub runner. It uses read-only repository permissions and has no cloud deployment step.

## Reproduce the candidate locally

Run these commands from the repository root with Docker running. Docker publishes the preview on
loopback. FastAPI serves the built web app and the pinned classifier on the same origin.

```cmd
docker build --platform linux/amd64 -f api/Dockerfile -t leaf-lab:v0.9-candidate .
docker run --rm --name leaf-lab-v09 -p 127.0.0.1:8080:8080 -e LEAF_LAB_STAGING_INFERENCE=1 leaf-lab:v0.9-candidate
```

In another terminal, run the checks and open [the local app](http://127.0.0.1:8080/).

```cmd
uv run --locked --project api python -m api.check_staging
uv run --locked --project api python -m pytest api -q
python scripts/verify_baseline.py
```

The runtime uses a non-root user. Its image includes the locked application dependencies, the original
TFLite file, the model manifest, the catalog, and the production web bundle. The production web bundle
uses the catalog's reviewed-guide publication rules. CI exercises a real upload using a bundled,
licensed reference photo. A smoke result verifies the request and response contract. An independent
evaluation still needs labeled fixtures and comparison with the baseline adapter.

## Private Cloud Run deployment after approval

Use an approved project and region, a private Artifact Registry repository, and a dedicated runtime
service account with no application roles. Review the billing alert and expected registry, logging,
CPU, memory and network costs before deploying. Keep the Cloud Run invoker IAM check enabled and
grant `roles/run.invoker` only to the authorized testers. Check inherited and service-level bindings for
public principals before enabling real analysis. The application staging switch assumes the ingress
enforces Cloud Run IAM. Keep it off on any public service.

Push the tested Linux image to the approved registry and record its `sha256` digest. Use the full
`IMAGE_URI@sha256:DIGEST` in the deploy and release records. Local Docker image IDs and registry
manifest digests are different. The staged digest needs its own smoke and measurement evidence.

```bash
gcloud run deploy leaf-lab-staging \
  --project="$STAGING_PROJECT" --region="$STAGING_REGION" \
  --image="$STAGING_IMAGE_DIGEST" --service-account="$STAGING_RUNTIME_ACCOUNT" \
  --invoker-iam-check --no-allow-unauthenticated \
  --cpu=1 --memory=1Gi --concurrency=2 --min-instances=0 --max-instances=2 --timeout=30s \
  --port=8080 --set-env-vars=LEAF_LAB_STAGING_INFERENCE=1 \
  --startup-probe=httpGet.path=/readyz,httpGet.port=8080,timeoutSeconds=2,periodSeconds=4,failureThreshold=12
gcloud run services proxy leaf-lab-staging --project="$STAGING_PROJECT" --region="$STAGING_REGION" --port=8080
```

With the authenticated proxy running, open [the staging app](http://127.0.0.1:8080/).
Separately verify that an unauthenticated request to the Cloud Run HTTPS URL is denied.
Use a licensed or privately cleared leaf photo close to 1 MB for the warm latency run.

```cmd
uv run --locked --project api python -m api.check_staging --benchmark-photo "D:\leaf-fixtures\one-megabyte-leaf.jpg"
```

Record model and catalog versions, image digest, region, CPU and memory, concurrency, response
errors and warm p95 over 50 requests at concurrency 2. Time the first verified prediction after
scale-to-zero separately and record the cold-start method. Run five mobile Lighthouse measurements
against Home through the proxy and record the median LCP and test profile. Target p95 at or below
2 seconds and median mobile LCP at or below 2.5 seconds.

## Release evidence and rollback

| Gate | Evidence to record |
| --- | --- |
| Q-01 Model parity | Confirm the manifest and tensor checks. Compare independently labeled fixtures against the legacy adapter and log expected versus returned classes. Keep fixture images private. |
| Q-02 Upload and isolation | API tests cover upload limits, decoding, EXIF, retries and parallel requests. Repeat with two independently labeled fixtures against the staged digest. |
| Q-03 User flows | Run Playwright and manually exercise the staged upload, replacement, result, library links and Contact Us. |
| Q-04 Accessibility | Record automated checks and keyboard, screen-reader, reduced-motion, mobile camera and reflow checks in both themes. Include Android Chrome, iOS Safari and desktop browsers. |
| Q-05 Performance | Record the warm API benchmark, cold start and five mobile Lighthouse runs on the staged digest. |
| Q-06 Content | Record attribution, exact asset paths, publication review and working support and research URLs. Guide previews need agronomic approval for publication. |
| Q-07 Service | Confirm IAM, HTTPS, readiness, capacity, privacy-safe logs, timeout, retry and no-store responses. |

Before staging a subsequent revision, record the current healthy revision and its image digest.
If the new revision fails smoke or readiness, return traffic to the recorded healthy revision.

```bash
gcloud run services update-traffic leaf-lab-staging \
  --project="$STAGING_PROJECT" --region="$STAGING_REGION" \
  --to-revisions="$STAGING_PREVIOUS_REVISION=100"
```

Re-run smoke checks and record the revision, restored traffic, elapsed time and any errors.
For a first staging deployment, keep access restricted until a healthy revision passes the checks.
