import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * When a signer's notarial book entry opens (`WN-228`, `WN-233`).
 *
 * **The book opens once the act is fully signed**, notary included. It used to open the
 * moment the signer's own document signature landed, which was reported twice from a
 * device as "the *Sign the notarial book* button shows already" — a book entry offered
 * against a document the notary had not signed.
 *
 * The order that replaced is recorded here because it was deliberate, and reversing it has
 * a cost: a party now waits for the notary, so a session abandoned before the notary seals
 * leaves the entry unsigned. That trade holds only because this is a live session — every
 * party is present for the act, so the wait is seconds with everyone still on the call. It
 * would not hold for an asynchronous flow.
 *
 * The narrower bug that came with the original report is still guarded below.
 * `hasUserCompletedAllDocumentSignatures` answered from the signature rows that exist, and
 * rows exist only once a document's envelope has been sent. In a session whose documents
 * are plotted one at a time, finishing the first opened the book entry while the second had
 * not been sent — a book entry against half an act.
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

	it("waits for every signer, the notary included, before it opens", () => {
		// Both halves matter. The signer's own signatures decide whether *they* still owe
		// one; the notary's decide whether the act is finished at all. Dropping either
		// returns the button to a moment when there is nothing to enter in the book.
		const status = service.slice(
			service.indexOf("private async buildStatus"),
			service.indexOf("private async hasUserCompletedAllDocumentSignatures")
		)
		expect(status).toContain("hasUserCompletedAllDocumentSignatures")
		expect(status).toContain("includeNotary: true")
		expect(status).toContain("if (!userDocComplete || !everyoneDocComplete) {")
	})

	it("holds the book shut while any co-signer is still outstanding", () => {
		// Reported from a device as "the button shows even though the signers have not
		// finished". Both halves of this are needed: every row signed, and a row existing
		// for every notarizable document — a co-signer whose envelope has not been sent has
		// no row, so "every row is signed" was true over an act nobody had finished.
		const all = service.slice(
			service.indexOf("private async isAllDocumentSigningComplete"),
			service.indexOf("private async countPrincipalProgress")
		)
		expect(all).toContain('if (!relevant.every(r => r.status === "signed")) return false')
		expect(all).toContain("return requested.length === fileObjectIds.length")
	})

	it("asks for that stricter answer only where the button is decided", () => {
		// The DocOnChain auto-completion callers read the same predicate to decide the act
		// is finished. Tightening it for them would change when the book publishes, which
		// is a different question from when the control appears.
		const status = service.slice(
			service.indexOf("private async buildStatus"),
			service.indexOf("private async hasUserCompletedAllDocumentSignatures")
		)
		expect(status).toContain("requireEveryDocumentRequested: true")
		expect(service).toContain("if (opts?.requireEveryDocumentRequested !== true) return true")
	})

	it("opens the entry for the principal instead of signing it for them", () => {
		// `WN-236` — reported from a device as "it shows after all signers signed but
		// disappears after a couple of seconds". On the DocOnChain IEN/REN path the server
		// created the ENB rows and published the book in the same call, so the control
		// existed for exactly one poll.
		//
		// Reusing the provider signature is about *which mark* goes in the register, not
		// about whether the principal takes part: the sheet drops the drawing pad and asks
		// for a tick. That tick is the thing this must not supply on their behalf.
		const complete = service.slice(
			service.indexOf("private async maybeCompleteSigning"),
			service.indexOf("private async buildStatus")
		)
		// Just the DocOnChain branch of the no-rows case — the "no parties assigned at all"
		// branch below it still completes, and should.
		const branch = complete.slice(
			complete.indexOf("if (usesDoconchainEnb && docsCompleteIncludingNotary) {"),
			complete.indexOf("is active but has no signature requests")
		)
		expect(branch).toContain("await this.createSignatureRequests(apt.id, apt.clientUserId)")
		expect(branch).not.toContain('enbSigningStatus: "completed"')
	})

	it("never publishes the book while an entry is still pending", () => {
		const complete = service.slice(
			service.indexOf("private async maybeCompleteSigning"),
			service.indexOf("private async buildStatus")
		)
		expect(complete).toContain("if (!allSigned) return")
	})

	it("still allows the signature images to arrive late", () => {
		// The bypass the removed code borrowed. Once every row is signed the act is done;
		// waiting on an image fetch to publish would strand a finished session.
		const complete = service.slice(
			service.indexOf("private async maybeCompleteSigning"),
			service.indexOf("private async buildStatus")
		)
		expect(complete).toContain(
			"if (!fullyComplete && !(usesDoconchainEnb && docsCompleteIncludingNotary)) return"
		)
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
