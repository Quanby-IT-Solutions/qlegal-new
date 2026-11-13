/** Codes a host can match without parsing the message. */
export type NotarialRenderErrorCode =
	| "SEAL_NAME_TOO_LONG"
	| "SEAL_PAGE_TOO_SMALL"
	| "LAYOUT_OVERFLOW"

/** A notarial PDF could not be drawn. Callers should not seal a partial frame. */
export class NotarialRenderError extends Error {
	readonly code?: NotarialRenderErrorCode

	constructor(message: string, options?: ErrorOptions & { code?: NotarialRenderErrorCode }) {
		super(message, options)
		this.name = "NotarialRenderError"
		this.code = options?.code
	}
}

/**
 * A certificate layout would put a box edge past the body ceiling, into the
 * footer. Raised by `layoutV11` for any signer capacity or reserved clause that
 * grows the page too far, so an act that cannot fit is refused at layout time
 * instead of printing over the page frame.
 */
export class CertificateLayoutOverflowError extends NotarialRenderError {
	/** Top-origin edge that crossed the ceiling, in pt. */
	readonly edgeT: number
	readonly limitT: number
	readonly edge: string

	constructor(input: { edge: string; edgeT: number; limitT: number; detail: string }) {
		super(
			`Certificate layout overflow: ${input.edge} would reach ${input.edgeT.toFixed(2)} pt, ` +
				`past the ${input.limitT} pt body ceiling (${input.detail}).`,
			{ code: "LAYOUT_OVERFLOW" }
		)
		this.name = "CertificateLayoutOverflowError"
		this.edge = input.edge
		this.edgeT = input.edgeT
		this.limitT = input.limitT
	}
}
