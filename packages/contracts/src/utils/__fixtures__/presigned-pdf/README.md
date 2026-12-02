# Pre-signed PDF fixtures

Synthetic test files for uploads of PDFs that were e-signed elsewhere (Dropbox Sign, DocuSign,
Adobe Acrobat Sign) before they reach Notario.PH by Qlegal. Every file is generated; none holds
client data. Signatures use throwaway self-signed test certificates whose private keys lived in a
temporary directory and were deleted after signing — no key material is kept in the repo.

Generated with reportlab, pikepdf and pyHanko (static IDs, so the bytes are stable). Tests read the
files; they never regenerate them.

| File | What it is |
| --- | --- |
| `base.pdf` | Unsigned two-page "Agreement" (classic xref table). |
| `signed-approval.pdf` | `base.pdf` + one approval signature (incremental update), signer CN "Test Dropbox-like Signer", `/Reason` naming Dropbox Sign. |
| `signed-noext` | Same bytes as `signed-approval.pdf`, no extension (what some mail clients save). |
| `signed-certified-nochange.pdf` | Certification signature, DocMDP `/P 1` (no changes allowed). |
| `big-signed-certified.pdf` | ~240 KB certified file, large enough that the AI Compression Agent would otherwise try to rewrite it. |
| `signed-then-encrypted.pdf` | Signed, then saved with owner-password-only encryption. Must be refused. |
| `enc-owner-aes256.pdf`, `enc-owner-aes128.pdf` | Owner-password-only (permissions) encryption, empty open password. Refused: we do not auto-decrypt. |
| `enc-open-password-aes256.pdf` | Open (user) password `userpw`, owner `ownerpw` — test-only values. Refused. |
| `xrefstream-base.pdf` | `base.pdf` re-saved with object streams + a cross-reference stream. |
| `xrefstream-enc-owner-aes256.pdf` | Owner-password-only AES-256 with a cross-reference stream (`/Encrypt` lives in the XRef stream dict, not a `trailer`). |
| `incremental-over-encrypted.pdf` | Classic incremental update over the file above whose new trailer omits `/Encrypt`; still encrypted via `/Prev`. |
| `mentions-encrypt.pdf` | Unencrypted; page text contains the literal `/Encrypt` (the old raw byte scan flagged it). |
| `docusign-like-xrefstream-signed.pdf` | Cross-reference-stream file signed by CN "Maria Santos", O "DocuSign, Inc." (test issuer "DocuSign Test Signing CA"), `/Reason` "Signed with DocuSign". |
| `signed-visible-xrefstream.pdf` | Cross-reference-stream file with a VISIBLE signature (widget at 100 600 300 660 on page 1, with an appearance stream), signer CN "Juan Dela Cruz". Its flattened working copy must draw that appearance where it was. |
| `dropbox-signed-bundle.zip` | ZIP holding a signed PDF plus an audit-trail PDF, stored uncompressed, as some e-sign services download. Must get the "upload only the signed PDF" message, never be unpacked. |
