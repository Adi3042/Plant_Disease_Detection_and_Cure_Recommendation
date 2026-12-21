"""Smoke-test the built Leaf Lab service and optionally time warm predictions."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import re
from math import ceil
from pathlib import Path
import statistics
from time import perf_counter

import httpx2

ROOT = Path(__file__).resolve().parents[1]
SMOKE_PHOTO = ROOT / "web" / "guide-reference-healthy-tomato.webp"
MIME_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def check_response(response, expected):
    require(response.status_code == expected, f"{response.request.url.path} returned {response.status_code}")


def predict(client, photo, mime, suffix):
    started = perf_counter()
    response = client.post("/api/v1/predictions", files={"image": ("leaf" + suffix, photo, mime)})
    elapsed_ms = (perf_counter() - started) * 1000
    check_response(response, 200)
    require(response.headers.get("cache-control") == "no-store", "Prediction response must be no-store")
    result = response.json()
    require(result["status"] in {"healthy", "likely", "uncertain"}, "Invalid prediction status")
    return elapsed_ms, result


def smoke(client):
    check_response(client.get("/healthz"), 200)
    ready = client.get("/readyz")
    check_response(ready, 200)
    home = client.get("/")
    check_response(home, 200)
    module = re.search(r'<script[^>]+src="(/assets/[^"]+\.js)"', home.text)
    require(module is not None, "Home did not link to a built JavaScript asset")
    script = client.get(module[1])
    check_response(script, 200)
    require("javascript" in script.headers.get("content-type", ""), "Built module is not JavaScript")
    for path in ("/research", "/disease-library/apple", "/disease-library/tomato-early-blight"):
        page = client.get(path)
        check_response(page, 200)
        require("text/html" in page.headers.get("content-type", ""), f"{path} did not serve HTML")
    for path in ("/no-such-page", "/api/v1/unknown", "/assets/missing.js"):
        check_response(client.get(path), 404)
    for path in ("/disease_info", "/research_paper", "/aboutUs", "/contactUs"):
        check_response(client.get(path), 308)
    bad = client.post("/api/v1/predictions", files={"image": ("leaf.png", b"invalid", "image/png")})
    check_response(bad, 400)
    require(bad.headers.get("cache-control") == "no-store", "Error response must be no-store")
    _, result = predict(client, SMOKE_PHOTO.read_bytes(), "image/webp", ".webp")
    require(result["model_version"] == ready.json()["model_version"], "Model versions differ")
    print(json.dumps({"smoke": "passed", "model_version": result["model_version"], "photo_result": result["status"]}))


def benchmark(client, path):
    suffix = path.suffix.lower()
    require(suffix in MIME_TYPES, "Benchmark with a JPEG, PNG or WebP photo")
    require(900_000 <= path.stat().st_size <= 1_100_000, "Use a benchmark photo close to 1 MB")
    image = path.read_bytes()
    mime = MIME_TYPES[suffix]
    for _ in range(3):
        predict(client, image, mime, suffix)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = sorted(pool.map(lambda _: predict(client, image, mime, suffix)[0], range(50)))
    p95 = results[ceil(0.95 * len(results)) - 1]
    print(json.dumps({
        "requests": len(results), "concurrency": 2, "photo_bytes": len(image), "errors": 0,
        "median_ms": round(statistics.median(results), 1), "p95_ms": round(p95, 1),
    }))
    require(p95 <= 2000, "Warm p95 exceeded the 2 second staging budget")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8080")
    parser.add_argument("--benchmark-photo", type=Path)
    args = parser.parse_args()
    with httpx2.Client(base_url=args.url, timeout=35, follow_redirects=False, trust_env=False) as client:
        smoke(client)
        if args.benchmark_photo:
            benchmark(client, args.benchmark_photo)


if __name__ == "__main__":
    main()
