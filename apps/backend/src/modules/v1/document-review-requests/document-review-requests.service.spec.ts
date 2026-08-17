import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("DocumentReviewRequestsService source contract", () => {
	const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

	it("does not prune live REN appointment documents when no QuickSign project was bootstrapped", () => {
		const guardedPruneCalls = source.match(
			/if \(\s*activeQuicksignProjectId\s*\) \{\s*await pruneOrphanAppointmentDocumentLinks/g
		)
		expect(guardedPruneCalls).toHaveLength(2)
	})

	it("allows sendQuote to use the secretary-aware authorization path", () => {
		expect(source).toContain("const row = await this.assertCanSendQuoteForReview(ctx, input.id)")
		expect(source).toContain('ctx.role !== "secretary"')
		expect(source).toContain("secretaryEnpAssignments.secretaryUserId")
		expect(source).toContain("secretaryEnpAssignments.enpUserId")
		expect(source).toContain('assertProfileKycVerified(enpUserId, "enp")')
	})
})
