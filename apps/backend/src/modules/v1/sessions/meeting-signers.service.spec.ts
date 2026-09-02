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

	it("logs sanitized signer link diagnostics for both meeting signing entrypoints", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const helperStart = source.indexOf("private logMeetingSignLink(")
		expect(helperStart).toBeGreaterThan(-1)

		const initiateStart = source.indexOf("async initiateMeetingSigning(")
		const fallbackStart = source.indexOf("async generateMeetingDocumentSignLink(")
		const plotStart = source.indexOf("async generateMeetingDocumentPlotLink(")
		expect(initiateStart).toBeGreaterThan(-1)
		expect(fallbackStart).toBeGreaterThan(initiateStart)
		expect(plotStart).toBeGreaterThan(fallbackStart)

		const initiateMethod = source.slice(initiateStart, fallbackStart)
		const fallbackMethod = source.slice(fallbackStart, plotStart)

		expect(initiateMethod).toMatch(/logMeetingSignLink/)
		expect(fallbackMethod).toMatch(/logMeetingSignLink/)
		expect(source).toMatch(/DC sign link \(meeting\) project=/)
		expect(source).toMatch(/hasApiTrue=/)
		expect(source).toMatch(/hasToken=/)
		expect(source).toMatch(/searchParams\.delete\("token"\)/)
		expect(source).toMatch(/searchParams\.delete\("api_token"\)/)
		expect(source).toMatch(/searchParams\.delete\("apiToken"\)/)
	})
})
