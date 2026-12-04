import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { hasPdfSignature } from "@repo/signing"

import { sanitizePdfBytes } from "./sanitize-pdf"

const FIXTURES = join(
	__dirname,
	"../../../../../packages/contracts/src/utils/__fixtures__/presigned-pdf"
)
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)))
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const LIMITS = { maxBytes: 50 * 1024 * 1024, maxPages: 500, sanitizeMs: 20_000 }

describe("sanitizePdfBytes and PDFs signed elsewhere", () => {
	it.each(["docusign-like-xrefstream-signed.pdf", "big-signed-certified.pdf"])(
		"%s: stored as it came at upload, flattened identically for the backdrop and Complete",
		async name => {
			const original = fixture(name)
			const before = sha256(original)

			const atUpload = await sanitizePdfBytes(original, "upload", LIMITS)
			expect(sha256(atUpload)).toBe(before)

			const backdrop = await sanitizePdfBytes(original, "backdrop", LIMITS)
			const complete = await sanitizePdfBytes(original, "complete", LIMITS)
			expect(hasPdfSignature(complete)).toBe(false)
			expect(Buffer.from(backdrop)).toEqual(Buffer.from(complete))
			// The evidence bytes are never touched by the working copy.
			expect(sha256(original)).toBe(before)
		}
	)
})
