import {
	Injectable,
	Logger,
	type CallHandler,
	type ExecutionContext,
	type NestInterceptor,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { createHash } from "node:crypto"
import type { Request } from "express"
import { tap, type Observable } from "rxjs"

import {
	attachAuditEventToRequest,
	isAuditHandledByOrpc,
	persistAuditEvent,
} from "../audit/audit-event-persistence"
import { recordSecretaryActivity } from "../audit/secretary-activity"
import { AUDIT_EVENT_KEY, type AuditEventConfig } from "../decorators/audit-event.decorator"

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

const ORPC_AUDIT_WRAPPED = Symbol("qlegal.audit.orpcWrapped")

type OrpcProcedureWithHandler = {
	"~orpc"?: {
		handler?: (...args: unknown[]) => unknown
		[ORPC_AUDIT_WRAPPED]?: boolean
	}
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
			return this.interceptSecretaryRest(context, next)
		}
		const req = context.switchToHttp().getRequest<Request>()
		attachAuditEventToRequest(req, meta)
		return next.handle().pipe(
			tap(response => {
				if (isAuditHandledByOrpc(req)) return
				if (this.wrapOrpcHandler(req, meta, response)) return
				this.persistSafely(req, meta, response)
			})
		)
	}

	/**
	 * Secretary logs for plain Nest routes (multipart uploads and other non-oRPC handlers). oRPC
	 * handlers return a procedure here and are logged by the oRPC send-response interceptor.
	 */
	private interceptSecretaryRest(
		context: ExecutionContext,
		next: CallHandler
	): Observable<unknown> {
		if (context.getType() !== "http") return next.handle()
		const req = context.switchToHttp().getRequest<Request | undefined>()
		if (req?.qlegalSessionContext?.role !== "secretary") return next.handle()
		return next.handle().pipe(
			tap(response => {
				if (response && typeof response === "object" && "~orpc" in response) return
				const routePath = (req.route as { path?: string } | undefined)?.path ?? req.originalUrl
				void recordSecretaryActivity(req, 200, response, { restRoutePath: routePath }).catch(
					error => {
						this.logger.warn(`secretary activity insert failed: ${String(error)}`)
					}
				)
			})
		)
	}

	private persistSafely(req: Request, meta: AuditEventConfig, response: unknown): void {
		void persistAuditEvent(req, meta, response).catch(error => {
			this.logger.warn(`audit_events insert failed: ${String(error)}`)
		})
	}

	private wrapOrpcHandler(req: Request, meta: AuditEventConfig, response: unknown): boolean {
		if (!response || typeof response !== "object") return false

		const orpc = (response as OrpcProcedureWithHandler)["~orpc"]
		if (!orpc || typeof orpc.handler !== "function") return false
		if (orpc[ORPC_AUDIT_WRAPPED]) return true

		const originalHandler = orpc.handler
		orpc[ORPC_AUDIT_WRAPPED] = true
		orpc.handler = async (...args: unknown[]) => {
			const result = await originalHandler(...args)
			this.persistSafely(req, meta, result)
			return result
		}
		return true
	}
}
