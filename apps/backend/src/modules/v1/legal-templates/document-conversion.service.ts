import { Injectable, Logger, Optional, ServiceUnavailableException } from "@nestjs/common"

import { GotenbergService } from "@/modules/v1/files/gotenberg.service"

import { convertDocxBufferToPdfWithPdfLib } from "./docx-buffer-to-pdf"

/**
 * DOCX → PDF for legal templates and enterprise intake.
 *
 * VD-28: uses Gotenberg's LibreOffice route when `GOTENBERG_URL` is set, which keeps the
 * document's layout. Otherwise, or when Gotenberg fails or times out, falls back to
 * mammoth + pdf-lib (same approach as browser meeting-document uploads).
 */
@Injectable()
export class DocumentConversionService {
	private readonly log = new Logger(DocumentConversionService.name)

	constructor(@Optional() private readonly gotenberg?: GotenbergService) {}

	async convertDocxToPdf(
		docxBuffer: Buffer
	): Promise<{ buffer: Buffer; mimeType: "application/pdf" }> {
		if (this.gotenberg?.isEnabled()) {
			try {
				const buffer = await this.gotenberg.convertToPdf(docxBuffer, "document.docx")
				return { buffer, mimeType: "application/pdf" }
			} catch (error) {
				this.gotenberg.logFailure("Gotenberg DOCX→PDF failed, falling back to mammoth", error)
			}
		}
		try {
			return await convertDocxBufferToPdfWithPdfLib(docxBuffer)
		} catch (error) {
			this.log.warn(
				`DOCX→PDF conversion failed: ${error instanceof Error ? error.message : String(error)}`
			)
			throw new ServiceUnavailableException("PDF export is unavailable")
		}
	}
}
