import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * Who signs the notarial book entry (`WN-238`).
 *
 * `autoRecordDoconchainEnbSignaturesIfDocumentComplete` fills a party's entry in for them:
 * it fetches the signature they made with the signing provider and infers their
 * acknowledgement from the attestation they gave before signing the document. Called during
 * a live session, that emptied `myPending` a second or two after the control appeared —
 * reported from a device three times as "the Sign the notarial book button disappeared" —
 * and filed the entry under their name without them.
 *
 * Reusing the provider signature is correct: it is the mark they already made, and asking
 * for a second, different one would put two signatures behind one act. The acknowledgement
 * is the half that is theirs to give.
 */
describe("notarial book auto-record", () => {
	const service = readFileSync(
		path.join(__dirname, "meeting-enb-signing.service.ts"),
		"utf8"
	)

	const auto = service.slice(
		service.indexOf("async autoRecordDoconchainEnbSignaturesIfDocumentComplete"),
		service.indexOf("private async signPendingForUser")
	)

	it("holds while the parties are still in the session", () => {
		expect(auto).toContain('if (apt.status === "in_session") {')
	})

	it("holds before it reaches the signature and the acknowledgement", () => {
		// Order is the whole guarantee. Both of these are what filling the entry in
		// consists of, so the hold has to come first or it holds nothing.
		const held = auto.indexOf('if (apt.status === "in_session") {')
		expect(held).toBeGreaterThan(-1)
		for (const filling of [
			"resolveEsignPrincipalSignatureDataUrl",
			"resolveEnbAcknowledgmentFromPreSignAttestation",
			'status: "signed"',
		]) {
			expect(auto.indexOf(filling, held)).toBeGreaterThan(held)
		}
	})

	it("still creates the entries it is holding", () => {
		// Holding must not mean withholding: the row is what puts the control on the
		// party's screen. Skipping creation would replace a vanishing button with none.
		const beforeHold = auto.slice(0, auto.indexOf('if (apt.status === "in_session") {'))
		expect(beforeHold).toContain("await this.createSignatureRequests(apt.id, apt.clientUserId)")
	})

	it("remains a backstop once the meeting is over", () => {
		// A session that ended with entries outstanding cannot be reconvened, and an act
		// stranded there is worse than one recorded from what the party already signed.
		expect(auto).not.toContain('if (apt.status !== "in_session") return')
		expect(auto).toContain('status: "signed"')
	})
})
