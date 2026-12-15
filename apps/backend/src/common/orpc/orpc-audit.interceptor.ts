import { Logger } from "@nestjs/common"
import type { ORPCModuleConfig } from "@orpc/nest"
import type { Request } from "express"

import {
	getAuditEventFromRequest,
	markAuditHandledByOrpc,
	persistAuditEvent,
} from "../../shared/audit/audit-event-persistence"
import { recordSecretaryActivity } from "../../shared/audit/secretary-activity"

const orpcAuditLogger = new Logger("OrpcAuditInterceptor")

export const persistAuditedOrpcResponse: NonNullable<
	ORPCModuleConfig["sendResponseInterceptors"]
>[number] = async options => {
	const request = options.request as Request
	const meta = getAuditEventFromRequest(request)
	const standardResponse = options.standardResponse as { status?: number; body?: unknown }
	const status = standardResponse.status ?? 200
	if (request && meta) {
		if (status < 400) {
			markAuditHandledByOrpc(request)
			void persistAuditEvent(request, meta, standardResponse.body).catch(error => {
				orpcAuditLogger.warn(`audit_events insert failed: ${String(error)}`)
			})
		}
	} else if (request?.qlegalSessionContext?.role === "secretary") {
		// Secretary logs: undecorated secretary actions still get one audit row.
		void recordSecretaryActivity(request, status, standardResponse.body).catch(error => {
			orpcAuditLogger.warn(`secretary activity insert failed: ${String(error)}`)
		})
	}
	return options.next()
}
