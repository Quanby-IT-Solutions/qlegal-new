import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common"

import { convertDocxBufferToPdfWithPdfLib } from "./docx-buffer-to-pdf"

/**
 * DOCX → PDF for legal templates and enterprise intake.
 * Uses mammoth + pdf-lib (same approach as browser meeting-document uploads).
 * No LibreOffice install required on developer machines or in Docker images.
 */
@Injectable()
export class DocumentConversionService {
	private readonly log = new Logger(DocumentConversionService.name)

	async convertDocxToPdf(
		docxBuffer: Buffer
	): Promise<{ buffer: Buffer; mimeType: "application/pdf" }> {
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
