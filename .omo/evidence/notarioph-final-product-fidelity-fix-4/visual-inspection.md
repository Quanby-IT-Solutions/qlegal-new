# Round 4 visual inspection

- Invocation: `NOTARIO_SCREEN_PACK_DIR=/tmp/notarioph-fidelity-fix4-final-093983aa flutter test test/design/notario_reference_screen_pack_test.dart --plain-name 'screen pack exports exact English 2x PNG frames'`
- Binary observable: the fail-closed export completed 1/1 and produced 65 PNG files.
- Frame 07 artifact: `frame07-original.png`, 780x1688 RGBA, SHA-256 `1281128e9194083ca1bce1adaa31fc0b943a0cd385a86f36a742bf721057274c`.
- Frame 64 artifact: `frame64-original.png`, 780x1688 RGBA, SHA-256 `a983af12f11a028374954994c317d05a498ddaaf0829c8c4b916980840b67b4a`.
- Original-detail observation, frame 07: consent and the entire security card including “Learn more about security” are above the disabled Continue surface. “What this means for you” is visible as a real section heading. The supporting illustration may continue beneath the pinned action, but no green assurance check is visible or clipped at the action/viewport boundary.
- Original-detail observation, frame 64: accepted-ID guidance, consent, the complete security card, and the new section heading are visible above the pinned action. No assurance check is partially visible behind the pinned action.
- `frame07-original-opaque-preview.jpg` and `frame64-original-opaque-preview.jpg` are inspection-only opaque conversions of the PNGs because the viewer intermittently cropped transparent PNG previews; the PNGs above remain the canonical artifacts.

