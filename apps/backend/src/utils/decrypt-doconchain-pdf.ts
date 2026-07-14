import { execFile } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

/** True when the PDF declares standard encryption (DocOnChain `document_password`). */
export function pdfBufferLooksEncrypted(bytes: Buffer): boolean {
	if (!bytes.length) return false
	return bytes.includes(Buffer.from("/Encrypt"))
}

/**
 * Decrypts DocOnChain PDFs only for generated review-copy bundles.
 * Do not use this for the authoritative sealed PDF stream — re-saving breaks signatures.
 */
export async function decryptPasswordProtectedPdf(pdf: Buffer, password?: string): Promise<Buffer> {
	if (!pdfBufferLooksEncrypted(pdf)) return pdf

	const cleanPassword = password?.trim()
	if (!cleanPassword) {
		throw new Error("Cannot decrypt password-protected DocOnChain PDF without document password.")
	}

	const dir = await mkdtemp(join(tmpdir(), "qlegal-pdf-decrypt-"))
	const inputPath = join(dir, `${randomUUID()}-input.pdf`)
	const outputPath = join(dir, `${randomUUID()}-output.pdf`)
	try {
		await writeFile(inputPath, pdf)
		await execFileAsync("qpdf", [`--password=${cleanPassword}`, "--decrypt", inputPath, outputPath])
		return await readFile(outputPath)
	} finally {
		await rm(dir, { recursive: true, force: true }).catch(() => undefined)
	}
}

/**
 * @deprecated Kept only to ensure old unencrypted-call sites continue to receive original bytes.
 */
export async function passthroughPdf(pdf: Buffer): Promise<Buffer> {
	return pdf
}
