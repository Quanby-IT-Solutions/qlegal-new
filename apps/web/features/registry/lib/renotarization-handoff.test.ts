import { afterEach, describe, expect, it } from "vitest"

import {
	applyPendingNotarialFeeRemarks,
	consumePendingNotarialFeeRemarks,
	createPendingFeeRemarksPrefiller,
	formatRenotarizationFeeRemarks,
	isLockedRenotarizationFeeRemarks,
	PENDING_NOTARIAL_FEE_REMARKS_KEY,
	peekPendingNotarialFeeRemarks,
	setPendingNotarialFeeRemarks,
} from "./renotarization-handoff"

afterEach(() => {
	sessionStorage.removeItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)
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
})
