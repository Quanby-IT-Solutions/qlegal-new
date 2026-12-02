import { readFileSync } from "node:fs"
import { join } from "node:path"

import { isReviewQueueQuicksignProjectSealed } from "./ien-review-queue-project-sealed"

describe("isReviewQueueQuicksignProjectSealed", () => {
	it("treats completed / cancelled / notarized rows as sealed", () => {
		expect(
			isReviewQueueQuicksignProjectSealed({
				status: "completed",
				completedAt: null,
				notarizedFileObjectId: null,
			})
		).toBe(true)
		expect(
			isReviewQueueQuicksignProjectSealed({
				status: "cancelled",
				completedAt: null,
				notarizedFileObjectId: null,
			})
		).toBe(true)
		expect(
			isReviewQueueQuicksignProjectSealed({
				status: "pending_signatures",
				completedAt: new Date(),
				notarizedFileObjectId: null,
			})
		).toBe(true)
		expect(
			isReviewQueueQuicksignProjectSealed({
				status: "pending_signatures",
				completedAt: null,
				notarizedFileObjectId: "file-1",
			})
		).toBe(true)
	})

	it("treats plotted but unsealed rows as unfinished", () => {
		expect(
			isReviewQueueQuicksignProjectSealed({
				status: "pending_signatures",
				completedAt: null,
				notarizedFileObjectId: null,
			})
		).toBe(false)
		expect(
			isReviewQueueQuicksignProjectSealed({
				status: "draft",
				completedAt: null,
				notarizedFileObjectId: "  ",
			})
		).toBe(false)
	})
})

describe("IEN multi-doc end/reopen wiring", () => {
	it("readiness waits on unfinished review-queue siblings before ending", () => {
		const source = readFileSync(
			join(__dirname, "../../sessions/meeting-enb-signing.service.ts"),
			"utf8"
		)
		const start = source.indexOf("async resolveIenNotarialBookReadiness(")
		const end = source.indexOf("private async continueDoconchainEnbSignatureBackfill(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		expect(method).toMatch(/hasUnfinishedIenReviewQueueDocuments/)
		expect(method).toMatch(/remaining documents in this review queue/)
	})

	it("shared finalize reopens a prematurely ended appointment", () => {
		const source = readFileSync(join(__dirname, "../quicksign.service.ts"), "utf8")
		const start = source.indexOf("private async finalizeProjectOnSharedReviewQueueAppointment(")
		const end = source.indexOf("private async buildFinalizeResponseForLinkedProject(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		expect(method).toMatch(/reopenEndedIenQuicksignAppointmentForRemainingDocs/)
		expect(method).toMatch(/apt\.status === "ended"/)
	})

	it("copies the saved review-file BIR receipt onto appointment_documents at IEN finalize", () => {
		const source = readFileSync(join(__dirname, "../quicksign.service.ts"), "utf8")
		const resolver = source.slice(
			source.indexOf("async resolveSessionSignerQuoteForProject("),
			source.indexOf("private async resolveReviewClientContextForProject(")
		)
		expect(resolver).toContain("edstTransactionNo: documentReviewRequestFiles.edstTransactionNo")
		expect(resolver).toContain("edstPaidAt: documentReviewRequestFiles.edstPaidAt")
		expect(resolver).toContain("edstEntryNumber: documentReviewRequestFiles.edstEntryNumber")
		expect(resolver).toContain("edstTransactionNo: row.edstTransactionNo?.trim() || null")

		const start = source.indexOf("private async finalizeProjectOnSharedReviewQueueAppointment(")
		const end = source.indexOf("private async buildFinalizeResponseForLinkedProject(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		expect(method).toContain("edstTransactionNo: sessionSignerQuote?.edstTransactionNo ?? null")
		expect(method).toContain("edstPaidAt: sessionSignerQuote?.edstPaidAt ?? null")
		expect(method).toContain("edstEntryNumber: sessionSignerQuote?.edstEntryNumber ?? null")
	})
})
