import { afterEach, describe, expect, it } from "vitest"

import { displayEntryNumber, type RegistryAct } from "./fixtures"
import {
	applyPendingNotarialFeeRemarks,
	buildRenotarizationHandoffPayload,
	cancelledSiblingActsForRenotarization,
	consumePendingNotarialFeeRemarks,
	consumePendingRenotarizationFeeRemarksByFile,
	consumePendingRenotarizationHandoff,
	createPendingFeeRemarksPrefiller,
	formatRenotarizationFeeRemarks,
	isLockedRenotarizationFeeRemarks,
	PENDING_NOTARIAL_FEE_REMARKS_KEY,
	PENDING_RENOTARIZATION_FEE_REMARKS_BY_FILE_KEY,
	PENDING_RENOTARIZATION_HANDOFF_KEY,
	peekPendingNotarialFeeRemarks,
	setPendingNotarialFeeRemarks,
	setPendingRenotarizationFeeRemarksByFile,
	setPendingRenotarizationHandoff,
} from "./renotarization-handoff"

function cancelledAct(overrides: Partial<RegistryAct> = {}): RegistryAct {
	return {
		id: "act-cancelled",
		registryNo: "ACT-2026-202",
		entryNumber: "202-136-11-2026",
		completionStatus: "incomplete",
		incompleteReason: "Client cancelled",
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		executedAt: "2026-11-17T02:00:00.000Z",
		date: "2026-11-17",
		documentTitle: "SPA_With_Witness.pdf",
		actType: "acknowledgment",
		fee: 300,
		feeRemarks: null,
		scSync: "not_started",
		nrid: "—",
		nrn: "—",
		bookNo: "11",
		pageNo: "136",
		appointmentId: "apt_1",
		appointmentStatus: "cancelled",
		appointmentCancelReason: "Client cancelled",
		appointmentPurpose: null,
		purposeOfNotarization: null,
		sessionMode: "remote",
		signingMode: null,
		notarizationLocation: null,
		principals: [{ name: "Client", role: "principal" }],
		principalEnbSignatures: [],
		ienNotarialAttestations: [],
		partyIdentityEvidence: [],
		witnesses: [],
		location: "",
		documentUrl: "",
		documentFileObjectId: "file_source",
		projectUuid: null,
		documentCode: null,
		documentPassword: null,
		enbAccessRequests: [],
		storageExpiresAt: null,
		storageStatus: "active",
		storageDaysRemaining: null,
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
		...overrides,
	}
}

afterEach(() => {
	sessionStorage.removeItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)
	sessionStorage.removeItem(PENDING_RENOTARIZATION_HANDOFF_KEY)
	sessionStorage.removeItem(PENDING_RENOTARIZATION_FEE_REMARKS_BY_FILE_KEY)
})

describe("formatRenotarizationFeeRemarks", () => {
	it("builds the ENB renotarization remark with the entry number", () => {
		expect(formatRenotarizationFeeRemarks("202-136-11-2026")).toBe(
			"Re-notarization for entry number 202-136-11-2026"
		)
	})

	it("trims the entry number", () => {
		expect(formatRenotarizationFeeRemarks("  202-136-11-2026  ")).toBe(
			"Re-notarization for entry number 202-136-11-2026"
		)
	})
})

describe("isLockedRenotarizationFeeRemarks", () => {
	it("locks formatted renotarization remarks", () => {
		expect(
			isLockedRenotarizationFeeRemarks("Re-notarization for entry number 202-136-11-2026")
		).toBe(true)
	})

	it("rejects empty, preset, or incomplete prefixes", () => {
		expect(isLockedRenotarizationFeeRemarks("")).toBe(false)
		expect(isLockedRenotarizationFeeRemarks("Standard Rate")).toBe(false)
		expect(isLockedRenotarizationFeeRemarks("Re-notarization for entry number ")).toBe(false)
		expect(
			isLockedRenotarizationFeeRemarks("Re-notarization with entry number 202-136-11-2026")
		).toBe(false)
	})
})

describe("cancelledSiblingActsForRenotarization", () => {
	it("returns all cancelled acts that share appointmentId", () => {
		const a = cancelledAct({
			id: "a55",
			registryNo: "ACT-2026-055",
			pageNo: "155",
			documentFileObjectId: "f55",
			appointmentId: "apt_multi",
		})
		const b = cancelledAct({
			id: "a54",
			registryNo: "ACT-2026-054",
			pageNo: "154",
			documentFileObjectId: "f54",
			appointmentId: "apt_multi",
		})
		const c = cancelledAct({
			id: "a53",
			registryNo: "ACT-2026-053",
			pageNo: "153",
			documentFileObjectId: "f53",
			appointmentId: "apt_multi",
		})
		const unrelated = cancelledAct({
			id: "other",
			registryNo: "ACT-2026-099",
			appointmentId: "apt_other",
		})
		const active = cancelledAct({
			id: "active",
			registryNo: "ACT-2026-052",
			appointmentId: "apt_multi",
			appointmentStatus: "confirmed",
			completionStatus: "completed",
		})

		const siblings = cancelledSiblingActsForRenotarization(b, [unrelated, a, active, c, b])
		expect(siblings.map(act => act.id)).toEqual(["a53", "a54", "a55"])
	})

	it("falls back to the open act when appointmentId is missing", () => {
		const act = cancelledAct({ id: "solo", appointmentId: null })
		expect(cancelledSiblingActsForRenotarization(act, [act, cancelledAct()])).toEqual([act])
	})
})

describe("pending notarial fee remarks handoff", () => {
	it("stores, peeks, and consumes once", () => {
		setPendingNotarialFeeRemarks("Re-notarization for entry number 202-136-11-2026")
		expect(peekPendingNotarialFeeRemarks()).toBe(
			"Re-notarization for entry number 202-136-11-2026"
		)
		expect(consumePendingNotarialFeeRemarks()).toBe(
			"Re-notarization for entry number 202-136-11-2026"
		)
		expect(peekPendingNotarialFeeRemarks()).toBeNull()
		expect(consumePendingNotarialFeeRemarks()).toBeNull()
	})

	it("ignores blank remarks", () => {
		setPendingNotarialFeeRemarks("   ")
		expect(peekPendingNotarialFeeRemarks()).toBeNull()
	})

	it("applyPendingNotarialFeeRemarks keeps existing remarks", () => {
		setPendingNotarialFeeRemarks("Re-notarization for entry number 1-1-1-2026")
		expect(applyPendingNotarialFeeRemarks("Standard Rate")).toBe("Standard Rate")
		expect(peekPendingNotarialFeeRemarks()).toBe("Re-notarization for entry number 1-1-1-2026")
	})

	it("applyPendingNotarialFeeRemarks consumes when empty", () => {
		setPendingNotarialFeeRemarks("Re-notarization for entry number 1-1-1-2026")
		expect(applyPendingNotarialFeeRemarks("")).toBe(
			"Re-notarization for entry number 1-1-1-2026"
		)
		expect(peekPendingNotarialFeeRemarks()).toBeNull()
	})

	it("createPendingFeeRemarksPrefiller reuses one consume across empty lines", () => {
		setPendingNotarialFeeRemarks("Re-notarization for entry number 202-136-11-2026")
		const seed = createPendingFeeRemarksPrefiller()
		expect(seed("")).toBe("Re-notarization for entry number 202-136-11-2026")
		expect(seed(null)).toBe("Re-notarization for entry number 202-136-11-2026")
		expect(seed("Standard Rate")).toBe("Standard Rate")
		expect(peekPendingNotarialFeeRemarks()).toBeNull()
	})

	it("createPendingFeeRemarksPrefiller applies per-file remarks when present", () => {
		setPendingNotarialFeeRemarks("Re-notarization for entry number FALLBACK")
		setPendingRenotarizationFeeRemarksByFile({
			"file-a": "Re-notarization for entry number 53",
			"file-b": "Re-notarization for entry number 54",
		})
		const seed = createPendingFeeRemarksPrefiller()
		expect(seed("", "file-a")).toBe("Re-notarization for entry number 53")
		expect(seed("", "file-b")).toBe("Re-notarization for entry number 54")
		expect(seed("", "file-unknown")).toBe("Re-notarization for entry number FALLBACK")
		expect(consumePendingRenotarizationFeeRemarksByFile()).toBeNull()
	})
})

describe("pending renotarization multi-doc handoff", () => {
	it("stores siblings and consumes once", () => {
		const source = cancelledAct({
			id: "a54",
			registryNo: "ACT-2026-054",
			pageNo: "154",
			documentFileObjectId: "f54",
			documentTitle: "Doc B.pdf",
		})
		const siblings = [
			cancelledAct({
				id: "a53",
				registryNo: "ACT-2026-053",
				pageNo: "153",
				documentFileObjectId: "f53",
				documentTitle: "Doc A.pdf",
			}),
			source,
			cancelledAct({
				id: "a55",
				registryNo: "ACT-2026-055",
				pageNo: "155",
				documentFileObjectId: "f55",
				documentTitle: "Doc C.pdf",
			}),
		]
		const entry53 = displayEntryNumber(siblings[0]!)
		const entry54 = displayEntryNumber(source)
		const entry55 = displayEntryNumber(siblings[2]!)
		setPendingRenotarizationHandoff(buildRenotarizationHandoffPayload(source, siblings))

		expect(peekPendingNotarialFeeRemarks()).toBe(formatRenotarizationFeeRemarks(entry54))

		const handoff = consumePendingRenotarizationHandoff()
		expect(handoff).toEqual({
			appointmentId: "apt_1",
			sourceActId: "a54",
			siblings: [
				{
					actId: "a53",
					entryNumber: entry53,
					documentFileObjectId: "f53",
					documentTitle: "Doc A.pdf",
					feeRemarks: formatRenotarizationFeeRemarks(entry53),
				},
				{
					actId: "a54",
					entryNumber: entry54,
					documentFileObjectId: "f54",
					documentTitle: "Doc B.pdf",
					feeRemarks: formatRenotarizationFeeRemarks(entry54),
				},
				{
					actId: "a55",
					entryNumber: entry55,
					documentFileObjectId: "f55",
					documentTitle: "Doc C.pdf",
					feeRemarks: formatRenotarizationFeeRemarks(entry55),
				},
			],
		})
		expect(consumePendingRenotarizationHandoff()).toBeNull()
	})
})
