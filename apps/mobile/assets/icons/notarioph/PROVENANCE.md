# NotarioPH icon masters

- Source archive: `docs/design/notarioph-reference-assets/NotarioPH_Icons_PNG_SVG.zip`
- Archive SHA-256: `6579a51c370b02637743f331b4476647faefdf6f99cd09515a2c5ba3d88beba6`
- Supplied version: `notarioph_icon_assets_v1`
- Generated at: `2026-09-11T08:17:47.697Z`
- Imported files: all 61 SVG masters, preserving their source filenames
- Excluded files: all PNG previews and the PNG contact sheet
- Permitted implementation surface: mobile interface icons, subject to the approval status in `apps/mobile/DESIGN.md`
- Semantic classification: decided at each `QIcon` call site; a null semantic label is decorative
- Fallback: platform icons remain available for universal concepts and unknown navigation destinations
- Approval status: pending design, semantic, licensing, and brand approval under `MOB-DS-005`

## Paint audit

Every supplied SVG uses fixed paint values rather than `currentColor` and has a `0 0 64 64` view box. `QIcon` applies the ambient `IconTheme` color to the 51 monochrome masters so they behave like Material icons.

The following 13 masters intentionally contain more than one non-transparent source color and are rendered without a color filter: `add.svg`, `documents_filled.svg`, `end_call.svg`, `error.svg`, `home_filled.svg`, `information.svg`, `liveness.svg`, `notifications_filled.svg`, `profile_filled.svg`, `requests_filled.svg`, `success.svg`, `track_status.svg`, and `warning.svg`.

The source `manifest.json` and `README.txt` are included unchanged beside this record.

## Additions after the supplied pack

Two masters were drawn in the pack's own style (64 px grid, `#0E2D66` stroke 3.2, round caps) because the supplied set has no equivalent, and a settings row had been borrowing a magnifier and a telephone handset for them (UI pass 2026-10-14): `text_size.svg` (Text size) and `vibration.svg` (Vibration). Both are monochrome. A third, `battery.svg` (the session lobby's Battery row, which had borrowed a warning and then a success glyph), was added on the same terms on 2026-10-15, so the paint audit above is 51 monochrome masters and the same 13 multicolour ones. Still pending the design approval named above.
