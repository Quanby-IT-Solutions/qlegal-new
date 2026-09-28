/** RFC 9457 problem body returned by e-Snapped on every error. */
export type EsnappedProblem = {
	type?: string
	title?: string
	status?: number
	detail?: string
	code?: string
	traceId?: string
	errors?: Array<{ field?: string; message?: string }>
}

export class EsnappedApiError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly code: string | null,
		readonly traceId: string | null
	) {
		super(message)
		this.name = "EsnappedApiError"
	}

	/** Worth retrying later (network-ish / server / rate limit), not a request bug. */
	get transient(): boolean {
		return this.status === 0 || this.status === 429 || this.status >= 500
	}
}

export function parseEsnappedProblem(text: string): EsnappedProblem | null {
	if (!text.trim()) return null
	try {
		const parsed = JSON.parse(text) as unknown
		return parsed && typeof parsed === "object" ? (parsed as EsnappedProblem) : null
	} catch {
		return null
	}
}

export function summarizeEsnappedProblem(text: string): string {
	const problem = parseEsnappedProblem(text)
	if (!problem) return text.slice(0, 300) || "empty response"
	const fieldErrors = (problem.errors ?? [])
		.map(e => [e.field, e.message].filter(Boolean).join(": "))
		.filter(Boolean)
	const parts = [problem.code, problem.detail ?? problem.title, ...fieldErrors].filter(Boolean)
	return parts.join(" | ") || text.slice(0, 300)
}
