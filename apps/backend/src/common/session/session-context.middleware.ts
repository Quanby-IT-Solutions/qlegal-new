import { Injectable, type NestMiddleware } from "@nestjs/common"
import type { NextFunction, Request, Response } from "express"

import { SessionContextService } from "./session-context.service"

function pathnameFromRequest(req: Request): string {
	return (req.originalUrl ?? req.url ?? "").split("?", 1)[0] ?? ""
}

function isAuthPath(pathname: string): boolean {
	const prefix = pathname.match(/^\/api\/(?:v\d+\/)?auth/)?.[0]
	return prefix !== undefined && (pathname === prefix || pathname.startsWith(`${prefix}/`))
}

/**
 * Runs early for API routes so guards and oRPC share one resolved session context per request.
 */
@Injectable()
export class SessionContextMiddleware implements NestMiddleware {
	constructor(private readonly sessionContext: SessionContextService) {}

	use(req: Request, _res: Response, next: NextFunction): void {
		const pathname = pathnameFromRequest(req)
		if (!pathname.startsWith("/api/") || isAuthPath(pathname)) {
			next()
			return
		}

		void this.sessionContext
			.resolveForRequest(req)
			.then(() => next())
			.catch(next)
	}
}
