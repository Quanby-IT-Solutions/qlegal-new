import { describe, expect, it } from "vitest"

import { BookingQuoteLineItemSchema } from "./appointments.schema.js"
import {
	adjustQuotedFeePhpForEdstCount,
	EDST_AMOUNT_PHP,
	EDST_COUNT_MAX,
	edstInclusiveFeePhp,
	feePhpIncludesAttachedEdst,
	normalizeEdstCount,
	notarialBookFeePhp,
	quotedFeePhpWithEdstFloor,
	seedQuotedFeePhp,
} from "./edst.schema.js"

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

describe("quoted notarial fee includes DST", () => {
	it("seeds the service fee with ₱30 per stamp", () => {
		expect(seedQuotedFeePhp(1500, 1)).toBe(1530)
		expect(seedQuotedFeePhp(1500, 3)).toBe(1590)
		expect(seedQuotedFeePhp(0, 3)).toBe(90)
	})

	it("adds ₱30 to the fee when more stamps are selected", () => {
		expect(adjustQuotedFeePhpForEdstCount(1530, 1, 3)).toBe(1590)
		expect(adjustQuotedFeePhpForEdstCount(90, 3, 1)).toBe(30)
	})

	it("keeps extra notarial fee the ENP typed on top of DST", () => {
		expect(adjustQuotedFeePhpForEdstCount(2000, 3, 3)).toBe(2000)
		expect(adjustQuotedFeePhpForEdstCount(2000, 3, 1)).toBe(1940)
	})

	it("never lets the fee drop below the DST for the selected stamps", () => {
		expect(adjustQuotedFeePhpForEdstCount(0, 1, 3)).toBe(90)
		expect(quotedFeePhpWithEdstFloor(50, 3)).toBe(90)
		expect(quotedFeePhpWithEdstFloor(1500, 3)).toBe(1500)
		expect(edstInclusiveFeePhp(3)).toBe(90)
	})
})

describe("notarialBookFeePhp", () => {
	it("adds DST when the stored fee is the service price only", () => {
		expect(notarialBookFeePhp(500, 1)).toBe(530)
		expect(notarialBookFeePhp(500, 2)).toBe(560)
		expect(feePhpIncludesAttachedEdst(500, 1)).toBe(false)
	})

	it("does not double-count DST when the quote already seeded service + stamp", () => {
		expect(notarialBookFeePhp(530, 1)).toBe(530)
		expect(notarialBookFeePhp(1590, 3)).toBe(1590)
		expect(feePhpIncludesAttachedEdst(530, 1)).toBe(true)
	})

	it("leaves the fee unchanged when no stamps are attached", () => {
		expect(notarialBookFeePhp(500, 0)).toBe(500)
	})
})

describe("BookingQuoteLineItemSchema edstCount", () => {
	it("defaults omitted stamp count to 0", () => {
		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 1500,
		})
		expect(result.edstCount).toBe(0)
	})

	it("accepts an ENP-chosen stamp count", () => {
		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 1500,
			edstCount: 2,
		})
		expect(result.edstCount).toBe(2)
		expect(result.edstCount * EDST_AMOUNT_PHP).toBe(60)
	})

	it("accepts pre-signed ENP-only session signers", () => {
		const result = BookingQuoteLineItemSchema.parse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 30,
			signingMode: "pre_signed",
			expectedSessionSignerCount: 1,
			sessionSignerRoles: ["enp"],
		})
		expect(result.sessionSignerRoles).toEqual(["enp"])
	})

	it("rejects live quotes with only ENP", () => {
		const result = BookingQuoteLineItemSchema.safeParse({
			fileObjectId: "file-1",
			notarizationType: "acknowledgment",
			feePhp: 1500,
			signingMode: "live",
			expectedSessionSignerCount: 1,
			sessionSignerRoles: ["enp"],
		})
		expect(result.success).toBe(false)
	})
})
