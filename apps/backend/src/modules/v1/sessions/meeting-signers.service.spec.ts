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
})
