import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("DocumentReviewRequestsService source contract", () => {
	const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

	it("does not prune live REN appointment documents when no QuickSign project was bootstrapped", () => {
		const guardedPruneCalls = source.match(
			/if \(\s*activeQuicksignProjectId\s*\) \{\s*await pruneOrphanAppointmentDocumentLinks/g
		)
		expect(guardedPruneCalls?.length).toBeGreaterThanOrEqual(2)
	})

	it("requires attestation templates before approving a review for QuickSign", () => {
		const approveForQuicksign = source.slice(source.indexOf("private async approveForQuicksign"))
		expect(approveForQuicksign).toContain("assertSelectedTemplatesReady")
		expect(approveForQuicksign.indexOf("assertSelectedTemplatesReady")).toBeLessThan(
			approveForQuicksign.indexOf("bootstrapQuicksignForReviewFile")
		)
	})
})
