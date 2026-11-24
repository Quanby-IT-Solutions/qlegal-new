import { PDFDocument } from "pdf-lib"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { MeetingPaymentStatus } from "@repo/contracts"

import {
	buildSessionChargesCsv,
	buildSessionChargesExportInput,
	buildSessionChargesReceiptPdf,
	fetchQuotePaymentProof,
	type SessionChargesExportInput,
} from "./export-session-charges"

vi.mock("@/env", () => ({
	env: { NEXT_PUBLIC_API_BASE_URL: "https://api.example.test/" },
}))

const TINY_PNG = Uint8Array.from(
	atob(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
	),
	c => c.charCodeAt(0)
)

function paidExternalStatus(hasProof = true): MeetingPaymentStatus {
	return {
		required: true,
		paid: true,
		status: "succeeded",
		totalFeePhp: 1_000,
		selectedPaymentBrand: "GCash (paid directly to notary)",
		breakdown: {
			notarialFeePhp: 1_000,
			qreditsFeePhp: 0,
			processingFeePhp: 0,
			vatPhp: 0,
			totalPhp: 1_000,
		},
		externalPayment: {
			details: { method: "gcash", accountName: "Juan Dela Cruz", accountNumber: "09171234567" },
			proofStatus: "confirmed",
			referenceNo: "REF-123",
			proofSubmittedAt: "2026-10-13T00:00:00.000Z",
			rejectionReason: null,
			hasProof,
		},
	} as unknown as MeetingPaymentStatus
}

function exportInput(hasProof = true): SessionChargesExportInput {
	const input = buildSessionChargesExportInput(
		"appt-1",
		"Deed of sale",
		[],
		paidExternalStatus(hasProof)
	)
	if (!input) throw new Error("expected a receipt input")
	return input
}

describe("external quote payment receipts", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("carries the reference number and proof source into the export input", () => {
		const input = exportInput()
		expect(input.paymentOption).toBe("GCash (paid directly to notary)")
		expect(input.externalReferenceNo).toBe("REF-123")
		expect(input.proofSource).toEqual({ appointmentId: "appt-1" })
		expect(exportInput(false).proofSource).toBeNull()
	})

	it("adds the reference number to the CSV", () => {
		expect(buildSessionChargesCsv(exportInput())).toContain("Reference no.,REF-123")
	})

	it("lists the original payment and the extra ₱50 checkout", () => {
		const status = {
			...paidExternalStatus(),
			totalFeePhp: 1_050,
			extensionFeePhp: 50,
			breakdown: {
				notarialFeePhp: 1_000,
				qreditsFeePhp: 50,
				processingFeePhp: 0,
				vatPhp: 0,
				totalPhp: 1_050,
			},
			sessionPayments: [
				{
					intentId: "quote-intent",
					amountPhp: 1_000,
					paidAt: "2026-10-13T00:00:00.000Z",
					paymentOption: "GCash",
					referenceNo: "REF-123",
					provider: "external",
					hasProof: true,
					renMeetingExtension: false,
				},
				{
					intentId: "extension-intent",
					amountPhp: 50,
					paidAt: "2026-10-21T00:00:00.000Z",
					paymentOption: "GCash",
					referenceNo: "REF-50",
					provider: "external",
					hasProof: true,
					renMeetingExtension: true,
				},
			],
		} as unknown as MeetingPaymentStatus
		const input = buildSessionChargesExportInput("appt-1", "Deed of sale", [], status)
		if (!input) throw new Error("expected a receipt input")
		const csv = buildSessionChargesCsv(input)
		expect(csv).toContain("Extra meeting time,50")
		expect(csv).toContain("1000,GCash,REF-123")
		expect(csv).toContain("50,GCash,REF-50")
		expect(input.proofSources).toEqual([
			{ appointmentId: "appt-1", intentId: "quote-intent", referenceNo: "REF-123" },
			{ appointmentId: "appt-1", intentId: "extension-intent", referenceNo: "REF-50" },
		])
	})
	it("appends an image proof as an extra PDF page", async () => {
		const input = exportInput()
		const plain = await PDFDocument.load(await buildSessionChargesReceiptPdf(input))
		const withProof = await PDFDocument.load(
			await buildSessionChargesReceiptPdf(input, { bytes: TINY_PNG, mimeType: "image/png" })
		)
		expect(withProof.getPageCount()).toBe(plain.getPageCount() + 1)
	}, 30_000) // pdf-lib embedding is cheap alone and slow when the pre-push suite saturates the machine.

	it("copies every page of a PDF proof", async () => {
		const proofDoc = await PDFDocument.create()
		proofDoc.addPage()
		proofDoc.addPage()
		const proofBytes = await proofDoc.save()

		const input = exportInput()
		const plain = await PDFDocument.load(await buildSessionChargesReceiptPdf(input))
		const withProof = await PDFDocument.load(
			await buildSessionChargesReceiptPdf(input, {
				bytes: proofBytes,
				mimeType: "application/pdf",
			})
		)
		expect(withProof.getPageCount()).toBe(plain.getPageCount() + 2)
	}, 30_000)

	it("fetches the proof bytes from the backend stream with credentials", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(TINY_PNG, {
				status: 200,
				headers: { "content-type": "image/png; charset=binary" },
			})
		)
		vi.stubGlobal("fetch", fetchMock)

		const proof = await fetchQuotePaymentProof("appt-1")

		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.example.test/v1/files/quote-payment-proof/appt-1/content",
			{ credentials: "include" }
		)
		expect(proof.mimeType).toBe("image/png")
		expect(proof.bytes.byteLength).toBe(TINY_PNG.byteLength)
	})
})

describe("consultation session charges", () => {
	it("carries consultation purpose into exports without double-counting document fees", async () => {
		const status = {
			...paidExternalStatus(false),
			totalFeePhp: 200,
			breakdown: {
				notarialFeePhp: 100,
				qreditsFeePhp: 100,
				processingFeePhp: 0,
				vatPhp: 0,
				totalPhp: 200,
			},
		}
		const input = buildSessionChargesExportInput("consultation-1", "Consultation", [], status, {
			isConsultation: true,
		})!
		input.lineItems = [
			{ name: "Contract of Lease", notarialFeePhp: 0 },
			{ name: "A-CONTRACT AFFECTING LAND.pdf", notarialFeePhp: 100 },
		]
		expect(input.isConsultation).toBe(true)
		expect(input.breakdown).toEqual(status.breakdown)
		const csv = buildSessionChargesCsv(input)
		expect(csv).toContain("Document,Consultation fee (PHP)")
		expect(csv).toContain("A-CONTRACT AFFECTING LAND.pdf,100")
		expect(csv).toContain("ENP Consultation Fee,100\nPlatform fee,100\nTotal,200")
		expect(csv).not.toMatch(/notarial|blockchain/i)
		const pdf = await PDFDocument.load(await buildSessionChargesReceiptPdf(input))
		expect(pdf.getPageCount()).toBe(1)
	}, 30_000)
	it("preserves the notarial export label by default", () => {
		expect(buildSessionChargesCsv(exportInput())).toContain("ENP notarial act fee,1000")
	})
	it("labels zero consultation summaries without inventing a fee", () => {
		const input = {
			...exportInput(),
			isConsultation: true,
			breakdown: {
				notarialFeePhp: 0,
				qreditsFeePhp: 0,
				processingFeePhp: 0,
				vatPhp: 0,
				totalPhp: 0,
			},
		}
		const csv = buildSessionChargesCsv(input)
		expect(csv).toContain("ENP Consultation Fee (billing arrangement),0")
		expect(csv).toContain("Total,0")
		expect(csv).not.toMatch(/notarial/i)
	})
})
