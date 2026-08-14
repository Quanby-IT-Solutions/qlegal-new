import { SetMetadata } from "@nestjs/common"

export const AUDIT_EVENT_KEY = "qlegal:auditEvent"

export interface AuditCompositeTargetConfig {
	prefix: string
	requestPaths?: string[]
	responsePaths?: string[]
	includeActor?: boolean
}

/** Dot-path(s) into the request/response used to resolve a target id value. */
export type AuditTargetIdSource = string | string[]

export interface AuditTargetIdPart {
	label: string
	source: AuditTargetIdSource
}

export interface AuditEventConfig {
	eventType: string
	targetTable?: string
	/** Dot-path on the handler response for a single target id (overrides `id` / `runId`). */
	targetIdResponsePath?: string
	/** Stable multi-record / multi-field target identity. */
	compositeTarget?: AuditCompositeTargetConfig
	/** Literal target id value, takes precedence over every other resolution strategy. */
	targetId?: string | number | boolean | null
	/** Dot-path(s) checked before the table's default target-id sources. */
	targetIdSource?: AuditTargetIdSource
	/** Builds a `label:value:label:value` composite id from multiple labeled sources. */
	targetIdParts?: AuditTargetIdPart[]
}

export function AuditEvent(config: AuditEventConfig) {
	return SetMetadata(AUDIT_EVENT_KEY, config)
}
