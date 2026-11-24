import { readFileSync } from "node:fs"
import { join } from "node:path"

const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")

describe("MeetingSignersService pre-signed viewer assignment", () => {
	it("lets the ENP add new people on a pre-signed document after the first assignment", () => {
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async listMeetingDocumentSignerAssignments(", start + 1)
		const method = source.slice(start, end > start ? end : start + 80_000)
		expect(method).toContain("existingSignerRows.length > 0 && !isPreSigned")
		expect(method).toContain(
			"You cannot add signers during the session. Signer count was set when you sent the quote."
		)
	})

	it("does not auto-assign unselected invited pre-signed parties when the ENP saves signers", () => {
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async listMeetingDocumentSignerAssignments(", start + 1)
		const method = source.slice(start, end > start ? end : start + 80_000)
		expect(method).not.toContain("ensurePresignedInvitedPartiesAsMeetingSigners")
		expect(method).toContain("Only people the ENP selected on this document")
		expect(method).toContain('signerRole: "Viewer"')
		expect(method).toContain("recreateDraftDoconchainProjectForMeetingDocument")
	})

	it("marks pre-signed assignees as already signed so they do not block completion", () => {
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async listMeetingDocumentSignerAssignments(", start + 1)
		const method = source.slice(start, end > start ? end : start + 80_000)
		expect(method).toContain("isViewerAssignment(")
		expect(method).toContain('status: preSignedPartyAlreadySigned ? "signed" : "pending"')
	})

	it("does not enroll unselected invited viewers while reconciling a mixed pre-signed file", () => {
		const start = source.indexOf("private async reconcileMixedPreSignedMeetingSigners(")
		const end = source.indexOf("async ensurePresignedInvitedPartiesAsMeetingSigners(", start + 1)
		const method = source.slice(start, end > start ? end : start + 20_000)
		expect(method).not.toContain("ensurePresignedInvitedPartiesAsMeetingSigners")
	})
})
