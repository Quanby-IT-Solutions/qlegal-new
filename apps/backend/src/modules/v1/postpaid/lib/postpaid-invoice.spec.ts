import { brandById } from "@/common/brand/brand"

import {
	buildPostpaidInvoiceCsvExport,
	buildPostpaidInvoicePdf,
	type PostpaidInvoicePayload,
} from "./postpaid-invoice"

function sampleInvoice(overrides: Partial<PostpaidInvoicePayload> = {}): PostpaidInvoicePayload {
	return {
		brand: brandById("qlegal"),
		invoiceNumber: "INV-100",
		periodLabel: "September 2026",
		periodMonth: "2026-09",
		status: "issued",
		issuedAt: "2026-10-01T00:00:00.000Z",
		dueAt: "2026-10-16T00:00:00.000Z",
		paidAt: null,
		usageTokens: 4,
		subtotalPhp: 200,
		vatPhp: 24,
		amountPhp: 224,
		amountPaidPhp: 0,
		amountRemainingPhp: 224,
		billToName: "Atty. Cruz",
		billToEmail: "enp@test.ph",
		billToFirm: "Cruz Notary",
		lines: [
			{
				createdAt: "2026-09-15T02:00:00.000Z",
				chargeLabel: "Notarization session",
				appointmentTitle: "Deed of Sale",
				clientName: "Juan Dela Cruz",
				totalTokens: 2,
				coveredByBalanceTokens: 0,
				postpaidTokens: 2,
				postpaidPhp: 100,
			},
			{
				createdAt: "2026-09-20T04:00:00.000Z",
				chargeLabel: "Consultation",
				appointmentTitle: null,
				clientName: null,
				totalTokens: 2,
				coveredByBalanceTokens: 1,
				postpaidTokens: 1,
				postpaidPhp: 50,
			},
		],
		...overrides,
	}
}

describe("postpaid invoice export", () => {
	it("builds a receipt-like CSV with meta, short usage rows, and VAT totals", () => {
		const { filename, csv } = buildPostpaidInvoiceCsvExport(sampleInvoice())
		expect(filename).toBe("qlegal-postpaid-invoice-2026-09.csv")
		expect(csv).toContain("Quanby Legal postpaid Qredit invoice")
		expect(csv).toContain("Seller,Quanby Legal")
		expect(csv).toContain("Support,")
		expect(csv).not.toContain("Product,")
		expect(csv).toContain("Bill to,Atty. Cruz")
		expect(csv).toContain("Firm,Cruz Notary")
		expect(csv).toContain("Invoice #,INV-100")
		expect(csv).toContain("Period,September 2026")
		expect(csv).toContain("Date,Charge,Details,Postpaid Qredits,PHP")
		expect(csv).toContain("Notarization session")
		expect(csv).toContain("Deed of Sale · Juan Dela Cruz")
		expect(csv).not.toContain("Covered by balance")
		expect(csv).toContain("Subtotal,200")
		expect(csv).toContain("VAT (12%),24")
		expect(csv).toContain("TOTAL (4 Qredits),224")
	})

	it("builds a non-empty receipt-style PDF invoice", async () => {
		const { filename, pdfBase64 } = await buildPostpaidInvoicePdf(sampleInvoice())
		expect(filename).toBe("qlegal-postpaid-invoice-2026-09.pdf")
		expect(pdfBase64.length).toBeGreaterThan(100)
		const bytes = Buffer.from(pdfBase64, "base64")
		expect(bytes.subarray(0, 4).toString("ascii")).toBe("%PDF")
		// Receipt chrome + totals make a denser document than the old plain dump.
		expect(bytes.byteLength).toBeGreaterThan(1_500)
	})

	it("falls back cleanly when there are no line items", async () => {
		const invoice = sampleInvoice({
			lines: [],
			usageTokens: 0,
			subtotalPhp: 0,
			vatPhp: 0,
			amountPhp: 0,
		})
		const { csv } = buildPostpaidInvoiceCsvExport(invoice)
		expect(csv).toContain("Invoice #,INV-100")
		const { pdfBase64 } = await buildPostpaidInvoicePdf(invoice)
		expect(Buffer.from(pdfBase64, "base64").subarray(0, 4).toString("ascii")).toBe("%PDF")
	})

	it("keeps approved waived lines at 0 postpaid with a Waived charge note", async () => {
		const invoice = sampleInvoice({
			usageTokens: 1,
			subtotalPhp: 50,
			vatPhp: 6,
			amountPhp: 56,
			amountRemainingPhp: 56,
			lines: [
				{
					createdAt: "2026-09-15T02:00:00.000Z",
					chargeLabel: "Notarization session",
					appointmentTitle: "Deed of Sale",
					clientName: "Juan Dela Cruz",
					totalTokens: 2,
					coveredByBalanceTokens: 0,
					postpaidTokens: 0,
					postpaidPhp: 0,
					waived: true,
				},
				{
					createdAt: "2026-09-20T04:00:00.000Z",
					chargeLabel: "Consultation",
					appointmentTitle: null,
					clientName: null,
					totalTokens: 1,
					coveredByBalanceTokens: 0,
					postpaidTokens: 1,
					postpaidPhp: 50,
				},
			],
		})
		const { csv } = buildPostpaidInvoiceCsvExport(invoice)
		expect(csv).toContain("Notarization session (Waived)")
		expect(csv).toMatch(/Notarization session \(Waived\),Deed of Sale · Juan Dela Cruz,0,0/)
		expect(csv).toContain("TOTAL (1 Qredits),56")

		const { pdfBase64 } = await buildPostpaidInvoicePdf(invoice)
		expect(Buffer.from(pdfBase64, "base64").subarray(0, 4).toString("ascii")).toBe("%PDF")
		expect(pdfBase64.length).toBeGreaterThan(100)
	})
})
