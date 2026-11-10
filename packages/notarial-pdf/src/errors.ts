/** Codes a host can match without parsing the message. */
export type NotarialRenderErrorCode = "SEAL_NAME_TOO_LONG" | "SEAL_PAGE_TOO_SMALL"

/** A notarial PDF could not be drawn. Callers should not seal a partial frame. */
export class NotarialRenderError extends Error {
	readonly code?: NotarialRenderErrorCode

	constructor(message: string, options?: ErrorOptions & { code?: NotarialRenderErrorCode }) {
		super(message, options)
		this.name = "NotarialRenderError"
		this.code = options?.code
	}
}
