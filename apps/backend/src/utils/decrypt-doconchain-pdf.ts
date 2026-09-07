import { execFile } from "node:child_process"
import { randomUUID } from "node:crypto"
import { access, constants, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

let resolvedQpdfBinary: string | undefined

async function pathExists(path: string): Promise<boolean> {
	try {
		await access(path, constants.F_OK)
		return true
	} catch {
		return false
	}
}

/**
 * Resolves the qpdf CLI. Cursor/IDE terminals often keep a stale PATH after
 * install, so we also look under Program Files and honor QPDF_PATH.
 */
export async function resolveQpdfBinary(): Promise<string> {
	if (resolvedQpdfBinary) return resolvedQpdfBinary

	const fromEnv = process.env.QPDF_PATH?.trim() || process.env.QPDF_BIN?.trim()
	if (fromEnv) {
		if (!(await pathExists(fromEnv))) {
			throw new Error(`QPDF_PATH does not point to an existing file: ${fromEnv}`)
		}
		resolvedQpdfBinary = fromEnv
		return fromEnv
	}

	try {
		await execFileAsync("qpdf", ["--version"])
		resolvedQpdfBinary = "qpdf"
		return "qpdf"
	} catch {
		// fall through to common install locations
	}

	const programFilesRoots = [
		process.env.ProgramFiles,
		process.env["ProgramFiles(x86)"],
		"C:\\Program Files",
		"C:\\Program Files (x86)",
	].filter((root): root is string => Boolean(root))

	for (const root of programFilesRoots) {
		let entries: string[]
		try {
			entries = await readdir(root)
		} catch {
			continue
		}
		for (const entry of entries) {
			if (!/^qpdf/i.test(entry)) continue
			const candidate = join(root, entry, "bin", "qpdf.exe")
			if (await pathExists(candidate)) {
				resolvedQpdfBinary = candidate
				return candidate
			}
		}
	}

	throw new Error(
		"qpdf is not installed or not on PATH. Install qpdf (https://github.com/qpdf/qpdf) or set QPDF_PATH to the qpdf executable."
	)
}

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

	const qpdf = await resolveQpdfBinary()
	const dir = await mkdtemp(join(tmpdir(), "qlegal-pdf-decrypt-"))
	const inputPath = join(dir, `${randomUUID()}-input.pdf`)
	const outputPath = join(dir, `${randomUUID()}-output.pdf`)
	try {
		await writeFile(inputPath, pdf)
		await execFileAsync(qpdf, [`--password=${cleanPassword}`, "--decrypt", inputPath, outputPath])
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

/**
 * Password-protects a PDF with qpdf, mirroring what DocOnChain already does server-side
 * for its own sealed PDFs (`document_password`). Adobe Sign and DocuSign have no such
 * feature — confirmed live against Adobe's API (password-shaped fields on agreement
 * creation are silently ignored) — so their combined/final PDFs arrive unencrypted and
 * need this applied on our side before the same `document_password` shown to users
 * means anything for those two providers.
 */
export async function encryptPasswordProtectedPdf(pdf: Buffer, password: string): Promise<Buffer> {
	const cleanPassword = password.trim()
	if (!cleanPassword) {
		throw new Error("Cannot encrypt PDF without a document password.")
	}
	if (pdfBufferLooksEncrypted(pdf)) return pdf

	const qpdf = await resolveQpdfBinary()
	const dir = await mkdtemp(join(tmpdir(), "qlegal-pdf-encrypt-"))
	const inputPath = join(dir, `${randomUUID()}-input.pdf`)
	const outputPath = join(dir, `${randomUUID()}-output.pdf`)
	try {
		await writeFile(inputPath, pdf)
		// Same password for both user and owner — there's no separate "owner" secret to
		// keep private here, and a single password is simplest for the signer to use.
		await execFileAsync(qpdf, [
			`--encrypt`,
			cleanPassword,
			cleanPassword,
			"256",
			"--",
			inputPath,
			outputPath,
		])
		return await readFile(outputPath)
	} finally {
		await rm(dir, { recursive: true, force: true }).catch(() => undefined)
	}
}
