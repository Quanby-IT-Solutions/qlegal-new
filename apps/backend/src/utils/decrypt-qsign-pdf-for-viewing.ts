import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { pdfBufferLooksEncrypted, resolveQpdfBinary } from "./decrypt-doconchain-pdf"
import { runQpdfWithStdinArguments } from "./encrypt-qsign-pdf"

/**
 * A decrypted, view-only copy of a password-protected qsign package, for the Tier 2
 * verifier viewer. The password travels on qpdf's standard input, never argv, and the
 * temp files are removed straight away.
 *
 * The result is NOT the sealed document: decrypting rewrites the file, so its PAdES
 * signatures no longer validate. Never store it, attach it or offer it as a download;
 * the parties' download keeps serving the original encrypted bytes.
 */
export async function decryptQsignPdfForViewing(
	pdf: Buffer,
	openPassword: string
): Promise<Buffer> {
	if (!pdfBufferLooksEncrypted(pdf)) return pdf
	const password = openPassword.trim()
	if (!password || /[\r\n]/.test(password)) {
		throw new Error("A single-line open password is required to decrypt the PDF.")
	}
	const qpdf = await resolveQpdfBinary()
	const dir = await mkdtemp(join(tmpdir(), "qlegal-pdf-view-"))
	const inputPath = join(dir, `${randomUUID()}-input.pdf`)
	const outputPath = join(dir, `${randomUUID()}-output.pdf`)
	try {
		await writeFile(inputPath, pdf)
		await runQpdfWithStdinArguments(
			qpdf,
			[`--password=${password}`, "--decrypt", inputPath, outputPath],
			"decrypt"
		)
		const decrypted = await readFile(outputPath)
		if (
			decrypted.subarray(0, 5).toString("latin1") !== "%PDF-" ||
			pdfBufferLooksEncrypted(decrypted)
		) {
			throw new Error("qpdf did not produce a decrypted PDF.")
		}
		return decrypted
	} finally {
		await rm(dir, { recursive: true, force: true }).catch(() => undefined)
	}
}
