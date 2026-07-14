import { BadRequestException } from "@nestjs/common"
import { PDFDocument } from "pdf-lib"

import { IntegratedNotarizedBundleService } from "./integrated-notarized-bundle.service"

async function createPdf(pageCount: number): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	for (let i = 0; i < pageCount; i += 1) {
		pdf.addPage([200, 200])
	}
	return Buffer.from(await pdf.save())
}

describe("IntegratedNotarizedBundleService", () => {
	let service: IntegratedNotarizedBundleService

	beforeEach(() => {
		service = new IntegratedNotarizedBundleService()
	})

	it("rejects missing notarized PDF bytes", async () => {
		await expect(
			service.buildBundle({
				notarizedPdf: Buffer.alloc(0),
				certificateOfCompletionPdf: null,
				notarialCertificatePdf: null,
				documentPassword: null,
				title: "Deed of Sale",
				actNumber: "ACT-2026-001",
				documentCode: null,
				doconchainProjectUuid: null,
			})
		).rejects.toBeInstanceOf(BadRequestException)
	})

	it("appends certificate of completion pages when present", async () => {
		const result = await service.buildBundle({
			notarizedPdf: await createPdf(2),
			certificateOfCompletionPdf: await createPdf(1),
			notarialCertificatePdf: null,
			documentPassword: null,
			title: "Deed of Sale",
			actNumber: "ACT-2026-001",
			documentCode: null,
			doconchainProjectUuid: "project-uuid",
		})

		const output = await PDFDocument.load(result.bytes)
		expect(output.getPageCount()).toBe(3)
		expect(result.mime).toBe("application/pdf")
	})

	it("produces a deterministic safe filename", async () => {
		const result = await service.buildBundle({
			notarizedPdf: await createPdf(1),
			certificateOfCompletionPdf: null,
			notarialCertificatePdf: null,
			documentPassword: null,
			title: "SPA: Lot #12.pdf",
			actNumber: "ACT-2026-001",
			documentCode: null,
			doconchainProjectUuid: null,
		})

		expect(result.filename).toBe("SPA_ Lot _12-integrated-notarized-bundle.pdf")
	})

	it("warns that the integrated bundle is a review copy", async () => {
		const result = await service.buildBundle({
			notarizedPdf: await createPdf(1),
			certificateOfCompletionPdf: null,
			notarialCertificatePdf: null,
			documentPassword: null,
			title: "Acknowledgment",
			actNumber: null,
			documentCode: null,
			doconchainProjectUuid: null,
		})

		expect(result.warnings.join(" ")).toContain("review copy")
		expect(result.warnings.join(" ")).toContain("authoritative DocOnChain-signed artifact")
	})

	it("rejects encrypted notarized PDFs when no document password is stored", async () => {
		await expect(
			service.buildBundle({
				notarizedPdf: Buffer.from("%PDF-1.7\n/Encrypt\n"),
				certificateOfCompletionPdf: null,
				notarialCertificatePdf: null,
				documentPassword: null,
				title: "Acknowledgment",
				actNumber: "ACT-2026-001",
				documentCode: null,
				doconchainProjectUuid: "project-uuid",
			})
		).rejects.toThrow("password-protected")
	})

	it("does not auto-decrypt encrypted notarized PDFs unless the route opts in", async () => {
		await expect(
			service.buildBundle({
				notarizedPdf: Buffer.from("%PDF-1.7\n/Encrypt\n"),
				certificateOfCompletionPdf: null,
				notarialCertificatePdf: null,
				documentPassword: "test-pass-12",
				allowPasswordDecrypt: false,
				title: "Acknowledgment",
				actNumber: "ACT-2026-001",
				documentCode: null,
				doconchainProjectUuid: "project-uuid",
			})
		).rejects.toThrow("cannot auto-decrypt")
	})
})
