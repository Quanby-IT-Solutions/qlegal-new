# PDF/A trial assets (QSIGN_PDFA_ENABLED)

Read by `apps/backend/src/common/signing/pdfa/pdfa-assets.ts`. Shipped with the backend
(`apps/backend/Dockerfile` copies this directory into the runner image).

| File | Source | Licence |
|---|---|---|
| `fonts/LiberationSans-Regular.ttf`, `-Bold`, `-Italic` | liberation-fonts 2.1.5, https://github.com/liberationfonts/liberation-fonts/releases/tag/2.1.5 (`liberation-fonts-ttf-2.1.5.tar.gz`) | SIL OFL 1.1, `fonts/OFL.txt` |
| `fonts/LiberationSerif-Regular.ttf`, `-Bold` | same release | SIL OFL 1.1, `fonts/OFL.txt` |
| `sRGB2014.icc` | International Color Consortium, https://registry.color.org/rgb-registry/srgbprofiles | ICC profile licence, `ICC-LICENSE.txt` |

Liberation Sans and Serif are metric-compatible with Helvetica (Arial) and Times, the standard
fonts the notarial renderers measure with. Mono is not bundled: no renderer uses Courier.