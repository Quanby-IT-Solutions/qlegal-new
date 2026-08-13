import { SetMetadata } from "@nestjs/common"

export const AUDIT_EVENT_KEY = "qlegal:auditEvent"

export interface AuditTargetPart {
	label: string
	source: string
}

export interface AuditEventConfig {
	eventType: string
	targetTable?: string
	/** Literal target id when the route has a known fixed/composite target. */
	targetId?: string
	/** Dot path(s) checked before defaults, e.g. `params.id` or `response.fileObjectId`. */
	targetIdSource?: string | string[]
	/** Labeled composite target parts, joined as `label:value:label:value`. */
	targetIdParts?: AuditTargetPart[]
}

export function AuditEvent(config: AuditEventConfig) {
	return SetMetadata(AUDIT_EVENT_KEY, config)
}
