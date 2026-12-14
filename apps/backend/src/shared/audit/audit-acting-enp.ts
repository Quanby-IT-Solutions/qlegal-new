import type { Request } from "express"

const REQUEST_AUDIT_ACTING_ENP = Symbol("qlegal.audit.actingEnpUserId")

type ActingEnpRequest = Request & { [REQUEST_AUDIT_ACTING_ENP]?: string }

/**
 * Remember, for the audit row of this request, which ENP the caller acted for.
 *
 * Only call this with an id the server has already resolved and authorised (for a secretary,
 * after the coverage check). The audit row must never take `actingEnpUserId` from the request
 * body, because the body is caller-controlled and not yet authorised.
 */
export function attachAuditActingEnp(req: Request | null | undefined, enpUserId: string): void {
	const id = enpUserId.trim()
	if (!req || !id) return
	;(req as ActingEnpRequest)[REQUEST_AUDIT_ACTING_ENP] = id
}

export function getAuditActingEnp(req: Request): string | undefined {
	return (req as ActingEnpRequest)[REQUEST_AUDIT_ACTING_ENP]
}
