import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createReader, recrypt } from "muhammara"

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
 * have no `document_password`-equivalent feature — confirmed live against Adobe's API
 * (password-shaped fields on agreement creation are silently ignored) — so this is
 * applied on our side before the same `document_password` shown to users means
 * anything for those two providers.
 *
 * IMPORTANT: Adobe's own `combinedDocument` bytes already carry a REAL `/Encrypt`
 * dictionary of their own — a post-signature edit-lock with an empty user password and
 * a real Adobe-generated owner password — confirmed live (AESV2, /Filter/Standard).
 * `pdfBufferLooksEncrypted()` can't tell that apart from our own protection, so it must
 * NOT gate this function: bailing on "already looks encrypted" was silently skipping
 * our password entirely for every Adobe-signed document, leaving Adobe's empty-password
 * lock (opens with no prompt) as the only protection. Always recrypt instead, passing
 * an empty source `password` — muhammara re-encrypts cleanly whether the input already
 * carries Adobe's empty-password lock or no encryption at all (both verified live).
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

	// Same password for both user and owner — there's no separate "owner" secret to
	// keep private here, and a single password is simplest for the signer to use.
	return recryptViaTempFiles(pdf, {
		password: "",
		userPassword: cleanPassword,
		ownerPassword: cleanPassword,
	})
}

/**
 * True when `pdf` actually requires `password` to read — i.e. it is genuinely
 * protected with OUR `document_password`, not merely "some `/Encrypt` dictionary is
 * present" (Adobe's own empty-password edit-lock also matches that, see
 * {@link encryptPasswordProtectedPdf}). Used to catch stale cached copies that were
 * never actually re-encrypted with our password.
 */
export async function isPdfOpenableWithPassword(pdf: Buffer, password: string): Promise<boolean> {
	const clean = password.trim()
	if (!clean) return false
	const dir = await mkdtemp(join(tmpdir(), "qlegal-pdf-verify-"))
	const inputPath = join(dir, `${randomUUID()}-input.pdf`)
	try {
		await writeFile(inputPath, pdf)
		const reader = createReader(inputPath, { password: clean })
		return reader.getPagesCount() > 0
	} catch {
		return false
	} finally {
		await rm(dir, { recursive: true, force: true }).catch(() => undefined)
	}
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
