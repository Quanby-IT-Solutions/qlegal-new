import { Module } from "@nestjs/common"
import { ORPCModule } from "@orpc/nest"
import type { Request, Response } from "express"

import { SessionContextService } from "../session/session-context.service"

@Module({
	imports: [
		ORPCModule.forRootAsync({
			inject: [SessionContextService],
			useFactory: (sessionContext: SessionContextService) => ({
				context: async (clientContext: object) => {
					const ctx = clientContext as { req: Request; res: Response }
					const qlegal = await sessionContext.resolveForRequest(ctx.req)
					return {
						request: ctx.req,
						response: ctx.res,
						qlegal,
					}
				},
			}),
		}),
	],
})
export class ORPCCommonModule {}
