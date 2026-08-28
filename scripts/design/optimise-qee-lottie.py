#!/usr/bin/env python3
"""Resample a video-derived Lottie so it fits PERF-06's brand-pack budget.

The Qee pack was delivered as `lfvideo2lottie` output: a video rasterised into one
full-frame WebP per frame, at 1920x1080, embedded as base64. On the Welcome screen that
animation is drawn into a 220pt square with `BoxFit.contain`, i.e. 220x124 logical pixels
— 660x371 on a 3x device. The delivered frames carry roughly nine times the pixels that
can ever be shown, and 2.44 MB against a 1 MB budget for the entire brand pack.

This does two things, and deliberately nothing else:

  * resamples each embedded frame to `--width`, keeping the *declared* asset dimensions
    untouched so every layer transform still resolves exactly as delivered; and
  * optionally keeps every Nth frame, lowering the frame rate to match.

It does not redraw, re-pose, recolour or re-time Qee — DES-10 forbids all of those, and
none of them is resampling. The source is preserved at `docs/design/qee/`, and this script
regenerates the bundled asset from it, so the optimisation is reproducible and reversible
rather than a one-off mangling.

The proper fix is a true vector export, which would be tens of kilobytes rather than
hundreds. See `WN-084`.
"""

import argparse
import base64
import json
import pathlib
import subprocess
import tempfile


def resample(data: bytes, width: int, quality: int, tmp: pathlib.Path) -> bytes:
    src, png, out = tmp / "in.webp", tmp / "mid.png", tmp / "out.webp"
    src.write_bytes(data)
    subprocess.run(["dwebp", str(src), "-o", str(png)], check=True, capture_output=True)
    subprocess.run(
        ["cwebp", "-q", str(quality), "-resize", str(width), "0", str(png), "-o", str(out)],
        check=True,
        capture_output=True,
    )
    return out.read_bytes()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("source", type=pathlib.Path)
    ap.add_argument("target", type=pathlib.Path)
    ap.add_argument("--width", type=int, default=480)
    ap.add_argument("--quality", type=int, default=80)
    ap.add_argument("--keep-every", type=int, default=1, help="keep every Nth frame")
    args = ap.parse_args()

    doc = json.loads(args.source.read_text())
    assets = doc.get("assets", [])
    layers = doc.get("layers", [])

    if args.keep_every > 1:
        # Frame N of the animation is drawn by layer N, which references asset N. Dropping
        # a frame means dropping both, then re-timing what remains so the animation still
        # runs for the same number of seconds rather than finishing early.
        keep = list(range(0, len(layers), args.keep_every))
        kept_ids = {layers[i]["refId"] for i in keep if "refId" in layers[i]}
        layers = [layers[i] for i in keep]
        for slot, layer in enumerate(layers):
            layer["ind"] = slot + 1
            layer["ip"], layer["op"] = slot, slot + 1
            layer["st"] = slot
        assets = [a for a in assets if a["id"] in kept_ids]
        doc["layers"] = layers
        doc["assets"] = assets
        doc["op"] = len(layers)
        doc["fr"] = doc["fr"] / args.keep_every

    # Hold the last frame past the end of the composition.
    #
    # The converter emits one layer per frame, each active for exactly [N, N+1) — so at
    # the composition's own end frame *no layer is active* and a player parked there draws
    # nothing. The delivered original has this too: it is a defect in the export, not in
    # the resampling. Any playback that does not loop therefore showed Qee for three
    # seconds and then showed an empty slot, which is exactly what it did on device.
    if doc.get("layers"):
        doc["layers"][-1]["op"] = doc["op"] + 1

    with tempfile.TemporaryDirectory() as raw:
        tmp = pathlib.Path(raw)
        for asset in assets:
            payload = asset.get("p", "")
            if not payload.startswith("data:image/"):
                continue
            header, encoded = payload.split(",", 1)
            shrunk = resample(base64.b64decode(encoded), args.width, args.quality, tmp)
            asset["p"] = f"{header},{base64.b64encode(shrunk).decode()}"
            # `w`/`h` are left as delivered on purpose: the renderer scales the bitmap to
            # them, so geometry is identical and only the sampled detail changes.

    args.target.write_text(json.dumps(doc, separators=(",", ":")))
    before, after = args.source.stat().st_size, args.target.stat().st_size
    print(
        f"{args.source.name}: {before/1024/1024:.2f} MB -> {after/1024/1024:.2f} MB "
        f"({after/before*100:.0f}%), {len(assets)} frames at {doc.get('fr')} fps"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
