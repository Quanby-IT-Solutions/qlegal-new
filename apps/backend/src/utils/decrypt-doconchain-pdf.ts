import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { recrypt } from "muhammara"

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

	return recryptViaTempFiles(pdf, { password: cleanPassword })
}

/**
 * @deprecated Kept only to ensure old unencrypted-call sites continue to receive original bytes.
 */
export async function passthroughPdf(pdf: Buffer): Promise<Buffer> {
	return pdf
}

/**
 * Password-protects a PDF with muhammara, mirroring what DocOnChain already does
 * server-side for its own sealed PDFs (`document_password`). Adobe Sign and DocuSign
 * have no such feature — confirmed live against Adobe's API (password-shaped fields on
 * agreement creation are silently ignored) — so their combined/final PDFs arrive
 * unencrypted and need this applied on our side before the same `document_password`
 * shown to users means anything for those two providers.
 *
 * Uses muhammara (a native addon with prebuilt binaries fetched at install time, no
 * system package required) rather than shelling out to the qpdf CLI — staging runs on
 * a bare host, not the Docker image that had qpdf installed via apk, so a system-package
 * dependency silently had no effect there.
 */
export async function encryptPasswordProtectedPdf(pdf: Buffer, password: string): Promise<Buffer> {
	const cleanPassword = password.trim()
	if (!cleanPassword) {
		throw new Error("Cannot encrypt PDF without a document password.")
	}
	if (pdfBufferLooksEncrypted(pdf)) return pdf

	// Same password for both user and owner — there's no separate "owner" secret to
	// keep private here, and a single password is simplest for the signer to use.
	return recryptViaTempFiles(pdf, { userPassword: cleanPassword, ownerPassword: cleanPassword })
}

async function recryptViaTempFiles(
	pdf: Buffer,
	options: { password?: string; userPassword?: string; ownerPassword?: string }
): Promise<Buffer> {
	const dir = await mkdtemp(join(tmpdir(), "qlegal-pdf-recrypt-"))
	const inputPath = join(dir, `${randomUUID()}-input.pdf`)
	const outputPath = join(dir, `${randomUUID()}-output.pdf`)
	try {
		await writeFile(inputPath, pdf)
		recrypt(inputPath, outputPath, options)
		return await readFile(outputPath)
	} finally {
		await rm(dir, { recursive: true, force: true }).catch(() => undefined)
	}
}
