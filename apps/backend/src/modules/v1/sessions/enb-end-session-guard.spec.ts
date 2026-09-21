import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * A session cannot end over an unsigned notarial book entry (`WN-237`).
 *
 * **The register is the act.** A notarisation whose document is signed but whose book entry
 * is not has no record in the notary's register, and the register is the thing the 2004
 * Rules require. Ending the session there closes a meeting nobody can reconvene, over an
 * acknowledgement the principal never gave.
 *
 * The guard already existed and nothing tested it, which is how it came within one edit of
 * being defeated: `maybeCompleteSigning` used to set `enbSigningStatus` to `completed`
 * while entries were still pending (`WN-236`). That did not open the exit — the second
 * check below still refused — but it did take the control off the client's screen, so the
 * ENP could not end the session and the client could no longer act. A deadlock is what the
 * missing test cost, and this is here so the next shortcut fails loudly instead.
 */
describe("ending a session requires the notarial book", () => {
	const enb = readFileSync(
		path.join(__dirname, "meeting-enb-signing.service.ts"),
		"utf8"
	)
	const appointments = readFileSync(
		path.join(__dirname, "../appointments/appointments.service.ts"),
		"utf8"
	)

	const guard = enb.slice(
		enb.indexOf("async assertReadyToEndSession"),
		enb.indexOf("async startSigning")
	)

	it("is actually called when the ENP ends the session", () => {
		// A guard nothing invokes is a comment. This is the one line that makes it real.
		expect(appointments).toContain("await this.meetingEnbSigning.assertReadyToEndSession(id)")
	})

	it("refuses while any signer still owes a document signature", () => {
		expect(guard).toContain("isAllDocumentSigningComplete")
		expect(guard).toContain("includeNotary: true")
	})

	it("refuses while any notarial book entry is unsigned", () => {
		// `isEnbSigningFullyComplete` is the half that reads the ENB rows themselves, and
		// requires a signed entry from every party who finished signing the document —
		// which is what "the client must sign the book" means in code.
		expect(guard).toContain("isEnbSigningFullyComplete")
	})

	it("refuses while the book itself has not been published", () => {
		expect(guard).toContain('apt.enbSigningStatus !== "completed"')
	})

	it("reads the ENB rows rather than trusting the appointment's own flag", () => {
		const complete = enb.slice(
			enb.indexOf("private async isEnbSigningFullyComplete"),
			enb.indexOf("Re-open ENB when the session was marked complete")
		)
		// The flag is set in several places and is a summary; the rows are the record. A
		// completion that believed the flag would have passed for the very case `WN-236`
		// created.
		expect(complete).toContain('!enbRows.every(r => r.status === "signed")')
		expect(complete).toContain("progress.fullyDocumentSignedUserIds")
	})
})
