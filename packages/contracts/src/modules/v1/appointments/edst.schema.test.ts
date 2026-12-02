import { describe, expect, it } from "vitest"

import {
	BookingQuoteLineItemSchema,
	ConsultationQuoteLineItemSchema,
} from "./appointments.schema.js"
import {
	adjustQuotedFeePhpForEdstAmount,
	defaultEdstCountForNotarialAct,
	EDST_AMOUNT_PHP,
	EDST_COUNT_DEFAULT,
	EDST_COUNT_MAX,
	EDST_REQUIRED_FOR_ACT_MESSAGE,
	edstInclusiveFeePhp,
	feePhpIncludesAttachedEdst,
	legacyEdstFeePhp,
	minEdstCountForNotarialAct,
	normalizeEdstAtcCode,
	normalizeEdstCount,
	notarialActRequiresEdst,
	notarialBookFeePhp,
	edstQuotedAmountPhp,
	persistedEdstQuote,
	quotedFeePhpWithEdstFloor,
	repairBuggyEdstReceiptAmountPhp,
	resolveQuotedFeeAndEdst,
	resolveUpdateEdstStamps,
	seedQuotedFeePhp,
} from "./edst.schema.js"

describe("edstQuotedAmountPhp", () => {
	it("multiplies one shared unit amount by stamp quantity", () => {
		expect(edstQuotedAmountPhp([{ amountPhp: 30 }], 3)).toBe(90)
		expect(edstQuotedAmountPhp([{ amountPhp: "30" }], 1)).toBe(30)
		expect(edstQuotedAmountPhp([{ amountPhp: 30 }], 0)).toBe(0)
	})

	it("sums legacy multi-row stamp amounts without re-multiplying", () => {
		expect(
			edstQuotedAmountPhp(
				[
					{ amountPhp: 30 },
					{ amountPhp: 45 },
				],
				2
			)
		).toBe(75)
	})
})

describe("notarialActRequiresEdst", () => {
	it("requires stamps for acknowledgment and jurat only", () => {
		expect(notarialActRequiresEdst("acknowledgment")).toBe(true)
		expect(notarialActRequiresEdst("jurat")).toBe(true)
		expect(notarialActRequiresEdst("oath_affirmation")).toBe(false)
		expect(notarialActRequiresEdst("copy_certification")).toBe(false)
		expect(notarialActRequiresEdst("signature_witnessing")).toBe(false)
		expect(notarialActRequiresEdst(null)).toBe(false)
	})

	it("defaults and floors stamp counts for those acts", () => {
		expect(defaultEdstCountForNotarialAct("acknowledgment")).toBe(1)
		expect(defaultEdstCountForNotarialAct("jurat")).toBe(1)
		expect(defaultEdstCountForNotarialAct("oath_affirmation")).toBe(EDST_COUNT_DEFAULT)
		expect(minEdstCountForNotarialAct("jurat")).toBe(1)
		expect(minEdstCountForNotarialAct("copy_certification")).toBe(0)
	})
})

describe("normalizeEdstCount", () => {
	it("clamps invalid values to 0", () => {
		expect(normalizeEdstCount(undefined)).toBe(0)
		expect(normalizeEdstCount(Number.NaN)).toBe(0)
		expect(normalizeEdstCount(-3)).toBe(0)
	})

	it("caps at the max stamp count", () => {
		expect(normalizeEdstCount(EDST_COUNT_MAX + 4)).toBe(EDST_COUNT_MAX)
	})
})

describe("quoted notarial fee includes the ENP-entered DST", () => {
	it("seeds the service fee with the entered amount, not ₱30 per stamp", () => {
		expect(seedQuotedFeePhp(1500, 45)).toBe(1545)
		expect(seedQuotedFeePhp(1500, 0)).toBe(1500)
		expect(edstInclusiveFeePhp(45)).toBe(45)
	})

	it("adds or removes the entered amount without using the stamp count", () => {
		expect(adjustQuotedFeePhpForEdstAmount(1500, 0, 80)).toBe(1580)
		expect(adjustQuotedFeePhpForEdstAmount(1580, 80, 120)).toBe(1620)
		expect(adjustQuotedFeePhpForEdstAmount(1620, 120, 0)).toBe(1500)
	})

	it("keeps extra notarial fee the ENP typed on top of DST", () => {
		expect(adjustQuotedFeePhpForEdstAmount(2000, 80, 80)).toBe(2000)
		expect(adjustQuotedFeePhpForEdstAmount(2000, 80, 40)).toBe(1960)
	})

	it("never lets a positive fee drop below the entered DST", () => {
		expect(adjustQuotedFeePhpForEdstAmount(50, 0, 80)).toBe(130)
		expect(adjustQuotedFeePhpForEdstAmount(30, 100, 80)).toBe(80)
		expect(quotedFeePhpWithEdstFloor(50, 80)).toBe(80)
		expect(quotedFeePhpWithEdstFloor(1500, 80)).toBe(1500)
	})

	it("allows an explicit ₱0 fee even when DST stamps are attached", () => {
		expect(quotedFeePhpWithEdstFloor(0, 80)).toBe(0)
		expect(adjustQuotedFeePhpForEdstAmount(0, 0, 80)).toBe(0)
		expect(resolveQuotedFeeAndEdst(0, 3, 80)).toEqual({
			feePhp: 0,
			edstCount: 3,
			edstAmountPhp: 80,
			edstStamps: [],
		})
		expect(notarialBookFeePhp(0, 3, 80)).toBe(0)
	})

	it("keeps a positive fee at least as high as the entered amount", () => {
		expect(resolveQuotedFeeAndEdst(50, 3, 80)).toEqual({
			feePhp: 80,
			edstCount: 3,
			edstAmountPhp: 80,
			edstStamps: [],
		})
	})

	it("sums stamp amounts and keeps an explicit stamp quantity", () => {
		expect(
			resolveQuotedFeeAndEdst(100, 2, 0, [
				{ amountPhp: 30, atcCode: "DS200" },
				{ amountPhp: 45, atcCode: "DS2114" },
			])
		).toEqual({
			feePhp: 100,
			edstCount: 2,
			edstAmountPhp: 75,
			edstStamps: [
				{ amountPhp: 30, atcCode: "DS200" },
				{ amountPhp: 45, atcCode: "DS2114" },
			],
		})
	})

	it("multiplies one shared per-stamp amount by stamp quantity", () => {
		expect(resolveQuotedFeeAndEdst(100, 3, 0, [{ amountPhp: 30, atcCode: "DS114" }])).toEqual({
			feePhp: 100,
			edstCount: 3,
			edstAmountPhp: 90,
			edstStamps: [{ amountPhp: 90, atcCode: "DS114" }],
		})
	})
})

describe("notarialBookFeePhp", () => {
	it("adds the entered DST when the stored fee is the service price only", () => {
		expect(notarialBookFeePhp(500, 1, 80)).toBe(580)
		expect(feePhpIncludesAttachedEdst(500, 80)).toBe(false)
	})

	it("does not double-count DST when the quote already includes the entered amount", () => {
		expect(notarialBookFeePhp(1580, 1, 80)).toBe(1580)
		expect(feePhpIncludesAttachedEdst(1580, 80)).toBe(true)
	})

	it("keeps the ₱30-per-stamp fallback when an older row has no stored amount", () => {
		expect(legacyEdstFeePhp(2)).toBe(60)
		expect(notarialBookFeePhp(500, 1)).toBe(530)
		expect(notarialBookFeePhp(500, 2)).toBe(560)
		expect(notarialBookFeePhp(530, 1)).toBe(530)
		expect(EDST_AMOUNT_PHP).toBe(30)
	})

	it("leaves the fee unchanged when no stamps are attached", () => {
		expect(notarialBookFeePhp(500, 0)).toBe(500)
	})
})

describe("resolveUpdateEdstStamps", () => {
	it("keeps one shared stamp as the document BIR total (does not multiply by count)", () => {
		expect(
			resolveUpdateEdstStamps(
				{
					id: "1",
					fileObjectId: "file-1",
					transactionNo: "25-0000184-0000417",
					paidAt: "2026-08-18T02:31:00.000Z",
					stamps: [{ amountPhp: 90, atcCode: "DS114" }],
				},
				3
			)
		).toEqual([{ amountPhp: 90, atcCode: "DS114" }])
	})

	it("coerces legacy scalar amount/ATC into one stamp", () => {
		expect(
			resolveUpdateEdstStamps(
				{
					id: "1",
					fileObjectId: "file-1",
					transactionNo: "25-0000184-0000417",
					paidAt: "2026-08-18T02:31:00.000Z",
					amountPhp: 90,
					atcCode: "ds114",
				},
				3
			)
		).toEqual([{ amountPhp: 90, atcCode: "DS114" }])
	})

	it("keeps a full stamps array as-is", () => {
		expect(
			resolveUpdateEdstStamps(
				{
					id: "1",
					fileObjectId: "file-1",
					transactionNo: "25-0000184-0000417",
					paidAt: "2026-08-18T02:31:00.000Z",
					stamps: [
						{ amountPhp: 30, atcCode: "DS114" },
						{ amountPhp: 45, atcCode: "DS200" },
					],
				},
				2
			)
		).toEqual([
			{ amountPhp: 30, atcCode: "DS114" },
			{ amountPhp: 45, atcCode: "DS200" },
		])
	})
})

describe("repairBuggyEdstReceiptAmountPhp", () => {
	it("deflates default ₱30/stamp totals that were multiplied by count on save", () => {
		expect(repairBuggyEdstReceiptAmountPhp(270, 3)).toBe(90)
		expect(repairBuggyEdstReceiptAmountPhp(810, 3)).toBe(90)
		expect(repairBuggyEdstReceiptAmountPhp(480, 4)).toBe(120)
	})

	it("leaves a correct document total alone", () => {
		expect(repairBuggyEdstReceiptAmountPhp(90, 3)).toBe(90)
		expect(repairBuggyEdstReceiptAmountPhp(150, 3)).toBe(150)
	})
})

describe("persistedEdstQuote", () => {
	it("stores the entered amount and ATC", () => {
		expect(persistedEdstQuote({ edstCount: 1, edstAmountPhp: 80, edstAtcCode: " ds200 " })).toEqual(
			{
				edstCount: 1,
				edstAmountCentavos: 8000,
				edstAtcCode: "DS200",
				edstStamps: [{ amountCentavos: 8000, atcCode: "DS200" }],
			}
		)
	})

	it("persists one shared BIR amount/ATC while keeping stamp quantity", () => {
		expect(
			persistedEdstQuote({
				edstCount: 2,
				edstStamps: [
					{ amountPhp: 30, atcCode: "DS200" },
					{ amountPhp: 50, atcCode: "DS2114" },
				],
			})
		).toEqual({
			edstCount: 2,
			edstAmountCentavos: 8000,
			edstAtcCode: "DS200",
			edstStamps: [{ amountCentavos: 8000, atcCode: "DS200" }],
		})
	})

	it("persists per-stamp amount × quantity as the document BIR total", () => {
		expect(
			persistedEdstQuote({
				edstCount: 3,
				edstStamps: [{ amountPhp: 30, atcCode: "DS114" }],
			})
		).toEqual({
			edstCount: 3,
			edstAmountCentavos: 9000,
			edstAtcCode: "DS114",
			edstStamps: [{ amountCentavos: 9000, atcCode: "DS114" }],
		})
	})

	it("clears amount and ATC when no stamps are attached", () => {
		expect(persistedEdstQuote({ edstCount: 0, edstAmountPhp: 80, edstAtcCode: "DS200" })).toEqual({
			edstCount: 0,
			edstAmountCentavos: null,
			edstAtcCode: null,
			edstStamps: [],
		})
		expect(normalizeEdstAtcCode("")).toBeNull()
		expect(normalizeEdstAtcCode("DS 200")).toBeNull()
	})
})

describe("BookingQuoteLineItemSchema edst", () => {
	it("does not require eDST for consultation documents", () => {
		const result = ConsultationQuoteLineItemSchema.parse({
			fileObjectId: "file-consultation",
			notarizationType: "jurat",
			feePhp: 500,
		})
		expect(result.edstCount).toBe(0)
	})

	it("rejects pre-signed jurat documents", () => {
		const result = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "jurat",
			feePhp: 500,
			signingMode: "pre_signed",
		})
		expect(result.success).toBe(false)
	})

	it("accepts a zero PHP fee when remarks explain it", () => {
		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 0,
			feeRemarks: "  Paid outside the platform  ",
			edstCount: 1,
			edstAmountPhp: 30,
			edstAtcCode: "DS200",
		})
		expect(result.feePhp).toBe(0)
		expect(result.feeRemarks).toBe("Paid outside the platform")
	})

	it("requires remarks when the fee is ₱0", () => {
		const result = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 0,
			edstCount: 1,
			edstAmountPhp: 30,
			edstAtcCode: "DS200",
		})
		expect(result.success).toBe(false)
	})

	it("requires a rate or reason on a positive fee too", () => {
		const line = {
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 500,
			edstCount: 1,
			edstAmountPhp: 30,
			edstAtcCode: "DS200",
		}
		expect(BookingQuoteLineItemSchema.safeParse(line).success).toBe(false)

		const result = BookingQuoteLineItemSchema.parse({ ...line, feeRemarks: "Standard Rate" })
		expect(result.feeRemarks).toBe("Standard Rate")
	})

	it("requires at least one stamp for acknowledgment and jurat", () => {
		const omitted = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 1500,
			feeRemarks: "Standard Rate",
		})
		expect(omitted.success).toBe(false)
		expect(
			omitted.success
				? null
				: omitted.error.issues.some(issue => issue.message === EDST_REQUIRED_FOR_ACT_MESSAGE)
		).toBe(true)

		const zero = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "jurat",
			feePhp: 1500,
			feeRemarks: "Standard Rate",
			edstCount: 0,
		})
		expect(zero.success).toBe(false)

		const otherAct = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "oath_affirmation",
			feePhp: 1500,
			feeRemarks: "Standard Rate",
		})
		expect(otherAct.edstCount).toBe(0)
	})

	it("requires the ENP amount and ATC when stamps are attached", () => {
		const missing = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 1500,
			feeRemarks: "Standard Rate",
			edstCount: 2,
		})
		expect(missing.success).toBe(false)

		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 1580,
			feeRemarks: "Standard Rate",
			edstCount: 2,
			edstAmountPhp: 80,
			edstAtcCode: "ds200",
		})
		expect(result.edstCount).toBe(2)
		expect(result.edstAmountPhp).toBe(80)
		expect(result.edstAtcCode).toBe("DS200")
	})

	it("accepts pre-signed ENP-only session signers", () => {
		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 30,
			feeRemarks: "Standard Rate",
			signingMode: "pre_signed",
			expectedSessionSignerCount: 1,
			sessionSignerRoles: ["enp"],
			edstCount: 1,
			edstAmountPhp: 30,
			edstAtcCode: "DS200",
		})
		expect(result.sessionSignerRoles).toEqual(["enp"])
	})

	it("rejects live quotes with only ENP", () => {
		const result = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 500,
			signingMode: "live",
			expectedSessionSignerCount: 1,
			sessionSignerRoles: ["enp"],
		})
		expect(result.success).toBe(false)
	})
})
