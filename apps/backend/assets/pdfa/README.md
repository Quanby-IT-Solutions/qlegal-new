# PDF/A assets (QSIGN_PDFA_ENABLED)

Read by `apps/backend/src/common/signing/pdfa/pdfa-assets.ts`. Shipped with the backend
(`apps/backend/Dockerfile` copies this directory into the runner image; a pm2 host runs from the
repo checkout, so the directory is already there).

| File | Source | Licence |
|---|---|---|
| `sRGB2014.icc` | International Color Consortium, https://registry.color.org/rgb-registry/srgbprofiles | ICC profile licence, `ICC-LICENSE.txt` |

Fonts are not bundled: Ghostscript embeds every font while converting (the standard 14 as
metric-compatible URW faces).
