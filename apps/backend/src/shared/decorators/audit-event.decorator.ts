import { SetMetadata } from "@nestjs/common"

export const AUDIT_EVENT_KEY = "qlegal:auditEvent"

export interface AuditCompositeTargetConfig {
	prefix: string
	requestPaths?: string[]
	responsePaths?: string[]
	includeActor?: boolean
}

export interface AuditEventConfig {
	eventType: string
	targetTable?: string
	/** Dot-path on the handler response for a single target id (overrides `id` / `runId`). */
	targetIdResponsePath?: string
	/** Stable multi-record / multi-field target identity. */
	compositeTarget?: AuditCompositeTargetConfig
}

export function AuditEvent(config: AuditEventConfig) {
	return SetMetadata(AUDIT_EVENT_KEY, config)
}
