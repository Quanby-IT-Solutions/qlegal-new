import { Injectable, ServiceUnavailableException } from "@nestjs/common"
import { execFile } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

export type DocumentConversionOptions = {
	libreOfficeBin: string
}

@Injectable()
export class DocumentConversionService {
	constructor(private readonly options: DocumentConversionOptions) {}

	async convertDocxToPdf(
		docxBuffer: Buffer
	): Promise<{ buffer: Buffer; mimeType: "application/pdf" }> {
		const directory = await mkdtemp(join(tmpdir(), "qlegal-docx-"))
		const fileName = randomUUID()
		const docxPath = join(directory, `${fileName}.docx`)
		const pdfPath = join(directory, `${fileName}.pdf`)

		try {
			await writeFile(docxPath, docxBuffer)
			await new Promise<void>((resolve, reject) => {
				execFile(
					this.options.libreOfficeBin,
					["--headless", "--convert-to", "pdf", "--outdir", directory, docxPath],
					{ timeout: 30000 },
					error => (error ? reject(error) : resolve())
				)
			})
			return { buffer: await readFile(pdfPath), mimeType: "application/pdf" }
		} catch {
			throw new ServiceUnavailableException("PDF export is unavailable")
		} finally {
			await rm(directory, { force: true, recursive: true }).catch(() => undefined)
		}
	}
}
