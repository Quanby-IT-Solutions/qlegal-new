import { describe, expect, it } from "vitest"

import {
	copyEligibleQuoteLineFields,
	planQuoteLineAutofill,
	quoteAutofillPlansMatch,
	type QuoteLineAutofillSource,
} from "./quote-line-autofill"

function line(
	fileObjectId: string,
	label: string,
	patch: Partial<QuoteLineAutofillSource> = {}
): QuoteLineAutofillSource {
	return {
		fileObjectId,
		label,
		notarizationType: "acknowledgment",
		feePhp: "130",
		feeRemarks: "",
		documentType: "Contract of Services",
		documentTypeSelection: "Contract of Services",
		enpDocumentTypeId: "type-1",
		signingMode: "live",
		sessionSignerSlots: [
			{ role: "enp", scheduledAt: "2026-11-10T01:00:00.000Z" },
			{ role: "principal", scheduledAt: "2026-11-10T01:00:00.000Z" },
			{ role: "witness", scheduledAt: "2026-11-10T01:00:00.000Z" },
		],
		edstCount: 1,
		edstStamps: [{ amountPhp: "30", atcCode: "DS2114" }],
		documentTypeConfirmed: true,
		signingStatusConfirmed: true,
		partySigningStatuses: [],
		purposeOfNotarization: "company",
		...patch,
	}
}

describe("quote-line-autofill", () => {
	it("returns null for a single document", () => {
		expect(planQuoteLineAutofill([line("a", "A.pdf")])).toBeNull()
	})

	it("copies eligible fields from the first document without overwrite noise when others match", () => {
		const source = line("a", "A.pdf")
		const dest = line("b", "B.pdf")
		const plan = planQuoteLineAutofill([source, dest])
		expect(plan).not.toBeNull()
		expect(plan?.overwrites).toEqual([])
		expect(plan?.nextLines[1]).toMatchObject({
			fileObjectId: "b",
			label: "B.pdf",
			feePhp: "130",
			documentType: "Contract of Services",
			signingMode: "live",
			documentTypeConfirmed: true,
			signingStatusConfirmed: true,
		})
		expect(plan?.nextLines[1]?.sessionSignerSlots).toEqual(source.sessionSignerSlots)
		expect(plan?.nextLines[1]?.sessionSignerSlots).not.toBe(source.sessionSignerSlots)
	})

	it("lists overwrites when destination values differ", () => {
		const plan = planQuoteLineAutofill([
			line("a", "A.pdf", { feePhp: "130", signingMode: "live" }),
			line("b", "B.pdf", { feePhp: "500", signingMode: "pre_signed" }),
		])
		expect(plan?.overwrites.map(row => row.field).sort()).toEqual(["feePhp", "signingMode"])
		expect(plan?.nextLines[1]?.feePhp).toBe("130")
		expect(plan?.nextLines[1]?.signingMode).toBe("live")
	})

	it("keeps identity fields on the destination", () => {
		const source = line("a", "A.pdf")
		const dest = line("b", "B.pdf", { feePhp: "1" })
		const copied = copyEligibleQuoteLineFields(source, dest)
		expect(copied.fileObjectId).toBe("b")
		expect(copied.label).toBe("B.pdf")
		expect(copied.feePhp).toBe("130")
	})

	it("matches preview plans only when source and overwrites stay the same", () => {
		const lines = [
			line("a", "A.pdf", { feePhp: "130" }),
			line("b", "B.pdf", { feePhp: "500" }),
		]
		const preview = planQuoteLineAutofill(lines)!
		expect(quoteAutofillPlansMatch(preview, planQuoteLineAutofill(lines)!)).toBe(true)
		expect(
			quoteAutofillPlansMatch(
				preview,
				planQuoteLineAutofill([
					line("a", "A.pdf", { feePhp: "200" }),
					line("b", "B.pdf", { feePhp: "500" }),
				])!
			)
		).toBe(false)
	})
})
