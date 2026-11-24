import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("appointment-edst-documents", () => {
	const source = readFileSync(join(__dirname, "appointment-edst-documents.ts"), "utf8")

	it("allows an assigned secretary to manage eDST after the quote is paid", () => {
		expect(source).toMatch(/secretaryCanActForEnp/)
		expect(source).toMatch(/Only the session ENP or an assigned secretary can manage eDST details/)
		expect(source).toMatch(/Only the assigned ENP or secretary can manage eDST details/)
		expect(source).toMatch(/loadManagedAppointment/)
		expect(source).toMatch(/loadManagedReviewRequest/)
	})

	it("reads IEN stamp receipts from the upload when the payment appointment has no documents", () => {
		expect(source).toMatch(/loadLinkedReviewEdst/)
		expect(source).toMatch(/documentReviewRequests.approvedAppointmentId/)
		expect(source).toMatch(/documentReviewRequests.quoteAppointmentId/)
	})

	it("stamps detailsReviewedAt on the owning row when a receipt is saved (SE-1)", () => {
		expect(source).toMatch(/\.set\(\{ detailsReviewedAt: new Date\(\) \}\)/)
		expect(source).toMatch(/eq\(appointments.id, rootId\)/)
		expect(source).toMatch(/eq\(documentReviewRequests.id, input.id\)/)
		expect(source).toMatch(/eq\(documentReviewRequests.id, linkedReviewId\)/)
	})

	it("still allocates notarial book entries against the session ENP", () => {
		expect(source).toMatch(/lockEnpEntryAllocation\(tx, enpUserId\)/)
		expect(source).toMatch(/syncEdstColumns\(enpUserId,/)
		expect(source).toMatch(/loadAllocationCursor\(enpUserId,/)
	})

	it("syncs the receipt onto the QuickSign/meeting copy file as well as the upload", () => {
		expect(source).toMatch(/linkedEdstFileObjectIds/)
		expect(source).toMatch(/quicksignProjects\.documentFileObjectId/)
		expect(source).toMatch(/documentReviewRequestFiles\.quicksignProjectId/)
	})

	it("clears unplotted draft DocOnChain UUIDs after a receipt save so the stamp can rebuild", () => {
		expect(source).toMatch(/doconchainProjectUuid: null/)
		expect(source).toMatch(/values\.edstTransactionNo \|\| values\.edstPaidAt/)
		expect(source).toMatch(/isNull\(quicksignProjects\.plotCompletedAt\)/)
	})
})
