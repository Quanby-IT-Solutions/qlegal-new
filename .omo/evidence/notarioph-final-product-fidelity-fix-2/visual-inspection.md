# Final visual inspection

Fresh fail-closed export command:

`NOTARIO_SCREEN_PACK_DIR=/tmp/notarioph-fidelity-fix2-final flutter test test/design/notario_reference_screen_pack_test.dart --plain-name 'screen pack exports exact English 2x PNG frames'`

Observable: 65 exact English 2x PNG frames were emitted and validation passed.

Directly inspected production states:

- Frame 05: no detached text action; one conventional eye icon is contained by the password field.
- Frames 07 and 64: accepted-ID guidance is followed by unchecked explicit consent, then the complete security notice and its Learn more action. Both legal actions clear the pinned disabled Continue region; decorative/assurance content continues below.
- Frames 38–40: complete booking-link card/action compositions are compact and vertically centered.
- Frame 41: the complete invitation card/action composition is centered in the available body while Back remains at the top.

Frame 64 viewer note: repeated `view_image` calls on an overwritten destination path returned a stale/partial cached decode. A fresh-path targeted capture rendered the complete screen, and its PNG is byte-identical to the full-pack frame (`75c7279372d7a051bcc57c3947f3b68786284c72e83da966d835f68885964633`). This is a viewer cache artifact, not production or exporter output; no production workaround was added.

All retained PNGs are 780×1688 RGBA. Exact hashes are in `frame-sha256.txt`.
