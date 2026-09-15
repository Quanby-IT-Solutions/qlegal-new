# Capture validation

- Commit: `5fbb40f59726f485c9a9df872aff85c818d68425`
- Captured: `2026-09-14T15:26:35Z`
- PNG count: `65`
- Manifest comparison: `65/65 filenames present; every image is 780x1688; every SHA256 matches MANIFEST.tsv`
- Directly inspected at original detail: frames `03`, `04`, `06`, `08`, `09`, `11`, `12`, `14`, `15`, and `64`.
- Result: headers/progress, final content, OTP boxes, and primary actions are complete within the 390x844 logical surface; frame 64 retains intentional scroll continuation for consent content.

Validation used Pillow to read each PNG's intrinsic dimensions and Python `hashlib.sha256` to compare every file to `MANIFEST.tsv`; the command exited `0` with `manifest_verified=65 dimensions=780x1688 sha256=match`.
