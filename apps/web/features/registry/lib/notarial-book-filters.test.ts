import { describe, expect, it } from "vitest"

import type { RegistryAct } from "./fixtures"
import { compareActsByBookOrder, compareActsByNewest } from "./notarial-book-filters"

function act(
	partial: Pick<RegistryAct, "id" | "registryNo" | "pageNo" | "bookNo" | "executedAt">
): RegistryAct {
	return {
		completionStatus: "completed",
		incompleteReason: null,
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		date: partial.executedAt.slice(0, 10),
		documentTitle: "Doc",
		actType: "acknowledgment",
		fee: 100,
		feeRemarks: null,
		scSync: "synced",
		nrid: "",
		nrn: "",
		entryNumber: null,
		appointmentId: null,
		appointmentPurpose: null,
		purposeOfNotarization: null,
		sessionMode: null,
		signingMode: null,
		notarizationLocation: null,
		principals: [],
		principalEnbSignatures: [],
		ienNotarialAttestations: [],
		partyIdentityEvidence: [],
		witnesses: [],
		location: "",
		documentUrl: "",
		documentFileObjectId: null,
		projectUuid: null,
		documentCode: null,
		documentPassword: null,
		enbAccessRequests: [],
		storageExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
		storageStatus: "active",
		storageDaysRemaining: 90,
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
		...partial,
	} as RegistryAct
}

describe("notarial book sort", () => {
	it("orders by page then doc number within the same month", () => {
		const rows = [
			act({
				id: "a",
				registryNo: "ACT-2026-019",
				pageNo: "19",
				bookNo: "7",
				executedAt: "2026-07-16T10:00:00.000Z",
			}),
			act({
				id: "b",
				registryNo: "ACT-2026-052",
				pageNo: "52",
				bookNo: "6",
				executedAt: "2026-07-16T09:00:00.000Z",
			}),
			act({
				id: "c",
				registryNo: "ACT-2026-025",
				pageNo: "25",
				bookNo: "7",
				executedAt: "2026-07-16T11:00:00.000Z",
			}),
			act({
				id: "d",
				registryNo: "ACT-2026-024",
				pageNo: "24",
				bookNo: "7",
				executedAt: "2026-07-16T12:00:00.000Z",
			}),
		]

		const byBook = [...rows].sort(compareActsByBookOrder).map(r => r.registryNo)
		expect(byBook).toEqual(["ACT-2026-052", "ACT-2026-025", "ACT-2026-024", "ACT-2026-019"])
	})

	it("keeps same-day newest sort stable by page/doc instead of seal milliseconds", () => {
		const rows = [
			act({
				id: "a",
				registryNo: "ACT-2026-020",
				pageNo: "20",
				bookNo: "7",
				executedAt: "2026-07-16T18:00:00.000Z",
			}),
			act({
				id: "b",
				registryNo: "ACT-2026-192",
				pageNo: "21",
				bookNo: "7",
				executedAt: "2026-07-16T08:00:00.000Z",
			}),
			act({
				id: "c",
				registryNo: "ACT-2026-343",
				pageNo: "258",
				bookNo: "7",
				executedAt: "2026-07-15T12:00:00.000Z",
			}),
		]

		const byNewest = [...rows].sort(compareActsByNewest).map(r => r.registryNo)
		expect(byNewest).toEqual(["ACT-2026-192", "ACT-2026-020", "ACT-2026-343"])
	})
})
