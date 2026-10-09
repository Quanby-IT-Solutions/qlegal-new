import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("MeetingSignersService listMeetingDocumentSigners", () => {
	it("does not fire-and-forget DocOnChain sync on GET", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async listMeetingDocumentSigners(")
		const end = source.indexOf("private async resolveNotarizedDocumentUrlForMeeting(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const listMethod = source.slice(start, end)

		expect(listMethod).not.toMatch(/void runSync\(\)/)
		expect(listMethod).toMatch(/opts\?\.awaitDoconchainSync/)
		expect(listMethod).not.toMatch(/ensureReviewFileQuicksignLink/)
		expect(listMethod).not.toMatch(/probeQuicksignNotarizedPdfReady/)
	})

	it("marks plotting complete when DocOnChain says the project was already sent", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("private async runGenerateMeetingDocumentPlotLink(")
		const end = source.indexOf("async markMeetingDocumentPlotComplete(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/isDoconchainProjectAlreadySentError/)
		expect(method).toMatch(/persistPlotCompleteAndNotify/)
		expect(method).toMatch(/Signature fields were already sent/)
	})

	it("does not require LiveKit meeting participants for in-person IEN signer assignment", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async listMeetingDocumentSigners(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/signerUsesVideoMeeting\(apt\.sessionMode/)
		expect(method).toMatch(/needsLiveJoin && !participantIds\.has/)
	})

	it("allows assigned secretaries to manage meeting signing", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		expect(source).toMatch(/assertCanManageMeetingSigning/)
		expect(source).toMatch(/secretaryCanActForEnp/)
		expect(source).toMatch(
			/Only the ENP or an assigned secretary may manage signing for this meeting/
		)
	})
	it("emits invitation:received only to signers new to the appointment, after reading the old rows", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async listMeetingDocumentSigners(")
		const method = source.slice(start, end)

		const readPrevious = method.indexOf("previousSignerRows")
		const deleteRows = method.indexOf(".delete(meetingSignatureRequests)")
		expect(readPrevious).toBeGreaterThan(-1)
		expect(readPrevious).toBeLessThan(deleteRows)
		expect(method).toMatch(/selectNewlyInvitedSignerUserIds\(\{/)
		expect(method).toMatch(/excludeUserIds: \[apt\.enpUserId\]/)
		expect(method).toMatch(/emitInvitationReceived\(\s*this\.events/)
	})
})
