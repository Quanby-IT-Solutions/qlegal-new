import type { Request, Response } from "express"

import type { QlegalSessionContext } from "../session/qlegal-session.types"

declare module "@orpc/nest" {
	interface ORPCGlobalContext {
		request: Request
		response: Response
		qlegal: QlegalSessionContext | null
	}
}

export {}
