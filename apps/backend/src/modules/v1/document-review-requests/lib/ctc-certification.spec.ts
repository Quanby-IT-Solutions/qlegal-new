import {
	buildCtcCertificateClause,
	CTC_INTERIM_CLAUSE_TEXT,
} from "@/common/notarial/ctc-certificate"

import {
	assertCtcCertificationAllowed,
	assertNotCtcSourceCopy,
	CTC_CERTIFY_BEFORE_PAYMENT_MESSAGE,
	CTC_EDST_DETAILS_REQUIRED_MESSAGE,
	CTC_SOURCE_COPY_LOCKED_MESSAGE,
	CTC_SOURCE_COPY_MISMATCH_MESSAGE,
	ctcShouldRelease,
	ctcSourceCopyMatches,
	ctcStageAllowsCertification,
} from "./ctc-certification"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

const PIN = {
	fileObjectId: "copy-1",
	fileSha256: "abc",
	pinnedFileObjectId: "copy-1",
	pinnedSha256: "abc",
}

function readerReturning(
	rows: Array<{
		stage: string | null
		fileObjectId?: string | null
		fileSha256?: string | null
		pinnedFileObjectId?: string | null
		pinnedSha256?: string | null
		edstCount?: number | null
		edstTransactionNo?: string | null
		edstPaidAt?: Date | null
		edstAtcCode?: string | null
	}>
) {
	const chain = {
		from: () => chain,
		innerJoin: () => chain,
		leftJoin: () => chain,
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
			assertCtcCertificationAllowed(readerReturning([{ stage: "paid_ready", ...PIN }]), ["qs-1"])
		).resolves.toBeUndefined()
		await expect(
			assertCtcCertificationAllowed(readerReturning([]), ["qs-1"])
		).resolves.toBeUndefined()
		const reader = readerReturning([])
		await assertCtcCertificationAllowed(reader, [])
		expect((reader as unknown as { select: jest.Mock }).select).not.toHaveBeenCalled()
	})

	it("refuses to seal a paid CTC whose file is not the pinned ENB copy (RON-150)", async () => {
		await expect(
			assertCtcCertificationAllowed(
				readerReturning([{ stage: "paid_ready", ...PIN, fileObjectId: "swapped" }]),
				["qs-1"]
			)
		).rejects.toThrow(CTC_SOURCE_COPY_MISMATCH_MESSAGE)
		await expect(
			assertCtcCertificationAllowed(
				readerReturning([{ stage: "paid_ready", ...PIN, fileSha256: "tampered" }]),
				["qs-1"]
			)
		).rejects.toThrow(CTC_SOURCE_COPY_MISMATCH_MESSAGE)
		await expect(
			assertCtcCertificationAllowed(
				readerReturning([
					{ stage: "paid_ready", ...PIN, pinnedFileObjectId: null, pinnedSha256: null },
				]),
				["qs-1"]
			)
		).rejects.toThrow(CTC_SOURCE_COPY_MISMATCH_MESSAGE)
	})

	it("refuses to seal a CTC quoted with eDST until its BIR eDST details are recorded (RON-223)", async () => {
		const quoted = { stage: "paid_ready", ...PIN, edstCount: 1, edstAtcCode: "DS114" }
		await expect(
			assertCtcCertificationAllowed(readerReturning([quoted]), ["qs-1"])
		).rejects.toThrow(CTC_EDST_DETAILS_REQUIRED_MESSAGE)
		// A partial receipt (no payment date) is still missing.
		await expect(
			assertCtcCertificationAllowed(
				readerReturning([{ ...quoted, edstTransactionNo: "BIR-1", edstPaidAt: null }]),
				["qs-1"]
			)
		).rejects.toThrow(CTC_EDST_DETAILS_REQUIRED_MESSAGE)
		await expect(
			assertCtcCertificationAllowed(
				readerReturning([
					{ ...quoted, edstTransactionNo: "BIR-1", edstPaidAt: new Date("2026-12-01T00:00:00Z") },
				]),
				["qs-1"]
			)
		).resolves.toBeUndefined()
	})

	it("keeps sealing CTCs quoted before eDST was required (no stamps on the file)", async () => {
		await expect(
			assertCtcCertificationAllowed(
				readerReturning([{ stage: "paid_ready", ...PIN, edstCount: 0, edstTransactionNo: null }]),
				["qs-1"]
			)
		).resolves.toBeUndefined()
	})

	it("matches the source copy by id and hash only", () => {
		expect(ctcSourceCopyMatches(PIN)).toBe(true)
		expect(ctcSourceCopyMatches({ ...PIN, fileObjectId: "other" })).toBe(false)
		expect(ctcSourceCopyMatches({ ...PIN, fileSha256: null })).toBe(false)
		expect(ctcSourceCopyMatches({ ...PIN, pinnedSha256: null })).toBe(false)
	})

	it("locks the CTC copy against replace, new version and remove at every stage (RON-150)", () => {
		for (const stage of [
			"received",
			"under_review",
			"approved_awaiting_payment",
			"paid_ready",
			"certified_released",
			"denied",
		]) {
			expect(() => assertNotCtcSourceCopy({ ctcStage: stage })).toThrow(
				CTC_SOURCE_COPY_LOCKED_MESSAGE
			)
		}
		expect(() => assertNotCtcSourceCopy({ ctcStage: null })).not.toThrow()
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
