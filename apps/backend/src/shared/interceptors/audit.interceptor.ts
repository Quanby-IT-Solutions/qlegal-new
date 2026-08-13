import {
	Injectable,
	Logger,
	type CallHandler,
	type ExecutionContext,
	type NestInterceptor,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import type { Request } from "express"
import { tap, type Observable } from "rxjs"

import {
	attachAuditEventToRequest,
	isAuditHandledByOrpc,
	persistAuditEvent,
} from "../audit/audit-event-persistence"
import { AUDIT_EVENT_KEY, type AuditEventConfig } from "../decorators/audit-event.decorator"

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
			return next.handle()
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
