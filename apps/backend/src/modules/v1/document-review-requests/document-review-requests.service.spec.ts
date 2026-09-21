import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("DocumentReviewRequestsService source contract", () => {
	const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

	it("does not prune live REN appointment documents when no QuickSign project was bootstrapped", () => {
		const guardedByActiveProject = source.match(
			/if \(\s*activeQuicksignProjectId\s*\) \{\s*await pruneOrphanAppointmentDocumentLinks/g
		)
		const guardedByBootstrapProjectId = source.match(
			/if \(\s*projectId\s*\)\s*await pruneOrphanAppointmentDocumentLinks/g
		)
		const guardedPruneCalls =
			(guardedByActiveProject?.length ?? 0) + (guardedByBootstrapProjectId?.length ?? 0)
		expect(guardedPruneCalls).toBeGreaterThanOrEqual(2)
	})

	it("lets a firm's client post an upload without naming a notary", () => {
		// `WN-223`. The refusal was the mobile wizard's dead end: its document step has no
		// notary picker, so a firm client could neither upload nor submit from the phone.
		expect(source).not.toContain("FIRM_OPEN_POOL_MESSAGE")
	})

	it("scopes the open pool by firm everywhere it is exposed", () => {
		const claim = source.slice(source.indexOf("async claim("), source.indexOf("async cancel("))
		expect(claim).toContain("enpMayTakeOpenUpload")

		const openAccess = source.slice(source.indexOf("private async assertAccessOrOpenPool"))
		expect(openAccess).toContain("enpMayTakeOpenUpload")

		// The listing is the one that was never filtered: a firm client's open request was
		// returned to every independent ENP, even though opening it was already refused.
		const list = source.slice(source.indexOf("async list("), source.indexOf("async getOne("))
		expect(list).toContain("filterOpenPoolByFirm")

		const notify = source.slice(source.indexOf("private async notifyCertifiedEnpsOfOpenUpload"))
		expect(notify).toContain("evaluateFirmPairing")
	})

	it("requires attestation templates before approving a review for QuickSign", () => {
		const approveForQuicksign = source.slice(source.indexOf("private async approveForQuicksign"))
		expect(approveForQuicksign).toContain("assertSelectedTemplatesReady")
		expect(approveForQuicksign.indexOf("assertSelectedTemplatesReady")).toBeLessThan(
			approveForQuicksign.indexOf("bootstrapQuicksignForReviewFile")
		)
	})

	it("repairs stale approved uploads to their accepted replacement appointment", () => {
		expect(source).toContain("relinkAcceptedReassignment")
		expect(source).toContain("appointmentReassignmentProposals.acceptedReplacementAppointmentId")
		expect(source).toContain("approvedAppointmentId: replacement.id")
	})
})
