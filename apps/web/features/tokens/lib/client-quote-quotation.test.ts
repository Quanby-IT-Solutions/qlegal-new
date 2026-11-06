import { describe, expect, it } from "vitest"

import { buildClientQuoteQuotation } from "./client-quote-quotation"

describe("buildClientQuoteQuotation hybrid signer seats", () => {
	it("bills doc1's three seats and does not charge an artificial doc2 witness", () => {
		const model = buildClientQuoteQuotation({
			notarialFeePhp: 1000,
			sessionMode: "hybrid",
			expectedSessionSignerCount: 3,
			sessionSignerRoles: ["enp", "principal", "principal"],
			documentCount: 2,
			files: [
				{
					feePhp: 500,
					signingMode: "live",
					expectedSessionSignerCount: 3,
					sessionSignerRoles: ["enp", "principal", "principal"],
				},
				{
					feePhp: 500,
					signingMode: "live",
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
				},
			],
		})

		expect(model.qreditsConsumed).toBe(3)
		expect(model.signerCountLabel).toContain("3 signers")
		expect(model.qreditLines).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		])
	})

	it("bills a real session witness stored above the per-document lists", () => {
		const model = buildClientQuoteQuotation({
			notarialFeePhp: 1000,
			sessionMode: "hybrid",
			expectedSessionSignerCount: 3,
			sessionSignerRoles: ["enp", "principal", "witness"],
			files: [
				{
					feePhp: 400,
					signingMode: "live",
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
				},
				{
					feePhp: 400,
					signingMode: "live",
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
				},
			],
		})

		expect(model.qreditsConsumed).toBe(3)
		expect(model.qreditLines.some(line => line.label.startsWith("1 Witness"))).toBe(true)
	})

	it("leaves a remote two-signer quote at two Qredits", () => {
		const model = buildClientQuoteQuotation({
			notarialFeePhp: 100,
			sessionMode: "remote",
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
			files: [
				{
					feePhp: 100,
					signingMode: "live",
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
				},
			],
		})

		expect(model.qreditsConsumed).toBe(2)
	})
})
