import { spawn } from "node:child_process"
import { randomBytes, randomUUID } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { pdfBufferLooksEncrypted, resolveQpdfBinary } from "./decrypt-doconchain-pdf"

/** qpdf exits 3 when it succeeded with warnings. */
const QPDF_OK_EXIT_CODES = new Set([0, 3])

/**
 * Password-protects a qsign package BEFORE it is PAdES-signed (encrypt, then sign).
 *
 * - AES-256 (R6) with `openPassword` as the user/open password. The owner password is 32
 *   random bytes that are never stored, so nobody can lift the restrictions.
 * - Printing allowed (full quality); modifying, form filling, annotating, assembling and
 *   copying text are not.
 * - `--object-streams=disable`: the signing placeholder appends incremental updates and
 *   needs a classic cross-reference table with a `trailer`.
 *
 * Both passwords travel on qpdf's standard input (`@-` reads arguments from stdin), never
 * on the command line, so they do not show up in a process list. Requires qpdf 11 or newer
 * (`--user-password=` syntax). The input must already be sanitized for signing; signing
 * an encrypted file skips that step.
 */
export async function encryptPdfWithOpenPassword(
	pdf: Uint8Array,
	openPassword: string
): Promise<Buffer> {
	const password = openPassword.trim()
	if (!password || /[\r\n]/.test(password)) {
		throw new Error("A single-line open password is required to encrypt the PDF.")
	}
	const qpdf = await resolveQpdfBinary()
	const dir = await mkdtemp(join(tmpdir(), "qlegal-pdf-encrypt-"))
	const inputPath = join(dir, `${randomUUID()}-input.pdf`)
	const outputPath = join(dir, `${randomUUID()}-output.pdf`)
	try {
		await writeFile(inputPath, pdf)
		const args = [
			"--encrypt",
			`--user-password=${password}`,
			`--owner-password=${randomBytes(32).toString("hex")}`,
			"--bits=256",
			"--print=full",
			"--modify=none",
			"--extract=n",
			"--annotate=n",
			"--form=n",
			"--assemble=n",
			"--",
			"--object-streams=disable",
			inputPath,
			outputPath,
		]
		await runQpdfWithStdinArguments(qpdf, args)
		const encrypted = await readFile(outputPath)
		if (
			encrypted.subarray(0, 5).toString("latin1") !== "%PDF-" ||
			!pdfBufferLooksEncrypted(encrypted)
		) {
			throw new Error("qpdf did not produce an encrypted PDF.")
		}
		return encrypted
	} finally {
		await rm(dir, { recursive: true, force: true }).catch(() => undefined)
	}
}

/**
 * Runs qpdf with its arguments on standard input (`@-`), so passwords never appear in the
 * process list. `action` only labels the error ("encrypt", "decrypt").
 */
export function runQpdfWithStdinArguments(
	qpdf: string,
	args: string[],
	action = "encrypt"
): Promise<void> {
	return new Promise((resolve, reject) => {
		const child = spawn(qpdf, ["@-"], { stdio: ["pipe", "ignore", "pipe"], windowsHide: true })
		let stderr = ""
		child.stderr.setEncoding("utf8")
		child.stderr.on("data", (chunk: string) => {
			if (stderr.length < 2000) stderr += chunk
		})
		child.on("error", reject)
		child.on("close", code => {
			if (code !== null && QPDF_OK_EXIT_CODES.has(code)) return resolve()
			// stderr never echoes the arguments, so it carries no password.
			reject(
				new Error(`qpdf failed to ${action} the PDF (exit ${code}): ${stderr.trim().slice(0, 300)}`)
			)
		})
		child.stdin.end(`${args.join("\n")}\n`)
	})
}
