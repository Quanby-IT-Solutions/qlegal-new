import { Module } from "@nestjs/common"
import { ORPCModule } from "@orpc/nest"
// **The `zod4` entry point, not the package root** (`WN-224`). `@orpc/zod` ships one build
// per Zod major and the root is the Zod 3 one; this workspace is on Zod 4, whose schemas
// store their shape somewhere the Zod 3 plugin does not look. Importing the root registers
// a plugin that inspects every request and coerces nothing — no error, no warning, and the
// 400s continue exactly as before.
//
// The Zod 4 build still marks it `experimental_`, which is why it is aliased here: the
// alias is the one line to change when it is renamed, and the coercion it performs — query
// text to the declared type — is the ordinary behaviour every typed GET input assumes.
import { experimental_ZodSmartCoercionPlugin as ZodSmartCoercionPlugin } from "@orpc/zod/zod4"
import type { Request, Response } from "express"

import type { QlegalSessionContext } from "../session/qlegal-session.types"
import { SessionContextService } from "../session/session-context.service"
import { persistAuditedOrpcResponse } from "./orpc-audit.interceptor"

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
				// **A GET carries its input as text, and the contracts are typed** (`WN-224`).
				//
				// `GET /sessions/meetings/{id}/documents/{id}/signers` takes
				// `awaitDoconchainSync: z.boolean()`, so the client sent `?awaitDoconchainSync=true`
				// and the server saw the *string* `"true"`, failed input validation and answered
				// 400 — before any handler, which is why the endpoint's own logging never showed
				// the call. In the meeting UI that query is what tells the card plotting is done,
				// so `Plot Signature Fields` stayed on screen through every reload, every replot
				// and a correct database. A failed query and a pending one are the same
				// `undefined` to a component, so nothing said why.
				//
				// The plugin coerces query and path text to what the schema declares — booleans,
				// numbers, dates — for every route at once. Fixing the one schema would have left
				// every other typed GET input holding the same loaded gun.
				plugins: [new ZodSmartCoercionPlugin()],
				sendResponseInterceptors: [persistAuditedOrpcResponse],
				context: async (clientContext: object) => {
					const ctx = clientContext as Partial<{
						req: Request
						res: Response
						request: Request
						response: Response
					}>
					const request = ctx.request ?? ctx.req
					const response = ctx.response ?? ctx.res
					const qlegal = request ? await sessionContext.resolveForRequest(request) : null
					return {
						request: request as Request,
						response: response as Response,
						qlegal,
					}
				},
			}),
		}),
	],
})
export class ORPCCommonModule {}
