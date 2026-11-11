# QSIGN-SYNC

- Commit: `2974323e76f5b5b9a9cbd56c88c101d7097a1560`
- Sync date: 2026-11-11 (Asia/Manila)
- Source: pinned tarball supplied to the agent via `--from-tarball`
- Upstream: `Quanby-IT-Solutions/qsign-platform` `dev`

## Rewrite rules

1. Every `@repo/contracts/<sub>` specifier becomes `@repo/qsign-contracts/<sub>` (source, comments, READMEs, vitest alias keys).
2. `"@repo/contracts": "workspace:*"` becomes `"@repo/qsign-contracts": "workspace:*"`.
3. `packages/signing-ui/vitest.config.ts` resolves `@repo/qsign-contracts/field-geometry` to `../qsign-contracts/src/modules/v1/field-layouts/field-geometry.ts`.
4. `packages/notarial-pdf/src/boundary.spec.ts` expects the runtime dependency name `@repo/qsign-contracts`, because that test reads `package.json` keys.

The SHA-256 column is the upstream bytes, before those rewrites. The script then runs Prettier with this repo's `@repo/prettier-config` (print width 100, sorted imports) on the vendored `src` trees so `prettier --check` passes here. The Rewritten column includes that format.

## Not vendored

- `packages/contracts/src/modules/v1/signing/signature-value.test.ts` — it imports `./signing.schema.js`, which pulls envelope, field, and org schemas outside the five modules.

## Workspace exception

- Sherif ignores `pdfjs-dist` only. `@repo/signing-ui` pins 5.4.296, and the web app keeps 6.x.

## Patches

- `pdfkit>crypto-js` forced to `4.2.0` for GHSA-xwcq-pm8m-c4vf (`>=4.2.0`) and GHSA-rg76-677x-56q9 (`>=4.0.0`). Path: signing > `@signpdf/placeholder-plain` > `@signpdf/placeholder-pdfkit010` > pdfkit > crypto-js. `@signpdf/placeholder-pdfkit010` does not load pdfkit at runtime; pdfkit is only its auto-installed peer. Placement: root `package.json` `pnpm.overrides` line 62, mirrored at `pnpm-workspace.yaml` `overrides` line 144 (comment lines 140–143). pnpm 10.27 applies the root `package.json` map in this repo, so the workspace entry mirrors it. Mirrors qsign-platform's existing crypto-js override. CHORE-005 / QUA-513.
- `packages/signing-ui/package.json` line 87: `jsdom` `^29.1.1` changed to `^29.0.1` (D10). Same range as `apps/web`, so sherif does not report two jsdom ranges. `scripts/sync-qsign-packages.mjs` line 175 re-applies this replacement on every sync.
- QUA-529: `renderNotarialCertificate` passed `swornDate: ""` and `signedStamp: ""`, so every act printed a blank date rule and a blank "Digitally signed on" line. It now fills both from `notarizedAt` with `formatManilaSwornDate` and `formatManilaSignedStamp` (Asia/Manila), the same helpers the rest of the certificate uses. `packages/notarial-pdf/src/render-notarial-certificate.ts`.
- QUA-471: `ruleISealFont()` no longer walks `process.cwd()` or `process.argv`. It calls `StandardFontEmbedder.for(StandardFonts.TimesRoman)` on the static `pdf-lib` import, which is CJS-safe for backend Jest. `loadNotarialAssets` resolves `assets/notarial` from this module (`__dirname` when the compiler sets it, otherwise the file URL on the stack) and does not walk the working directory. `ruleISealFont`, `assertRuleISealText`, and `planRuleISeal` are exported; the host pre-check is named in `packages/notarial-pdf/README.md`. Files: `src/rule-i-seal.ts`, `src/assets.ts`, `src/index.ts`.

## Upstream bugs carried

- QUA-472 — seal display name longer than the Rule I seal fits.
- QUA-488 — `enp-harness.spec.ts` hook timeout under parallel turbo.
- QUA-492 — SignerFlow submits `assentVersionId`; qsign's contract names the field differently. qlegal defines its own contract. A stray README fence is cosmetic and is carried.

## Upstream manifest

| Path | SHA-256 | Rewritten |
|---|---|---|
| `packages/notarial-pdf/assets/notarial/notarioph-by-qlegal-logo.png` | `224c63f008b4f5b7cc184aaa5e8ade7f48225d023a7797202d95f72c2d4017a8` |  |
| `packages/notarial-pdf/assets/notarial/quanby-legal-logo.png` | `9059d2ad6c882bfc693d9a768c6c9d63bf3b20ce78454ffb44a6510093f6b071` |  |
| `packages/notarial-pdf/assets/notarial/supreme-court-seal.png` | `1be87673e14a501df58ec028a094734acac1b533ebc8f1d1c8c429e32e5b265c` |  |
| `packages/notarial-pdf/eslint.config.mjs` | `5bc594dce19237e072c13e239008355fee89b2941e178a9d60d8513e268ec447` |  |
| `packages/notarial-pdf/package.json` | `c1c4b9b14dabb633b2d9868613f91512e8d4ee85c3b602f30ba219d2b83e8b63` | yes |
| `packages/notarial-pdf/README.md` | `38844497136785f2a78d43f27c17c3bb8bb3d5c762a86450185df66cc079143a` |  |
| `packages/notarial-pdf/src/assets.ts` | `5649e0a843a35d8be2c6e28173ea61caa1c847f6d53aa699b6d19d7abf7d6be4` |  |
| `packages/notarial-pdf/src/boundary.spec.ts` | `be80a49feb5b6218e67636384fe32b29cde71d13ac56276ba65e6eb75038d06a` | yes |
| `packages/notarial-pdf/src/certificate-clauses.spec.ts` | `03ff17c25a43ef9f0802b6b24d21b60db218459891fcbff5674f7ab52b1d5407` | yes |
| `packages/notarial-pdf/src/certificate-layout.spec.ts` | `3d1e7fda27effbc354a4ad7d8708fa2cb51446f3fbe452489b5f300f4e3c2e6c` | yes |
| `packages/notarial-pdf/src/certificate-layout.ts` | `b04391f75d3634f40230eff66372c2bd952227e5abcbdae5876ced4b72429653` | yes |
| `packages/notarial-pdf/src/certificate-prefill.ts` | `df8562ccb53e1f197ac737b799658736612b175b89fc2db9e604c4ae47f8b890` |  |
| `packages/notarial-pdf/src/certificate-style.spec.ts` | `6dcda6e476ee4deab2b594c989296e2368dba032704ce43a51a428746b836fab` |  |
| `packages/notarial-pdf/src/certificate-values.spec.ts` | `1f4def3c575e4a207c0d6f5aa3a244467065a32a343b99a6948f21d6679dc827` | yes |
| `packages/notarial-pdf/src/certificate-values.ts` | `f4139dbeb43979c032a858b1b45cde476b706af9c017a1e30ad4e3f701645cf8` | yes |
| `packages/notarial-pdf/src/compose-resolved-notarized-pdf.spec.ts` | `4547dc74d51ad42d6f589f5defa2c13cec5881971e3973e9ac2a47623a48c418` |  |
| `packages/notarial-pdf/src/compose-resolved-notarized-pdf.ts` | `960c69216ee07ceac7a82c4f35b6977cf56d1601f97af2571892a30532505f3c` |  |
| `packages/notarial-pdf/src/edst-detail-block.spec.ts` | `e0b8e39234cc2f8289f6da30ebdb8ab1d4afd305617cb39f76f2c8f5441cda3b` |  |
| `packages/notarial-pdf/src/errors.ts` | `009ab8809249f54cf89591bc99a79a44766090a49fe3a1b9b76b1304c07ae730` |  |
| `packages/notarial-pdf/src/format-dates.spec.ts` | `eaf35804837f5b347308030332ce9b027c968023ddef8c4abb1dd0465a2bdeb9` |  |
| `packages/notarial-pdf/src/format-dates.ts` | `6397bc4c27bc301ad81c8ef219f80db6d02b0e869b79d5090fb457b40e90b348` |  |
| `packages/notarial-pdf/src/frame-geometry.ts` | `737c2b2bd50ff311c14c026c2048d356f0f0feaa5c783c4be7cee9ce25461392` |  |
| `packages/notarial-pdf/src/index.ts` | `3a1f35a5b7a53e195febd677cfe4c39a7eaffed3758a9a8c5a1a36244c9c7122` |  |
| `packages/notarial-pdf/src/manila-calendar.ts` | `ef69578f5d1739e93af9667b3a239427687c6f7a26be371cbb9ff50ec7609f59` |  |
| `packages/notarial-pdf/src/merge-signatures-rotation.spec.ts` | `7e507beb9de727f6eedcbdfbab7149d446f665ec0c0f4a7a8832b66d780918e3` |  |
| `packages/notarial-pdf/src/merge-signatures.spec.ts` | `ed4606df0f6ad7307b7220dda33bd6d4af2d6b08e77e20bae334442f7e7673f0` |  |
| `packages/notarial-pdf/src/merge-signatures.ts` | `10e43eb684f491a767f71becc2997cf8b219cf69ea146ae2e70c09210a4e3549` | yes |
| `packages/notarial-pdf/src/pending-field.ts` | `1acf5d9ac736b7a60e4294d47728d6bf34e2ca93aa86b7602c03d9651426c204` |  |
| `packages/notarial-pdf/src/render-certificate-template.spec.ts` | `33e91ec32f4f25bfb259cedd18e2f5dd536cdb39d1ade11f7b8d0e68f20ef5e8` | yes |
| `packages/notarial-pdf/src/render-certificate-template.ts` | `a9a7cdc5d76191c34cc51900801e83637489255217f5366a32dad88a4e01b100` | yes |
| `packages/notarial-pdf/src/render-frame.spec.ts` | `afce890c8c6b8ea390ef604e3fd650abff1ef494eca2ff4821e1a98ebe8f4ebe` |  |
| `packages/notarial-pdf/src/render-frame.ts` | `c348378d94019d90e6e9b091650b9c07db8adcaa9838ad0f82084a008ad8e4af` | yes |
| `packages/notarial-pdf/src/render-jurat.spec.ts` | `5ebd863651985cbad8121bcf7be4bbe89c3d8e438b7c9fb71ed0433459594129` | yes |
| `packages/notarial-pdf/src/render-jurat.ts` | `47a8206b4886a197ceb42c1c43e6f0f1dd470cec80b729d0e6a3998e38246ac3` | yes |
| `packages/notarial-pdf/src/render-model.ts` | `75c7e77cea01e04748e1c8f3a30103f1e8b3dc97b69b84a17ba1ec260776e541` |  |
| `packages/notarial-pdf/src/render-notarial-certificate.spec.ts` | `84e918a0ecc4e2697bae5e0faf60acb067093c8a0ec0ef410903920a1ff45f2b` | yes |
| `packages/notarial-pdf/src/render-notarial-certificate.ts` | `6ba270ed27f600bc8e8cb149d380abf2c1bfa84c99364bb22719cb3f77fcd576` | yes |
| `packages/notarial-pdf/src/resolve-certificate.spec.ts` | `896e5eb8518cbe648a5f28b935facea27ae2759922fa862687a329054937bfc8` |  |
| `packages/notarial-pdf/src/resolve-certificate.ts` | `74ecae77537054032654bacdffc291ef0d60ed5a3108ce3ba3037fb91c9f0231` | yes |
| `packages/notarial-pdf/src/rule-i-seal.spec.ts` | `3231164989059c5b89dbf71b38af39381409fd68a4ad2d55cf73725cca8ce965` | yes |
| `packages/notarial-pdf/src/rule-i-seal.ts` | `c5d384599bd0ee8407dde25e9358ce7512196a4c452805fe651850db87c6b73e` |  |
| `packages/notarial-pdf/src/stamp-verification.spec.ts` | `53c2e1239ca8280b1c002edfc1f6e8007a6e0779e92a6683716862ca16c86699` |  |
| `packages/notarial-pdf/src/stamp-verification.ts` | `673e708d9f5ce026620fb51c8ff78eb2c802073b74065b9f71fd71122e9edf27` |  |
| `packages/notarial-pdf/src/testing/index.ts` | `4d12e4403c5448f7c62a9e7ac2d3520ffa98c3e2596423aa005d82ed256f4d4e` |  |
| `packages/notarial-pdf/src/testing/pdf-style.ts` | `a2f926b12bcf25c317023d986a32aa01a54578e2ed13633b737eef2d13f31334` |  |
| `packages/notarial-pdf/src/testing/pdf-text.ts` | `e509b1422c0fe9960bb8dc2d1df6df933fdb867499ec0900ca94693478e6b5d8` |  |
| `packages/notarial-pdf/src/verification-code.spec.ts` | `1555ef07a25a7424e411f7f8a7b41ddc04ae888f7b3acb03303378887c58ad0f` |  |
| `packages/notarial-pdf/src/verification-code.ts` | `465b67f649bb8d73813f24b2d9795dbdd562a43ad97c8c44a07ea6ff1d0a88d6` |  |
| `packages/notarial-pdf/tsconfig.json` | `22f58e83d45efbcef7f9a73c248890e3d09d9f8ab9b19787c71cf612bc8ea6f0` |  |
| `packages/notarial-pdf/turbo.json` | `bbf6be6a662b466ce2c121e6bbe833182ce0632ca52178e9b36702d896856074` |  |
| `packages/notarial-pdf/vitest.config.ts` | `f870a28f014c959822b36e4b192d1f07953e7eddb1e7c94e576b9fc3de0728d8` |  |
| `packages/qsign-contracts/src/modules/v1/field-layouts/field-geometry.spec.ts` | `256b9ae62d37c2754ad85f0b0f57de637357f0850350d8dc3ae2ab50158ef4c6` | yes |
| `packages/qsign-contracts/src/modules/v1/field-layouts/field-geometry.ts` | `7326e11f2df1ff919aed5b048f5c5ab32546156dcdf35d3c79e75debda2dcd8b` |  |
| `packages/qsign-contracts/src/modules/v1/me/seal-limits.ts` | `9d27213e1923596c8beeed0b538e37410f8a01238d16313241737372d3b7df39` |  |
| `packages/qsign-contracts/src/modules/v1/notarial/jurat-layout.ts` | `676e6225149bc0c25e773669f8a5f37f62302779569d1db94930745992fc11ab` | yes |
| `packages/qsign-contracts/src/modules/v1/notarial/notarial-render-input.ts` | `957e1a50e24ea123c6a1daf6430e5800eaeddb0eedf6102ae69357c777e111f2` |  |
| `packages/qsign-contracts/src/modules/v1/signing/signature-value.ts` | `f49e35872de5dd6c24d6a2aae42086a99ce3b8e698b6ffdb75eccb577aee83f7` |  |
| `packages/signing-ui/eslint.config.mjs` | `5cfec606032ca0a4f45b2dc9d74e8d8ae075e9ccdd46c9f1afd9d9b211a313a6` |  |
| `packages/signing-ui/package.json` | `3cf2eda9850b0288ab95647fe80bb19641ca05930e762f38dc97580351c9d8b9` | yes |
| `packages/signing-ui/README.md` | `9ec543f783fa02964d536eaad897aa5b4b7a39a421c34148dad11393e4f6b7f1` | yes |
| `packages/signing-ui/src/boundary.spec.ts` | `999b65d4d41ed95789ac3e1221d420236895c39122d711af0ade9885bf233e42` | yes |
| `packages/signing-ui/src/canvas-size.test.ts` | `d040a30b8b37cdcefa01a8daf9fdac9ca5e3e9b302035e7518656d41994054e1` |  |
| `packages/signing-ui/src/canvas-size.ts` | `d21cda01c8600219a3e42bebcb71a5f768f1836e8bcbdaca38cd19378f699f5f` |  |
| `packages/signing-ui/src/cn.ts` | `19af610496271d80f30b8612ad59c2eeb1baf83c80c553cbb54635b3f54287d8` |  |
| `packages/signing-ui/src/document-zoom.test.ts` | `11091a456fadf605b4931067e483d399824979a820830ec8a28ff07946097d8f` | yes |
| `packages/signing-ui/src/document-zoom.ts` | `51197896567f70efbfea643c1a9c1ab5ef6100928d8a781ef5540d184a4d8614` | yes |
| `packages/signing-ui/src/field-rotation.test.ts` | `b57a85082028437984563a6142d4287d5db1ebd8795eb0cb432756094cbb294c` |  |
| `packages/signing-ui/src/field-rotation.ts` | `480d51764a7aebc072ac88b1d98a9b7a19cf441fc35330fa63cecbd829988765` |  |
| `packages/signing-ui/src/fit-scale.test.ts` | `9289926c6a8d8d701226d1c203854aefea38dc4b0c8963cab2fc53c0b2e4eb54` |  |
| `packages/signing-ui/src/fit-scale.ts` | `2a9ade5a1d2f12006d5650964afba2eb4b6d723c4f091d51efbfe8f3441d8c04` |  |
| `packages/signing-ui/src/index.ts` | `5b8b6d14663e60d1bed053510a99845806b82fc28e68760b95309ee7517281e7` |  |
| `packages/signing-ui/src/pdf-document.tsx` | `0d3d82618d2f84d66c8bcd9fd9eb5957520973c3d0d54084bf9c8b797f240751` |  |
| `packages/signing-ui/src/pdf-viewer-with-overlay-rotation.test.tsx` | `6685a85dbfabb56f7843604d73b98bfa530dd60dab95f267bfa69ea592b17aff` |  |
| `packages/signing-ui/src/pdf-viewer-with-overlay.test.tsx` | `e9897a431f61a14ae344dc84d48bc88e34e139fb41dc7f8185fa47bae294d2d7` |  |
| `packages/signing-ui/src/pdf-viewer-with-overlay.tsx` | `06ca418127ce8889df2ca1015ccb078e106f1f7b1ba1d385774538d8b3a67cc2` | yes |
| `packages/signing-ui/src/pdf-worker.ts` | `b3d3cc44e5b49c00220bf7394e09f7783b5b3a34e60fab9791f4b95b2666bbf3` |  |
| `packages/signing-ui/src/pdf-zoom-page-layers.tsx` | `cdc2cf93bb42dc9480e9c3b8b55350e19b816f8c704fab219f8dffb487d37086` |  |
| `packages/signing-ui/src/placement-ui.ts` | `4ec78d9a485c7b5ab39021c56662ea605ac32e4c1a2d8fbf23afcc6e3286a3f9` |  |
| `packages/signing-ui/src/placement/apply-layout-dialog.tsx` | `2d6b9e52a2e113916d359fe05a64eecbf4b8b86da8216dfd086a625472795490` | yes |
| `packages/signing-ui/src/placement/field-model.ts` | `316f2256ec85f82d01fea726b47dcda014d78974f9a1b1285c6057fb40ea114d` | yes |
| `packages/signing-ui/src/placement/field-placement-canvas.tsx` | `b260aceccba959b70b4988bc238640804778e5c21959d5b6c00b8e0406222a6b` | yes |
| `packages/signing-ui/src/placement/field-placement-editor.test.tsx` | `e34e9d9db83039f35931f725e952c5324094acbaa042b5c8eed8c9845c26ca52` | yes |
| `packages/signing-ui/src/placement/field-placement-editor.tsx` | `1e6ade01795e787eef5af69e11fefdd954468ca661e223627d173f750485a9dc` | yes |
| `packages/signing-ui/src/placement/host-ui.a11y.test.tsx` | `42a95e9442ce72de28202ceb27ac66fc0721d0925b450bc9765f48e8f2eb6376` |  |
| `packages/signing-ui/src/placement/host-ui.tsx` | `1f0f799a7818652dbebb21f5ceb4e282b4472958711b0c3e2c814e3f8088aaa2` | yes |
| `packages/signing-ui/src/placement/messages.ts` | `2be4be3defa973978ebdf9287bccd5189f586b459d77fabfe8aeebb19162368d` |  |
| `packages/signing-ui/src/placement/notary-chrome.tsx` | `25ed9b5a8561704b27e068904549d579204b039775d8627d942cdf371ab45aad` | yes |
| `packages/signing-ui/src/placement/notary-notes.ts` | `7d12489fe44f3270fd70cd295872f911fdf3f94c3e96d289950b9a374746dde4` | yes |
| `packages/signing-ui/src/placement/save-layout-dialog.tsx` | `7a90df70c9820505b1b6d45913b21c20245f7489fd9ace17eac4057f5a80d2df` |  |
| `packages/signing-ui/src/placement/ui.tsx` | `170c0cc418994c3131383101ebbb55f381ea42f85267d5af969eb5a9928f3c5f` | yes |
| `packages/signing-ui/src/placement/use-undo-redo.ts` | `db7c15b3984226b001038a95efed8c9d3ab8ba77e4ac17d7e8a59c1904eb8aeb` |  |
| `packages/signing-ui/src/signature-pad.test.tsx` | `5599eea51844eb0356593f331f3ed8899fc6f53b6d9fe8eddcdc9b08023846c2` |  |
| `packages/signing-ui/src/signature-pad.tsx` | `4f84c925f05faa8f85f2028e621da412154ab73e1d4db13d0b4bfbf1cd902fee` | yes |
| `packages/signing-ui/src/signer-flow.test.tsx` | `c0f14e23af50f24ea991c06120e91ce7a0dae798a2323a49f40e5f0d4b5aca5e` |  |
| `packages/signing-ui/src/signer-flow.tsx` | `2db1efceb634aaf7f6677e1d1916c705bb916526793f3abea9a105f4025e75a5` |  |
| `packages/signing-ui/src/testing-library.d.ts` | `252766c5d1336cc9a9edca937d25242b6c97c04fc0a1290e4acf7c5593314120` |  |
| `packages/signing-ui/src/types.ts` | `1ad33e9bc7d8c5f57312e278dd6f72df80e4430d191b2566082c05c3e0f38d88` |  |
| `packages/signing-ui/src/ui.tsx` | `212586f943f8f3cca46d983658fd12bd4b26c707e1cd46929136686f587dca9a` | yes |
| `packages/signing-ui/src/use-document-zoom-gestures.ts` | `00ce7aa49f551db4396d560ac020bb5b52fdaaddf814c0465a570b22202d1685` | yes |
| `packages/signing-ui/src/use-mobile.test.ts` | `d3d3522d0a5d5e69f17846edd984b7aaf7a1d1d72c87e49d92bbe997836ec0be` |  |
| `packages/signing-ui/src/use-mobile.ts` | `a2b2ef25fa44c0e71001886081fa3c9252daeadd64b2d9f1c42c36c13bccdf04` |  |
| `packages/signing-ui/src/use-pdf-zoom-raster.ts` | `07b48bcd7aaa6b5da9abd38e19de16f2c056df663f8533271ad47ff5ff66e7e1` | yes |
| `packages/signing-ui/tsconfig.json` | `d82c7078a44d2fc4e214f0c1d79ced92831634bcf720399fa45a589aaf2eff77` |  |
| `packages/signing-ui/turbo.json` | `bbf6be6a662b466ce2c121e6bbe833182ce0632ca52178e9b36702d896856074` |  |
| `packages/signing-ui/vitest.config.ts` | `a073db40dbbcaa44b75f9b0c853d1e5ab136d746ae0e58d4c62a4000509a68d6` | yes |
| `packages/signing-ui/vitest.setup.ts` | `1fb8008cf3694dafbbacf4981248b67dece98513f7b8c3b4065f6c8b0b88a1f5` |  |
| `packages/signing/anchors/quanby-signing-ca/manifest.json` | `d330b467b2bb1b466c9a9e388fc4c0c62fa1277ac6c768f2723bffe5ff7ca18c` |  |
| `packages/signing/eslint.config.mjs` | `0b0aaaac9b721f58618a5f66e08a8cb159fb867f1b5a35593400ed79fdfbf737` |  |
| `packages/signing/package-root.cjs` | `bf403fd2324ca88ca985eb323659b168ef4a992da30d3919a974a58d1667aec7` |  |
| `packages/signing/package-root.d.cts` | `86f3753c971d4c806d45ebde1c19cb7855d73d7d8c9f5dbb94ff4789d0fc8c4f` |  |
| `packages/signing/package.json` | `e037a501932de3c135419f5886e6943006f2032de627dc909f4b79b42877a9ff` |  |
| `packages/signing/scripts/ca-init.mjs` | `27ad1a851b2e115126f79ddee488ffac8c73193e775de10f2ccbc59baa03f958` |  |
| `packages/signing/scripts/ca-issue-enp.mjs` | `c368e6cd98c5e42fce8c472355a268f98aa0dd6049decb80733f46a8a5b696bb` |  |
| `packages/signing/scripts/local-pki.mjs` | `c558f6cc222cfaf2010cdbb2ca32f5b4db7826e9d5cebe377e5a7902639d4852` |  |
| `packages/signing/src/anchor-bundle.spec.ts` | `f267c53ea4955b88e59a6f515d8ff398f0b56dc4f959584bf94cd6b58ea1e686` | yes |
| `packages/signing/src/anchor-bundle.ts` | `4b0353d06f07db196f0a9bc6aa3411614fe7fabd80347b4b4c5a50b8ec21546f` | yes |
| `packages/signing/src/anchors-private-key.spec.ts` | `da3d5fd95b132a1ef9740c3954395ec54ccc251f9568f16b51f59430b10217a9` |  |
| `packages/signing/src/cades.spec.ts` | `3b236667b123d68eaa636559b8be033545b1a69072275e436e0adbbfdf3e776a` |  |
| `packages/signing/src/cades.ts` | `2f23177ded5b1cc41a0dada3bf51e7ca6dface9efc011d992938a6a7bfbba196` |  |
| `packages/signing/src/document-timestamp.spec.ts` | `6ac8e0150afcac6fc821c92196853d3ba8d8d8f51b34f3ce4ad577ba17c30211` |  |
| `packages/signing/src/document-timestamp.ts` | `d16ed7fcaaffa4a0f9907ff037e76095ba93cb28f0c97384a4564999bf9c0cab` |  |
| `packages/signing/src/dss.spec.ts` | `8feaa879392d0a656d2b97ddd065a0873a6660bcaeefd3b4c77f93ac86f42cbe` |  |
| `packages/signing/src/dss.ts` | `d46b0bd05e745ac480306cc7e92932f3c292e2c082141a412079c3976c052214` |  |
| `packages/signing/src/embed-timestamp.ts` | `2abe3c0d0cb7142f92a2e1137437d7be5e0628f853f7f126d61ff44efd122d3e` |  |
| `packages/signing/src/encrypted-signing-key.spec.ts` | `c1b14772dd187711a81e6e73023872194a1ce576afbc2006c3493faf1e798e86` | yes |
| `packages/signing/src/encrypted-signing-key.ts` | `163a288dfdf67f3ecda57d75bcccedf82adc4aa97d7eb51303d462ed44ac308c` |  |
| `packages/signing/src/enp-harness.spec.ts` | `4359bf134863fa02dfee617600d0b3a2e228fd3c099ac0d1888ee0b33ca59245` |  |
| `packages/signing/src/index.ts` | `23cb5fbb6fe9259b3ce36150f3eaa2d5777088b8ad64b89f50dd7eb06d5e621e` |  |
| `packages/signing/src/keystore-custody.ts` | `feab593951c219f4c517f09fc2966c1e24bac6851f075cbe088528f1b28205e1` |  |
| `packages/signing/src/kms-signing-key.spec.ts` | `decfa7cf3c08faf5dc2e9d7d5c684ff09307e363e784ac11cca5ff56a9107f8b` | yes |
| `packages/signing/src/kms-signing-key.ts` | `995af9244f16f6a92ff6c68894747b02759fbcad6758e58848ca325d9fb0f248` |  |
| `packages/signing/src/parse-p12.spec.ts` | `980b30b43fdfa2667dc4e0e408399024ccfb1eac4d62af725fd96328c04edd52` |  |
| `packages/signing/src/parse-p12.ts` | `44d26691772860fea9f87ab4281490f7ee2468e9b9ff48cc2b0b481d288938a6` |  |
| `packages/signing/src/quanby-ca.spec.ts` | `18ab9268a652cda81849f73d497ec8e3fecb1f81dd5e3769d91999af52f93a21` | yes |
| `packages/signing/src/quanby-ca.ts` | `286b9873ac5d5cf27d6e7883146bee96b819b4f40fb5de0074fc52976b01e388` | yes |
| `packages/signing/src/revocation.spec.ts` | `ae3db26ba3427628f2713d713923e89f78b5c4ccb15870ba8822c7dcb56db991` |  |
| `packages/signing/src/revocation.ts` | `569b07adcd54bfda6d7413a312c59dbf1273d888c56bb421efe1f8708fc4f334` |  |
| `packages/signing/src/sign-pades.spec.ts` | `9279fee35ede9a0dc00e87b9c1f157c494057a373ffcb5d67efb6207febc2117` |  |
| `packages/signing/src/sign-pades.ts` | `f3adf2fcfc869fa402bbb6020949496e00483d69b69fb840d27a10b8f9dce9d2` |  |
| `packages/signing/src/signing-key-signer.ts` | `924f54c1007a80de01348f1a808975c68aa0432b9a0c0c98893a6d051ab6db22` | yes |
| `packages/signing/src/signing-key.spec.ts` | `7021a5477dc7eb17a9059054185e4770e0d08d23dbe9efb010814c8b4475ee0c` | yes |
| `packages/signing/src/signing-key.ts` | `06ce82bbb986277ef1175c750feea93e5b1b12eb9e56cb104834a1a19811f26e` |  |
| `packages/signing/src/timestamp.spec.ts` | `08e90f94d19827244c26608365a00c9c65aee04f3d4681bb8f600ab070ea1887` |  |
| `packages/signing/src/timestamp.ts` | `5944afe930f4e276984794b0af3976e24afcc1833f3aaf831439d82e10f7cabe` |  |
| `packages/signing/src/trust-anchors.spec.ts` | `497ca20dd9bdcbff0ddb98b65b6302d3dbf87ef79219827f9306edbbd8b4aea3` |  |
| `packages/signing/src/trust-anchors.ts` | `e296c85679fc44b9d8186c2a05f0e2f1adf712d942d4ea9fbf6d9fcb3fb88975` |  |
| `packages/signing/src/types.ts` | `142222ada78fcdc96ff416bbf76224f8bde8385cff188848efe10dc52d0ac66a` |  |
| `packages/signing/src/verify-pades.ts` | `75b920b0be39ab5614b26022efea49226ae8e4ec4ac906e2a9aadc9a4f2cdfdb` |  |
| `packages/signing/tsconfig.json` | `633029f476b27e382e73262254d3de1a7d4430b4e465e33f87cae603c1501303` |  |
| `packages/signing/turbo.json` | `bbf6be6a662b466ce2c121e6bbe833182ce0632ca52178e9b36702d896856074` |  |
| `packages/signing/vitest.config.ts` | `e3e2ba70e361656ea7e4eaffef8b85c39a94e752920e3e2c61e210873ccdc766` |  |
