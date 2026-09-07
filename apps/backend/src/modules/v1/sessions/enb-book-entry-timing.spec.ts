import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * When a signer's notarial book entry opens (`WN-228`).
 *
 * Reported from a device as "the *Sign the notarial book* button shows already". It shows
 * the moment the signer's own document signature lands — the server opens the entry then,
 * without waiting for the notary — which is the intended order: a client whose notary seals
 * late would otherwise be left holding an unsigned book entry after they have closed the
 * app, and the act would never complete.
 *
 * What was wrong is narrower. `hasUserCompletedAllDocumentSignatures` answered from the
 * signature rows that exist, and rows exist only once a document's envelope has been sent.
 * In a session whose documents are plotted one at a time, finishing the first opened the
 * book entry while the second had not been sent — a book entry against half an act.
 */
describe("notarial book entry timing", () => {
	const service = readFileSync(
		path.join(__dirname, "meeting-enb-signing.service.ts"),
		"utf8"
	)

	const completion = service.slice(
		service.indexOf("private async hasUserCompletedAllDocumentSignatures"),
		service.indexOf("private async isAllDocumentSigningComplete")
	)

	it("is gated on the signer's own document signatures, not on the notary's", () => {
		// The order this test exists to protect: the entry opens for the signer as soon as
		// *they* are done. Swapping this for `isAllDocumentSigningComplete` would make a
		// party wait for the notary, which is a different product and a deliberate choice.
		const status = service.slice(
			service.indexOf("private async buildStatus"),
			service.indexOf("private async hasUserCompletedAllDocumentSignatures")
		)
		expect(status).toContain("hasUserCompletedAllDocumentSignatures")
		expect(status).toContain("if (!userDocComplete) {")
	})

	it("requires every signed row before it answers yes", () => {
		expect(completion).toContain('if (!rows.every(r => r.status === "signed")) return false')
	})

	it("also requires every notarizable document to have been requested at all", () => {
		// The fix. Without this, "every row I have is signed" passed for a signer whose
		// second document had not been sent yet — no row, so nothing to fail on.
		expect(completion).toContain("selectDistinct")
		expect(completion).toContain("return requested.length === fileObjectIds.length")
	})

	it("still refuses when the signer has no rows at all", () => {
		// A signer nobody has asked for anything is not a signer who has finished.
		expect(completion).toContain("if (!rows.length) return false")
	})
})
