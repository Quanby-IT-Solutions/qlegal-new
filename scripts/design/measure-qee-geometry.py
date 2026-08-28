#!/usr/bin/env python3
"""Measure where Qee sits inside a pose's frames, for `PoseGeometry`.

The delivered poses are video conversions, and they do not agree with one another:
`qee-waving` is a 16:9 frame in which the owl spans 58% of the width, `qee-thinking` is
portrait and he spans 78%. Sizing one pose with another's numbers mis-sizes and mis-centres
it, so each carries its own — and these are the numbers.

Two properties matter and neither can be read from a single frame:

  * the **union** across every frame, because limbs move and the slot has to hold the
    animation at its widest moment; and
  * the **resting body** centre, taken from the last frame, because centring the union
    pushes the character aside whenever a limb extends on one side only.

`topOffsetY` is where the character's crown sits in the frame, which is what a head-and-
shoulders crop anchors to — Annex A screen 3 shows Qee cropped at the chest, not whole.

Usage:  measure-qee-geometry.py apps/mobile/assets/brand/qee/qee-waving.json
"""

import argparse
import json
import pathlib
import re
import subprocess
import tempfile


def alpha_bounds(path: pathlib.Path) -> tuple[int, int, int, int, int, int]:
    """`(left, right, top, bottom, width, height)` of everything not transparent."""
    with tempfile.TemporaryDirectory() as raw:
        pam = pathlib.Path(raw) / "frame.pam"
        subprocess.run(["dwebp", str(path), "-pam", "-o", str(pam)], check=True, capture_output=True)
        data = pam.read_bytes()
        end = data.index(b"ENDHDR\n") + 7
        header = data[:end].decode()
        width = int(re.search(r"WIDTH (\d+)", header).group(1))
        height = int(re.search(r"HEIGHT (\d+)", header).group(1))
        depth = int(re.search(r"DEPTH (\d+)", header).group(1))
        px = data[end:]

        left, right, top, bottom = width, 0, height, 0
        for y in range(0, height, 2):
            row = y * width * depth
            for x in range(0, width, 2):
                if px[row + x * depth + 3] > 16:
                    left, right = min(left, x), max(right, x)
                    top, bottom = min(top, y), max(bottom, y)
        return left, right, top, bottom, width, height


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("pose", type=pathlib.Path, help="the bundled pose .json")
    args = ap.parse_args()

    doc = json.loads(args.pose.read_text())
    frames = args.pose.parent / "images" / args.pose.stem
    files = sorted(frames.glob("*.webp"))
    if not files:
        raise SystemExit(f"no frames under {frames}")

    union = [10**9, 0, 10**9, 0]
    size = (0, 0)
    for frame in files:
        left, right, top, bottom, width, height = alpha_bounds(frame)
        union = [min(union[0], left), max(union[1], right), min(union[2], top), max(union[3], bottom)]
        size = (width, height)

    width, height = size
    rest_left, rest_right, *_ = alpha_bounds(frames / f"{doc['layers'][-1]['refId']}.webp")
    body_centre = (rest_left + rest_right) / 2

    print(f"// {args.pose.stem}: {width}x{height}, {len(files)} frames")
    print("geometry: PoseGeometry(")
    print(f"  fillWidth: {(union[1] - union[0]) / width:.4f},")
    print(f"  fillHeight: {(union[3] - union[2]) / height:.4f},")
    print(f"  bodyOffsetX: {(body_centre - width / 2) / width:+.4f},")
    print(f"  reachX: {max(body_centre - union[0], union[1] - body_centre) / width:.4f},")
    print(f"  topOffsetY: {union[2] / height:.4f},")
    print(f"  frameAspect: {width} / {height},")
    print("),")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
