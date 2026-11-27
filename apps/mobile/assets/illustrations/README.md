# Illustration provenance

This directory contains resolution-aware Flutter assets. The six WebP families below are
generic AI-generated legal-tech art supplied with the NotarioPH rebrand materials. They are
**decorative candidates only** and are not evidence of a completed legal act, secure storage,
identity verification, signing validity, delivery, professional status, or support privacy.
Adding an asset to `QIllustrations` does not approve it for a screen.

## Governance

- Classification: decorative; use `QImageSemantics.decorative()` unless a separate review
  approves an informative purpose and localized description.
- Candidate surfaces: entry, empty, guidance, request-progress, signing, completion, or support
  compositions where adjacent live copy carries all meaning. Screen-level use remains pending.
- Approval owner/date: brand and legal owner / pending.
- Rights evidence: user-supplied rebrand bundle; commercial rights are not independently verified.
- Channel: Flutter mobile application. Territory and usage term remain pending approval.
- Fallback: the legal journey must remain complete without the artwork. `QIllustration` reserves
  its requested height if an asset cannot load.
- Expiry/removal: optional art may be removed without blocking, reordering, or resizing required
  legal actions and information.
- Composition: render the whole image with `BoxFit.contain`; do not crop, tint, relabel, or use it
  as a logo, seal, credential, proof, or portrayal of a real person.

## Conversion

All sources are 1254 x 1254 transparent PNGs. Variants are 320 x 320 at 1x, 640 x 640 at
2x, and 960 x 960 at 3x for contained rendering up to 280 dp. Conversion used `cwebp 1.6.0`
(`libsharpyuv 0.4.2`) with metadata removed and this deterministic recipe:

```text
cwebp -quiet -q 88 -alpha_q 100 -m 6 -pass 10 -af -sharp_yuv -metadata none \
  -resize <pixels> <source.png> -o <asset.webp>
```

Visual comparison at 320 and 960 pixels confirmed that transparent margins and the whole-object
composition remain intact. Quality 88 was selected after comparison with quality 82 and lossless
outputs because it introduced no readily visible extra ringing, fringing, or gradient banding at
the intended maximum display size. Minor cyan edge speckling visible in some files is present in
the supplied PNG sources rather than introduced by conversion.

## Manifest

Hashes are SHA-256 of the untouched supplied PNGs. Sizes are exact output bytes in 1x / 2x / 3x
order.

| Asset | Supplied source | Source SHA-256 | Output bytes (1x / 2x / 3x) |
|---|---|---|---:|
| `document-complete.webp` | `ChatGPT Image Sep 11, 2026, 04_41_50 PM (1).png` | `5b41a8be0e7297ddb1349589df03914dbc8ee98805a374c44f83ea51865c66ad` | 20,408 / 52,216 / 90,938 |
| `document-upload.webp` | `ChatGPT Image Sep 11, 2026, 04_41_51 PM (2).png` | `270712a34f706cc86ae2b33760a0a7130fcfc6c4ca647e03ae4d732daf1a5c47` | 20,762 / 51,720 / 89,686 |
| `identity-check.webp` | `ChatGPT Image Sep 11, 2026, 04_41_51 PM (3).png` | `d6939e4f6a98487998a861a573cbea3e4817e8bb303c274eb65d11cbcd527b8b` | 23,256 / 60,186 / 104,322 |
| `request-sent.webp` | `ChatGPT Image Sep 11, 2026, 04_41_53 PM (4).png` | `1f8fc71a535eb8ceb91df89950471ceb3f84102efb2a094d301fc07010cb00d8` | 17,806 / 44,970 / 78,396 |
| `document-signing.webp` | `ChatGPT Image Sep 11, 2026, 04_41_55 PM (7).png` | `cdbef6334a41b4a931195b199e66cc003d718b5a6076bc545c0e9caf90350088` | 21,160 / 54,584 / 94,068 |
| `support-chat.webp` | `ChatGPT Image Sep 11, 2026, 04_41_57 PM (10).png` | `fb16e1355464b1d32107854f61270efc6aca3e54aaa2f4c094ef9004b64a6334` | 20,242 / 51,388 / 88,558 |
