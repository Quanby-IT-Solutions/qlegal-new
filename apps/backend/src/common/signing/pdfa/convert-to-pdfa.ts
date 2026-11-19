import { execFile, spawn } from "node:child_process"
import { access, copyFile, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"

import { pdfaIccProfilePath } from "./pdfa-assets"

const execFileAsync = promisify(execFile)

/** A converted upload, or why it was not converted. Conversion never blocks an upload. */
export type PdfaConversion = { ok: true; bytes: Uint8Array } | { ok: false; reason: string }

const DEFAULT_TIMEOUT_MS = 120_000

let resolvedGhostscript: string | null | undefined

/**
 * Ghostscript's command: `GHOSTSCRIPT_PATH` when set, else `gswin64c`/`gs` on PATH, else the
 * newest `C:\Program Files\gs\gs*\bin\gswin64c.exe`. Null when none works. Resolved once per
 * process, so installing Ghostscript takes effect on the next restart.
 */
export async function resolveGhostscriptBinary(): Promise<string | null> {
	if (resolvedGhostscript !== undefined) return resolvedGhostscript

	const fromEnv = process.env.GHOSTSCRIPT_PATH?.trim()
	if (fromEnv) {
		resolvedGhostscript = (await exists(fromEnv)) ? fromEnv : null
		return resolvedGhostscript
	}

	const names = process.platform === "win32" ? ["gswin64c", "gswin32c", "gs"] : ["gs"]
	for (const name of names) {
		try {
			await execFileAsync(name, ["--version"], { windowsHide: true, timeout: 10_000 })
			resolvedGhostscript = name
			return name
		} catch {
			// next candidate
		}
	}

	if (process.platform === "win32") {
		const root = join(process.env.ProgramFiles ?? "C:\\Program Files", "gs")
		try {
			const versions = (await readdir(root)).filter(name => /^gs\d/.test(name)).sort()
			for (const version of versions.reverse()) {
				const candidate = join(root, version, "bin", "gswin64c.exe")
				if (await exists(candidate)) {
					resolvedGhostscript = candidate
					return candidate
				}
			}
		} catch {
			// not installed
		}
	}

	resolvedGhostscript = null
	return null
}

/**
 * Converts a PDF to PDF/A-2b with Ghostscript (QSIGN_SC_PDFA_COPY_ENABLED).
 *
 * Runs inside the seal on the composed, still unsigned package, for the Supreme Court copy only;
 * the user copy and the stored upload are never converted. Ghostscript re-writes the document:
 * it embeds every font (the standard 14 as metric-compatible URW faces) and writes the PDF/A-2
 * structure. `-dAutoRotatePages=/None` keeps each page's `/Rotate` instead of guessing an
 * orientation from the text. Images are not downsampled. `-dPDFACompatibilityPolicy=1` drops what
 * PDF/A forbids and carries on.
 *
 * The OutputIntent comes from a PDFA_def.ps written next to a copy of the bundled sRGB profile,
 * in a temp directory that is the only path Ghostscript (`-dSAFER`) may read.
 *
 * Returns `{ ok: false }` with a reason when Ghostscript is missing, fails or times out; the
 * seal then records the SC copy as failed and still seals the user copy.
 */
export async function convertPdfToPdfA(
	input: Uint8Array,
	options: { timeoutMs?: number } = {}
): Promise<PdfaConversion> {
	const gs = await resolveGhostscriptBinary()
	if (!gs) return { ok: false, reason: "Ghostscript not found (set GHOSTSCRIPT_PATH)" }

	let dir: string | null = null
	try {
		dir = await mkdtemp(join(tmpdir(), "qsign-pdfa-"))
		const slash = (path: string) => path.replace(/\\/g, "/")
		const inputPath = join(dir, "input.pdf")
		const outputPath = join(dir, "output.pdf")
		const iccPath = join(dir, "srgb.icc")
		const definitionPath = join(dir, "PDFA_def.ps")
		await writeFile(inputPath, input)
		await copyFile(pdfaIccProfilePath(), iccPath)
		await writeFile(definitionPath, pdfaDefinition(slash(iccPath)), "latin1")

		await runGhostscript(
			gs,
			[
				"-dPDFA=2",
				"-dPDFACompatibilityPolicy=1",
				"-dBATCH",
				"-dNOPAUSE",
				"-dNOOUTERSAVE",
				"-dQUIET",
				"-dSAFER",
				`--permit-file-read=${slash(dir)}/`,
				"-sDEVICE=pdfwrite",
				"-sColorConversionStrategy=RGB",
				`-sOutputICCProfile=${slash(iccPath)}`,
				"-dAutoRotatePages=/None",
				"-dEmbedAllFonts=true",
				"-dSubsetFonts=true",
				"-dDownsampleColorImages=false",
				"-dDownsampleGrayImages=false",
				"-dDownsampleMonoImages=false",
				`-sOutputFile=${slash(outputPath)}`,
				slash(definitionPath),
				slash(inputPath),
			],
			options.timeoutMs ?? DEFAULT_TIMEOUT_MS
		)

		const output = new Uint8Array(await readFile(outputPath))
		if (output.length < 8 || Buffer.from(output.subarray(0, 5)).toString("latin1") !== "%PDF-") {
			return { ok: false, reason: "Ghostscript produced no PDF" }
		}
		return { ok: true, bytes: output }
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		return { ok: false, reason: message.slice(0, 300) }
	} finally {
		if (dir) await rm(dir, { recursive: true, force: true }).catch(() => undefined)
	}
}

/** Ghostscript's PDF/A definition: the OutputIntent and its ICC profile (from gs lib/PDFA_def.ps). */
function pdfaDefinition(iccPath: string): string {
	const escaped = iccPath.replace(/[\\()]/g, match => `\\${match}`)
	return [
		"%!",
		`/ICCProfile (${escaped}) def`,
		"[/_objdef {icc_PDFA} /type /stream /OBJ pdfmark",
		"[{icc_PDFA} << /N 3 >> /PUT pdfmark",
		"[{icc_PDFA} ICCProfile (r) file /PUT pdfmark",
		"[/_objdef {OutputIntent_PDFA} /type /dict /OBJ pdfmark",
		"[{OutputIntent_PDFA} <<",
		"  /Type /OutputIntent",
		"  /S /GTS_PDFA1",
		"  /DestOutputProfile {icc_PDFA}",
		"  /OutputConditionIdentifier (sRGB IEC61966-2.1)",
		">> /PUT pdfmark",
		"[{Catalog} << /OutputIntents [ {OutputIntent_PDFA} ] >> /PUT pdfmark",
		"",
	].join("\n")
}

function runGhostscript(gs: string, args: string[], timeoutMs: number): Promise<void> {
	return new Promise((resolve, reject) => {
		const child = spawn(gs, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true })
		let stderr = ""
		const timer = setTimeout(() => {
			child.kill()
			reject(new Error(`Ghostscript timed out after ${timeoutMs} ms`))
		}, timeoutMs)
		child.stderr.on("data", (chunk: Buffer) => {
			if (stderr.length < 2000) stderr += chunk.toString("utf8")
		})
		child.on("error", error => {
			clearTimeout(timer)
			reject(error)
		})
		child.on("close", code => {
			clearTimeout(timer)
			if (code === 0) return resolve()
			reject(new Error(`Ghostscript failed (exit ${code}): ${stderr.trim().slice(0, 300)}`))
		})
	})
}

async function exists(path: string): Promise<boolean> {
	try {
		await access(path)
		return true
	} catch {
		return false
	}
}
