import { Module } from "@nestjs/common"
import { APP_INTERCEPTOR } from "@nestjs/core"
import { ORPCModule } from "@orpc/nest"
import type { Request, Response } from "express"

import type { QlegalSessionContext } from "../session/qlegal-session.types"
import { SessionContextService } from "../session/session-context.service"
import { persistAuditedOrpcResponse } from "./orpc-audit.interceptor"
import { buildOrpcContext, OrpcRequestContextInterceptor } from "./orpc-request-context"

declare module "@orpc/nest" {
	interface ORPCGlobalContext {
		request: Request
		response: Response
		qlegal: QlegalSessionContext | null
	}
}

@Module({
	imports: [
		ORPCModule.forRootAsync({
			inject: [SessionContextService],
			useFactory: (sessionContext: SessionContextService) => ({
				sendResponseInterceptors: [persistAuditedOrpcResponse],
				context: (clientContext: object) => buildOrpcContext(clientContext, sessionContext),
			}),
		}),
	],
	providers: [{ provide: APP_INTERCEPTOR, useClass: OrpcRequestContextInterceptor }],
})
export class ORPCCommonModule {}
