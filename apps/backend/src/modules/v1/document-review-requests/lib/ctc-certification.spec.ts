import {
	buildCtcCertificateClause,
	CTC_INTERIM_CLAUSE_TEXT,
} from "@/common/notarial/ctc-certificate"

import {
	assertCtcCertificationAllowed,
	CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE,
	ctcShouldRelease,
	ctcStageAllowsCertification,
} from "./ctc-certification"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

function readerReturning(rows: Array<{ stage: string | null }>) {
	const chain = {
		from: () => chain,
		innerJoin: () => chain,
		where: () => Promise.resolve(rows),
	}
	return { select: jest.fn(() => chain) } as never
}

describe("RON-129 CTC certification", () => {
	it("allows certification only in Paid / Ready for Certification", () => {
		expect(ctcStageAllowsCertification("paid_ready")).toBe(true)
		for (const stage of [
			"received",
			"under_review",
			"approved_awaiting_payment",
			"denied",
			"certified_released",
			null,
		]) {
			expect(ctcStageAllowsCertification(stage)).toBe(false)
		}
	})

	it("refuses to seal a CTC before approval and payment confirmation (backend gate)", async () => {
		await expect(
			assertCtcCertificationAllowed(readerReturning([{ stage: "approved_awaiting_payment" }]), [
				"qs-1",
			])
		).rejects.toThrow(CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE)
		await expect(
			assertCtcCertificationAllowed(readerReturning([{ stage: "under_review" }]), ["qs-1"])
		).rejects.toThrow(CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE)
	})

	it("lets a paid CTC and every non-CTC project seal", async () => {
		await expect(
			assertCtcCertificationAllowed(readerReturning([{ stage: "paid_ready" }]), ["qs-1"])
		).resolves.toBeUndefined()
		await expect(
			assertCtcCertificationAllowed(readerReturning([]), ["qs-1"])
		).resolves.toBeUndefined()
		const reader = readerReturning([])
		await assertCtcCertificationAllowed(reader, [])
		expect((reader as unknown as { select: jest.Mock }).select).not.toHaveBeenCalled()
	})

	it("releases once, only after the seal of a paid CTC", () => {
		expect(ctcShouldRelease({ ctcStage: "paid_ready", notarizationComplete: true })).toBe(true)
		expect(ctcShouldRelease({ ctcStage: "paid_ready", notarizationComplete: false })).toBe(false)
		expect(ctcShouldRelease({ ctcStage: "certified_released", notarizationComplete: true })).toBe(
			false
		)
		expect(
			ctcShouldRelease({ ctcStage: "approved_awaiting_payment", notarizationComplete: true })
		).toBe(false)
	})

	it("prints the interim wording until the official text is supplied, then the official text", () => {
		const details = {
			originalEntryNo: "62-23-11-2026",
			originalNotarizedOn: "November 10, 2026",
			certifiedOn: "November 25, 2026",
			referenceNo: "CTC-20261123-ABCDEF",
		}
		expect(buildCtcCertificateClause(null, details)).toMatch(
			new RegExp(`^${CTC_INTERIM_CLAUSE_TEXT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)
		)
		const official = buildCtcCertificateClause("OFFICIAL WORDING.", details)
		expect(official.startsWith("OFFICIAL WORDING.")).toBe(true)
		expect(official).toContain("Request Reference No.: CTC-20261123-ABCDEF")
	})
})
