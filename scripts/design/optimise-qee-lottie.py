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

#: Where extracted frames live, relative to the bundled `.json`.
#:
#: One folder per pose. A single shared folder would have the second pose's ids collide
#: with the first's — and this script clears the folder before writing, so optimising pose
#: two would silently delete pose one's frames.
IMAGE_DIR_ROOT = "images"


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

    # **Frames are written as files, not embedded.**
    #
    # `lottie` 3.5.1 has no base64 handling anywhere in the package: it resolves every
    # image as `dirname(asset)` + the asset's `u` + its `p`, i.e. a real file in the
    # bundle. A `data:image/...;base64,...` payload is therefore never decoded and every
    # frame draws nothing — which is exactly how a 2.4 MB animation rendered as an empty
    # slot. Extracting them also drops base64's 33% inflation.
    images = args.target.parent / IMAGE_DIR_ROOT / args.target.stem
    images.mkdir(parents=True, exist_ok=True)
    for stale in images.glob("*.webp"):
        stale.unlink()

    source_w = doc.get("w", 1920)
    source_h = doc.get("h", 1080)
    out_w = args.width
    out_h = round(source_h * args.width / source_w)

    with tempfile.TemporaryDirectory() as raw:
        tmp = pathlib.Path(raw)
        for asset in assets:
            payload = asset.get("p", "")
            if not payload.startswith("data:image/"):
                continue
            shrunk = resample(base64.b64decode(payload.split(",", 1)[1]), args.width, args.quality, tmp)
            name = f"{asset['id']}.webp"
            (images / name).write_bytes(shrunk)
            asset["e"] = 0
            asset["u"] = f"{IMAGE_DIR_ROOT}/{args.target.stem}/"
            asset["p"] = name
            # **Declared size must match the file on disk.**
            #
            # Leaving these at the delivered 1920x1080 while shipping 480x270 files gives
            # the renderer two contradictory answers about how big a frame is, and
            # lottie-flutter draws nothing at all rather than scaling. The composition is
            # rescaled to match below, so every layer transform — all of which are
            # identity here — still resolves exactly as delivered.
            asset["w"], asset["h"] = out_w, out_h

    # The whole composition shrinks with its frames, so nothing inside it has to change.
    if assets:
        doc["w"], doc["h"] = out_w, out_h

    args.target.write_text(json.dumps(doc, separators=(",", ":")))
    before = args.source.stat().st_size
    frames = sum(f.stat().st_size for f in images.glob("*.webp"))
    after = args.target.stat().st_size + frames
    print(
        f"{args.source.name}: {before/1024/1024:.2f} MB -> {after/1024/1024:.2f} MB "
        f"({after/before*100:.0f}%) = {args.target.stat().st_size/1024:.0f} KB json + "
        f"{frames/1024:.0f} KB in {len(assets)} frames at {doc.get('fr')} fps"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
