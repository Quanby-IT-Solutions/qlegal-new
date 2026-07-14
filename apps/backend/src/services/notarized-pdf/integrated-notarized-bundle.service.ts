import { BadRequestException, Injectable } from "@nestjs/common"
import { PDFDocument } from "pdf-lib"

const REVIEW_COPY_WARNING =
	"Integrated bundle is a generated review copy. Keep the original sealed notarized PDF available as the authoritative DocOnChain-signed artifact; verify signature-preservation behavior with real DocOnChain samples before relying on this bundle as the signed original."

export type IntegratedBundleSource = {
	notarizedPdf: Buffer
	certificateOfCompletionPdf: Buffer | null
	notarialCertificatePdf: Buffer | null
	title: string
	actNumber: string | null
	documentCode: string | null
	doconchainProjectUuid: string | null
}

export type IntegratedBundleResult = {
	bytes: Buffer
	filename: string
	mime: "application/pdf"
	warnings: string[]
}

function isPdf(bytes: Buffer | null | undefined): bytes is Buffer {
	return Boolean(bytes?.length && bytes.subarray(0, 4).toString("ascii") === "%PDF")
}

function safeFilenameBase(source: IntegratedBundleSource): string {
	const fallback = source.actNumber?.trim() || "notarized-document"
	const base = (source.title.trim() || fallback)
		.replace(/\.pdf$/i, "")
		.replace(/[^\w.\- ]+/g, "_")
		.trim()
		.slice(0, 120)
	return base || fallback
}

@Injectable()
export class IntegratedNotarizedBundleService {
	async buildBundle(source: IntegratedBundleSource): Promise<IntegratedBundleResult> {
		if (!isPdf(source.notarizedPdf)) {
			throw new BadRequestException("A valid notarized PDF is required to build the bundle.")
		}

		const output = await PDFDocument.create()
		await this.copyPdfPages(output, source.notarizedPdf)

		if (isPdf(source.certificateOfCompletionPdf)) {
			await this.copyPdfPages(output, source.certificateOfCompletionPdf)
		}

		if (isPdf(source.notarialCertificatePdf)) {
			await this.copyPdfPages(output, source.notarialCertificatePdf)
		}

		output.setTitle(`${safeFilenameBase(source)} integrated notarized bundle`)
		output.setSubject("Notarized document, transaction audit trail, and notarial certificate")
		output.setProducer("Quanby Legal")

		const bytes = await output.save({ useObjectStreams: false })
		return {
			bytes: Buffer.from(bytes),
			filename: `${safeFilenameBase(source)}-integrated-notarized-bundle.pdf`,
			mime: "application/pdf",
			warnings: [REVIEW_COPY_WARNING],
		}
	}

	private async copyPdfPages(output: PDFDocument, bytes: Buffer): Promise<void> {
		const input = await PDFDocument.load(bytes, { ignoreEncryption: true })
		const pages = await output.copyPages(input, input.getPageIndices())
		for (const page of pages) output.addPage(page)
	}
}
