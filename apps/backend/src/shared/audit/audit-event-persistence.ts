import { randomUUID } from "node:crypto"
import type { Request } from "express"

import { auditEvents } from "@repo/db/schema"

import { db } from "../../common/database/database.client"
import {
	AUDIT_PAYLOAD_MAX_IDS,
	type AuditEventConfig,
	type AuditPayloadField,
} from "../decorators/audit-event.decorator"
import { getAuditActingEnp } from "./audit-acting-enp"

const REQUEST_AUDIT_EVENT = Symbol("qlegal.audit.event")
const REQUEST_AUDIT_HANDLED_BY_ORPC = Symbol("qlegal.audit.handledByOrpc")

type AuditableRequest = Request & {
	[REQUEST_AUDIT_EVENT]?: AuditEventConfig
	[REQUEST_AUDIT_HANDLED_BY_ORPC]?: boolean
}

export function attachAuditEventToRequest(req: Request, meta: AuditEventConfig): void {
	;(req as AuditableRequest)[REQUEST_AUDIT_EVENT] = meta
}

export function getAuditEventFromRequest(req: Request): AuditEventConfig | undefined {
	return (req as AuditableRequest)[REQUEST_AUDIT_EVENT]
}

export function markAuditHandledByOrpc(req: Request): void {
	;(req as AuditableRequest)[REQUEST_AUDIT_HANDLED_BY_ORPC] = true
}

export function isAuditHandledByOrpc(req: Request): boolean {
	return (req as AuditableRequest)[REQUEST_AUDIT_HANDLED_BY_ORPC] === true
}

export async function persistAuditEvent(
	req: Request,
	meta: AuditEventConfig,
	response: unknown
): Promise<void> {
	const q = req.qlegalSessionContext
	const targetId = resolveAuditTargetId(req, meta, response)
	await db.insert(auditEvents).values({
		id: randomUUID(),
		actorUserId: q?.userId ?? null,
		subOrgId: q?.subOrgIds[0] ?? null,
		eventType: meta.eventType,
		targetTable: meta.targetTable ?? null,
		targetId,
		payload: buildAuditPayload(req, meta, response),
	})
}

/**
 * Request path, the actor's role, and the ENP the actor acted for.
 *
 * `actingEnpUserId` is only the id the server resolved and authorised (see
 * `attachAuditActingEnp`), never the raw request body. For an ENP acting on their own book it
 * equals the actor. Routes that never resolve an ENP carry no `actingEnpUserId`.
 */
export function buildAuditPayload(
	req: Request,
	meta: AuditEventConfig,
	response: unknown
): Record<string, unknown> {
	const actingEnpUserId = getAuditActingEnp(req)
	return {
		path: req.originalUrl ?? req.url,
		actorRole: req.qlegalSessionContext?.role ?? null,
		...(actingEnpUserId ? { actingEnpUserId } : {}),
		...resolvePayloadFields(req, meta.payloadFields, response),
	}
}

function resolvePayloadFields(
	req: Request,
	fields: AuditPayloadField[] | undefined,
	response: unknown
): Record<string, unknown> {
	const out: Record<string, unknown> = {}
	for (const field of fields ?? []) {
		const key = field.key.trim()
		if (!key || key === "path" || key === "actorRole" || key === "actingEnpUserId") continue
		const raw = readSourcePath(req, response, field.source)
		switch (field.as ?? "value") {
			case "present":
				out[key] =
					typeof raw === "string" ? raw.trim().length > 0 : raw !== null && raw !== undefined
				break
			case "count":
				out[key] = Array.isArray(raw) ? raw.length : 0
				break
			case "ids":
				out[key] = Array.isArray(raw)
					? raw
							.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 128)
							.slice(0, AUDIT_PAYLOAD_MAX_IDS)
					: []
				break
			default: {
				const value = toTargetIdString(raw)
				if (value) out[key] = value.slice(0, 128)
			}
		}
	}
	return out
}

export function resolveAuditTargetId(
	req: Request,
	meta: AuditEventConfig,
	response: unknown
): string | null {
	const literal = toTargetIdString(meta.targetId)
	if (literal) return literal

	const composite = resolveCompositeTargetId(req, meta, response)
	if (composite) return composite

	const explicit = resolveFirstSource(req, response, meta.targetIdSource)
	if (explicit) return explicit

	return resolveFirstSource(req, response, defaultTargetSources(meta.targetTable))
}

function resolveCompositeTargetId(
	req: Request,
	meta: AuditEventConfig,
	response: unknown
): string | null {
	if (!meta.targetIdParts?.length) return null

	const parts: string[] = []
	for (const part of meta.targetIdParts) {
		const label = part.label.trim()
		const value = resolveFirstSource(req, response, part.source)
		if (!label || !value) return null
		parts.push(label, value)
	}
	return parts.join(":")
}

function resolveFirstSource(
	req: Request,
	response: unknown,
	source: string | string[] | undefined
): string | null {
	const sources = Array.isArray(source) ? source : source ? [source] : []
	for (const path of sources) {
		const value = readSourcePath(req, response, path)
		const targetId = toTargetIdString(value)
		if (targetId) return targetId
	}
	return null
}

function readSourcePath(req: Request, response: unknown, source: string): unknown {
	const path = source.trim()
	if (!path) return undefined

	const segments = path.split(".").filter(Boolean)
	const [root, ...rest] = segments
	if (!root) return undefined

	// Server-resolved facts (never caller-supplied), e.g. `audit.actingEnpUserId`.
	if (root === "audit") return rest[0] === "actingEnpUserId" ? getAuditActingEnp(req) : undefined
	if (root === "param" || root === "params") return readPath(req.params, rest)
	if (root === "body") return readPath(req.body, rest)
	if (root === "query") return readPath(req.query, rest)
	if (root === "response") return readPath(response, rest)

	for (const candidate of [response, req.params, req.body, req.query]) {
		const value = readPath(candidate, segments)
		if (toTargetIdString(value)) return value
	}
	return undefined
}

function readPath(value: unknown, segments: string[]): unknown {
	let current = value
	for (const segment of segments) {
		if (!current || typeof current !== "object") return undefined
		current = (current as Record<string, unknown>)[segment]
	}
	return current
}

function toTargetIdString(value: unknown): string | null {
	if (typeof value === "string") {
		const trimmed = value.trim()
		return trimmed.length > 0 ? trimmed : null
	}
	if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean") {
		return String(value)
	}
	return null
}

function defaultTargetSources(targetTable: string | undefined): string[] {
	const keys = ["id", "targetId", "requestId", "fileObjectId", "paymentIntentId"]
	const tableKey = targetTableIdKey(targetTable)
	if (tableKey && !keys.includes(tableKey)) keys.push(tableKey)

	return [
		...keys.map(key => `params.${key}`),
		...keys.map(key => `response.${key}`),
		...keys.map(key => `body.${key}`),
		...keys.map(key => `query.${key}`),
	]
}

function targetTableIdKey(targetTable: string | undefined): string | null {
	const table = targetTable?.trim()
	if (!table) return null

	const singular =
		table.endsWith("ies") && table.length > 3
			? `${table.slice(0, -3)}y`
			: table.endsWith("s")
				? table.slice(0, -1)
				: table
	const parts = singular.split("_").filter(Boolean)
	if (!parts.length) return null

	const camel = parts
		.map((part, index) => (index === 0 ? part : `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`))
		.join("")
	return `${camel}Id`
}
