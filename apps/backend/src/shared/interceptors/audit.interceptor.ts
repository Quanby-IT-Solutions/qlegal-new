import {
	Injectable,
	Logger,
	type CallHandler,
	type ExecutionContext,
	type NestInterceptor,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { createHash, randomUUID } from "node:crypto"
import type { Request } from "express"
import { tap, type Observable } from "rxjs"

import { auditEvents } from "@repo/db/schema"

import { db } from "../../common/database/database.client"
import {
	AUDIT_EVENT_KEY,
	type AuditEventConfig,
} from "../decorators/audit-event.decorator"

type AuditTargetPayload =
	| {
			kind: "single"
			source: "route-param" | "response"
	  }
	| {
			kind: "composite"
			source: string
			components: Record<string, string | string[]>
			targetIds: string[]
	  }

export type ResolvedAuditTarget = {
	targetId: string | null
	payload: { auditTarget?: AuditTargetPayload }
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function asString(value: unknown): string | null {
	return typeof value === "string" && value.length > 0 ? value : null
}

/** Collect scalar strings at a dotted path; expands through arrays. */
function collectPathValues(root: unknown, path: string): string[] {
	const parts = path.split(".").filter(Boolean)
	if (parts.length === 0) return []

	const out: string[] = []

	const walk = (node: unknown, index: number): void => {
		if (node === undefined || node === null) return
		if (index >= parts.length) {
			const s = asString(node)
			if (s) out.push(s)
			return
		}
		const key = parts[index]!
		if (Array.isArray(node)) {
			for (const item of node) walk(item, index)
			return
		}
		if (!isRecord(node)) return
		walk(node[key], index + 1)
	}

	walk(root, 0)
	return out
}

function uniqueSorted(values: string[]): string[] {
	return [...new Set(values)].toSorted()
}

function compositeTargetId(prefix: string, targetIds: string[]): string {
	const digest = createHash("sha256").update(targetIds.join("\0"), "utf8").digest("hex")
	return `${prefix}:${digest.slice(0, 16)}`
}

function resolveCompositeTarget(
	req: Request,
	meta: AuditEventConfig,
	response: unknown
): ResolvedAuditTarget | null {
	const composite = meta.compositeTarget
	if (!composite) return null

	const components: Record<string, string | string[]> = {}
	const collected: string[] = []

	for (const path of composite.requestPaths ?? []) {
		const values = uniqueSorted(collectPathValues(req.body, path))
		if (values.length === 1) {
			components[`request.${path}`] = values[0]!
			collected.push(values[0]!)
		} else if (values.length > 1) {
			components[`request.${path}`] = values
			collected.push(...values)
		}
	}

	for (const path of composite.responsePaths ?? []) {
		const values = uniqueSorted(collectPathValues(response, path))
		if (values.length === 1) {
			components[`response.${path}`] = values[0]!
			collected.push(values[0]!)
		} else if (values.length > 1) {
			components[`response.${path}`] = values
			collected.push(...values)
		}
	}

	if (composite.includeActor) {
		const actorUserId = asString(req.qlegalSessionContext?.userId)
		if (actorUserId) {
			components.actorUserId = actorUserId
			collected.push(actorUserId)
		}
	}

	const targetIds = uniqueSorted(collected)
	if (targetIds.length === 0) {
		return {
			targetId: null,
			payload: {
				auditTarget: {
					kind: "composite",
					source: composite.prefix,
					components,
					targetIds,
				},
			},
		}
	}

	return {
		targetId: compositeTargetId(composite.prefix, targetIds),
		payload: {
			auditTarget: {
				kind: "composite",
				source: composite.prefix,
				components,
				targetIds,
			},
		},
	}
}

function resolveSingleFromResponse(
	meta: AuditEventConfig,
	response: unknown
): ResolvedAuditTarget | null {
	if (!isRecord(response)) return null

	if (meta.targetIdResponsePath) {
		const values = collectPathValues(response, meta.targetIdResponsePath)
		const targetId = values[0] ?? null
		if (!targetId) return null
		return {
			targetId,
			payload: { auditTarget: { kind: "single", source: "response" } },
		}
	}

	const targetId = asString(response.id) ?? asString(response.runId)
	if (!targetId) return null
	return {
		targetId,
		payload: { auditTarget: { kind: "single", source: "response" } },
	}
}

/**
 * Resolve a stable audit target id from route params, response body, or a
 * composite multi-record convention declared on the audit metadata.
 */
export function resolveAuditTarget(
	req: Request,
	meta: AuditEventConfig,
	response: unknown
): ResolvedAuditTarget {
	const composite = resolveCompositeTarget(req, meta, response)
	if (composite) return composite

	if (meta.targetIdResponsePath) {
		const fromPath = resolveSingleFromResponse(meta, response)
		if (fromPath) return fromPath
	}

	const routeId = asString(req.params?.id)
	if (routeId) {
		return {
			targetId: routeId,
			payload: { auditTarget: { kind: "single", source: "route-param" } },
		}
	}

	const fromResponse = resolveSingleFromResponse(meta, response)
	if (fromResponse) return fromResponse

	return { targetId: null, payload: {} }
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
	private readonly logger = new Logger(AuditInterceptor.name)

	constructor(private readonly reflector: Reflector) {}

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		const meta = this.reflector.get<AuditEventConfig | undefined>(
			AUDIT_EVENT_KEY,
			context.getHandler()
		)
		if (!meta) {
			return next.handle()
		}
		const req = context.switchToHttp().getRequest<Request>()
		return next.handle().pipe(
			tap(data => {
				void this.persist(req, meta, data).catch(error => {
					this.logger.warn(`audit_events insert failed: ${String(error)}`)
				})
			})
		)
	}

	private async persist(
		req: Request,
		meta: AuditEventConfig,
		response: unknown
	): Promise<void> {
		const q = req.qlegalSessionContext
		const resolved = resolveAuditTarget(req, meta, response)
		await db.insert(auditEvents).values({
			id: randomUUID(),
			actorUserId: q?.userId ?? null,
			subOrgId: q?.subOrgIds[0] ?? null,
			eventType: meta.eventType,
			targetTable: meta.targetTable ?? null,
			targetId: resolved.targetId,
			payload: {
				path: req.originalUrl ?? req.url,
				...resolved.payload,
			},
		})
	}
}
