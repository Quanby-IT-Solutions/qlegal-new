import { Injectable, Logger } from "@nestjs/common"

/** Default time one conversion may take before it is abandoned (VD-28). */
export const GOTENBERG_DEFAULT_TIMEOUT_MS = 60_000

/** The health check answers quickly or not at all. */
const HEALTH_TIMEOUT_MS = 3_000

export class GotenbergError extends Error {
	constructor(
		message: string,
		readonly kind: "disabled" | "timeout" | "http" | "network" | "empty"
	) {
		super(message)
		this.name = "GotenbergError"
	}
}

/**
 * Converts documents to PDF with Gotenberg's LibreOffice route (VD-28).
 *
 * Configured by `GOTENBERG_URL` (e.g. `http://127.0.0.1:3702`) and an optional
 * `GOTENBERG_TIMEOUT_MS` (default 60000). Without a URL the service is disabled and callers
 * keep their existing behaviour.
 *
 * The variables are read from `process.env` on each call, as the earlier converter did, so a
 * unit test can import this without loading the validated env module. `env.config.ts`
 * validates both at boot.
 */
@Injectable()
export class GotenbergService {
	private readonly logger = new Logger(GotenbergService.name)

	/** Overridden in tests. */
	fetchFn: typeof fetch = (...args) => fetch(...args)

	private baseUrl(): string | null {
		const raw = process.env["GOTENBERG_URL"]?.trim()
		if (!raw) return null
		return raw.replace(/\/+$/, "")
	}

	timeoutMs(): number {
		const raw = process.env["GOTENBERG_TIMEOUT_MS"]?.trim()
		const parsed = raw ? Number(raw) : NaN
		return Number.isFinite(parsed) && parsed > 0 ? parsed : GOTENBERG_DEFAULT_TIMEOUT_MS
	}

	isEnabled(): boolean {
		return this.baseUrl() !== null
	}

	/** Whether Gotenberg is configured and answers `GET /health` with 2xx in time. */
	async isHealthy(): Promise<boolean> {
		const base = this.baseUrl()
		if (!base) return false
		try {
			const response = await this.fetchFn(`${base}/health`, {
				method: "GET",
				signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
			})
			return response.ok
		} catch {
			return false
		}
	}

	/**
	 * Converts [input] to PDF. [fileName] must carry the real extension: LibreOffice picks
	 * its import filter from it. Throws {@link GotenbergError} on any failure.
	 */
	async convertToPdf(input: Buffer | Uint8Array, fileName: string): Promise<Buffer> {
		const base = this.baseUrl()
		if (!base) throw new GotenbergError("Gotenberg is not configured", "disabled")

		const controller = new AbortController()
		const timer = setTimeout(() => controller.abort(), this.timeoutMs())
		try {
			const form = new FormData()
			form.append("files", new Blob([new Uint8Array(input)]), safeFileName(fileName))
			const response = await this.fetchFn(`${base}/forms/libreoffice/convert`, {
				method: "POST",
				body: form,
				signal: controller.signal,
			})
			if (!response.ok) {
				throw new GotenbergError(`Gotenberg answered ${response.status}`, "http")
			}
			const pdf = Buffer.from(await response.arrayBuffer())
			if (pdf.length === 0) throw new GotenbergError("Gotenberg returned an empty PDF", "empty")
			return pdf
		} catch (error) {
			if (error instanceof GotenbergError) throw error
			if (controller.signal.aborted) {
				throw new GotenbergError(`Gotenberg timed out after ${this.timeoutMs()}ms`, "timeout")
			}
			throw new GotenbergError(
				`Gotenberg could not be reached: ${error instanceof Error ? error.name : "unknown error"}`,
				"network"
			)
		} finally {
			clearTimeout(timer)
		}
	}

	/** Logs a failed conversion. Never logs file contents. */
	logFailure(context: string, error: unknown): void {
		this.logger.warn(`${context}: ${error instanceof Error ? error.message : "unknown error"}`)
	}
}

/** A multipart file name without path separators or quotes. */
function safeFileName(fileName: string): string {
	const base = fileName.split(/[\\/]/).pop() ?? ""
	const cleaned = base.replace(/["\r\n]/g, "_").trim()
	return cleaned || "document"
}
