#!/usr/bin/env bash
# Rebuild fixture/hsl-trams/ from HSL's current GTFS package. Run by hand, never in CI (it downloads about 86 MB).
# The download is untrusted data: it goes into a new empty folder outside the repository, is mounted read-only,
# and is read by extract.py (mounted from a different folder) in python:3.13-slim with no network.
# Afterwards update the date in fixture/hsl-trams/NOTICE.md from the printed feed_version.
set -euo pipefail

repo="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d "${TMPDIR:-/tmp}/hsl-gtfs.XXXXXX")"
trap 'rm -rf "$work"' EXIT

mkdir "$work/zip"
curl -fsSL --proto '=https' --max-filesize 300000000 -o "$work/zip/hsl.zip" https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip

out="$repo/fixture/hsl-trams"
mkdir -p "$out"
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -v "$work/zip":/data:ro \
  -v "$repo/scripts/extract-fixture":/script:ro \
  -v "$out":/out \
  python:3.13-slim python -I /script/extract.py /data/hsl.zip /out
du -sh "$out"
