import { DOCUMENT_UPLOAD_LIMIT_MAX_MB } from "@repo/contracts"

/**
 * Caps for the PDF work behind signing: how big a file may be, how many pages it may have, and how
 * long a step may run. A file or step over a cap is refused with a friendly message and a stable
 * code, never left to hang a session.
 *
 * Defaults: the size is the platform's largest document upload; the others bound the work so one
 * heavy or malformed file cannot hold a signing lock for long. Each can be raised or lowered with
 * an environment variable. A value that is not a positive whole number is ignored.
 */
export type PdfLimitSettings = {
	/** Largest file, in bytes. `QSIGN_PDF_MAX_BYTES`. */
	maxBytes: number
	/** Most pages in one file. `QSIGN_PDF_MAX_PAGES`. */
	maxPages: number
	/** Longest the repair step may run, in ms. `QSIGN_PDF_SANITIZE_TIMEOUT_MS`. */
	sanitizeMs: number
	/** Longest the seal's PDF work may run inside the signing transaction, in ms. `QSIGN_SEAL_TIMEOUT_MS`. */
	sealMs: number
	/** Longest a ceremony waits for a lock another ceremony holds, in ms. `QSIGN_LOCK_WAIT_MS`. */
	lockWaitMs: number
	/**
	 * Longest the Supreme Court PDF/A copy step may run inside the seal, in ms.
	 * `QSIGN_SC_PDFA_TIMEOUT_MS`. It is also kept inside what is left of `sealMs`.
	 */
	scPdfaMs: number
}

export const PDF_LIMIT_DEFAULTS: PdfLimitSettings = {
	maxBytes: DOCUMENT_UPLOAD_LIMIT_MAX_MB * 1024 * 1024,
	maxPages: 500,
	sanitizeMs: 30_000,
	sealMs: 120_000,
	lockWaitMs: 30_000,
	scPdfaMs: 45_000,
}

function positiveInt(raw: string | undefined, fallback: number): number {
	if (!raw || !/^\d+$/.test(raw.trim())) return fallback
	const value = Number(raw.trim())
	return Number.isSafeInteger(value) && value > 0 ? value : fallback
}

/** Read on every call, so a test or an operator change takes effect without a restart. */
export function pdfLimits(env: NodeJS.ProcessEnv = process.env): PdfLimitSettings {
	return {
		maxBytes: positiveInt(env.QSIGN_PDF_MAX_BYTES, PDF_LIMIT_DEFAULTS.maxBytes),
		maxPages: positiveInt(env.QSIGN_PDF_MAX_PAGES, PDF_LIMIT_DEFAULTS.maxPages),
		sanitizeMs: positiveInt(env.QSIGN_PDF_SANITIZE_TIMEOUT_MS, PDF_LIMIT_DEFAULTS.sanitizeMs),
		sealMs: positiveInt(env.QSIGN_SEAL_TIMEOUT_MS, PDF_LIMIT_DEFAULTS.sealMs),
		lockWaitMs: positiveInt(env.QSIGN_LOCK_WAIT_MS, PDF_LIMIT_DEFAULTS.lockWaitMs),
		scPdfaMs: positiveInt(env.QSIGN_SC_PDFA_TIMEOUT_MS, PDF_LIMIT_DEFAULTS.scPdfaMs),
	}
}

/** The step ran past its cap. The work may still be running; its result is ignored. */
export class StepTimeoutError extends Error {
	constructor(public readonly ms: number) {
		super(`Step timed out after ${ms} ms`)
		this.name = "StepTimeoutError"
	}
}

/**
 * Settle with `work`, or reject with `StepTimeoutError` once `ms` passes. The caller moves on at
 * the cap; the abandoned work's own failure is swallowed so it cannot surface later as an
 * unhandled rejection.
 */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
	let timer: NodeJS.Timeout | undefined
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new StepTimeoutError(ms)), ms)
	})
	work.catch(() => undefined)
	return Promise.race([work, timeout]).finally(() => clearTimeout(timer))
}
