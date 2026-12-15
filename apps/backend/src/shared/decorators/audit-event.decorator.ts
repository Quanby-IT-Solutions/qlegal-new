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

/**
 * Extra, non-sensitive facts copied into the audit payload. Only ids, counts, flags and short
 * keys belong here: never secrets, free text, or image/signature data.
 * - `value`: a short scalar (default).
 * - `present`: true when the source holds a non-empty value (never stores the value itself).
 * - `count`: length of an array source.
 * - `ids`: an array of strings, capped at {@link AUDIT_PAYLOAD_MAX_IDS}.
 */
export interface AuditPayloadField {
	key: string
	source: string
	as?: "value" | "present" | "count" | "ids"
}

export const AUDIT_PAYLOAD_MAX_IDS = 200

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
	/** Extra ids/counts/flags saved in `audit_events.payload` next to the request path. */
	payloadFields?: AuditPayloadField[]
}

export function AuditEvent(config: AuditEventConfig) {
	return SetMetadata(AUDIT_EVENT_KEY, config)
}
