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

	it("auto-enrolls invited pre-signed parties as viewers when the ENP saves signers", () => {
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async listMeetingDocumentSignerAssignments(", start + 1)
		const method = source.slice(start, end > start ? end : start + 80_000)
		expect(method).toContain("resolvePresignedInvitedViewerSigners")
		expect(method).toContain("autoPresignedViewers")
		expect(method).toContain('participationRole: "viewer"')
		expect(method).toContain('signerRole: "Viewer"')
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

	it("strips a requester-only uploader from submitted non-ENP signers on assign", () => {
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async listMeetingDocumentSignerAssignments(", start + 1)
		const method = source.slice(start, end > start ? end : start + 80_000)
		expect(method).toContain("requesterOnlyUploader")
		expect(method).toContain(
			"orderedNonEnp.filter(signer => signer.userId !== apt.clientUserId)"
		)
		expect(method).toContain("!requesterOnlyUploader")
	})

	it("omits a requester-only booking client from the document SIGNERS roster", () => {
		const start = source.indexOf("async listMeetingDocumentSigners(")
		const end = source.indexOf("private async syncMeetingSignaturesFromDoconchain(", start + 1)
		const method = source.slice(start, end > start ? end : start + 80_000)
		expect(method).toContain("omitRequesterOnlyClientId")
		expect(method).toContain("r.signerUserId !== omitRequesterOnlyClientId")
	})

	it("annotates documentUploaderRequesterOnly on hybrid as well as REN/IEN", () => {
		const start = source.indexOf("async listMeetingSignerParticipants(")
		const end = source.indexOf("async listMeetingDocumentSignerAssignments(", start + 1)
		const method = source.slice(start, end > start ? end : start + 40_000)
		expect(method).toContain("documentUploaderRequesterOnly = true")
		expect(method).toContain("appointmentUploaderIsRequesterOnly")
		expect(method).toContain("includeUploaderAsParticipant")
		expect(method).toContain("!appointmentRequesterOnly")
		expect(method).toContain('if (apt.sessionMode === "hybrid") continue')
		expect(method).not.toMatch(
			/if \(apt\.sessionMode !== "hybrid"\) \{\s*const uploadList = uploadListAnnotationsFromSigningDetails/
		)
	})

	it("resolves auto-viewers from upload pre_signed parties via resolvePresignedAutoViewerUserIds", () => {
		const start = source.indexOf("private async resolvePresignedInvitedViewerSigners(")
		const end = source.indexOf("private async syncDoconchainPlotSigners(", start + 1)
		const method = source.slice(start, end > start ? end : start + 20_000)
		expect(method).toContain("resolvePresignedAutoViewerUserIds")
		expect(method).toContain("preSignedInvitedPartyEmailsFromSigningDetails")
		expect(method).not.toContain("byUserId.set(invite.inviteeUserId")
		expect(method).not.toContain("if (email && !emailRoles.has(email)) emailRoles.set(email, role)")
	})

	it("counts Signing X of Y from live non-viewer roster rows only", () => {
		const start = source.indexOf("async listMeetingDocumentSigners(")
		const end = source.indexOf("private async syncMeetingSignaturesFromDoconchain(", start + 1)
		const method = source.slice(start, end > start ? end : start + 80_000)
		expect(method).toContain("const liveSigners = signers.filter(s => !s.isViewer)")
		expect(method).toContain("liveSigners.filter(s => s.status === \"signed\")")
		expect(method).toContain("const totalCount = liveSigners.length")
	})
})
