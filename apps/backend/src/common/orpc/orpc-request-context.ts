import {
	Injectable,
	type CallHandler,
	type ExecutionContext,
	type NestInterceptor,
} from "@nestjs/common"
import { AsyncLocalStorage } from "node:async_hooks"
import type { Request, Response } from "express"
import { Observable } from "rxjs"

import type { QlegalSessionContext } from "../session/qlegal-session.types"

/**
 * The oRPC context factory (see orpc.module.ts) is called by @orpc/nest with an empty client
 * context, so on a live server it never receives the HTTP request. Without the request there is
 * no session role (qlegal stays null), which made every secretary fall through to the "Notary
 * (ENP) access required" check on the registry routes.
 *
 * This interceptor runs outermost (global) and keeps the real Express request/response in
 * AsyncLocalStorage for the whole handling of the request, including the oRPC handler that runs
 * later in the same async chain, so the factory can read them.
 */
type OrpcRequestStore = { request: Request; response: Response }

const storage = new AsyncLocalStorage<OrpcRequestStore>()

export function getOrpcRequestStore(): OrpcRequestStore | undefined {
	return storage.getStore()
}

@Injectable()
export class OrpcRequestContextInterceptor implements NestInterceptor {
	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		if (context.getType() !== "http") return next.handle()
		const http = context.switchToHttp()
		const store: OrpcRequestStore = {
			request: http.getRequest<Request>(),
			response: http.getResponse<Response>(),
		}
		// The handler runs when the returned observable is subscribed, so subscribe inside run().
		return new Observable(subscriber =>
			storage.run(store, () => {
				const subscription = next.handle().subscribe(subscriber)
				return () => subscription.unsubscribe()
			})
		)
	}
}

type SessionResolver = { resolveForRequest(req: Request): Promise<QlegalSessionContext | null> }

/** Builds the oRPC handler context: the request, the response and the resolved session role. */
export async function buildOrpcContext(clientContext: unknown, sessions: SessionResolver) {
	const ctx = (clientContext ?? {}) as Partial<{
		req: Request
		res: Response
		request: Request
		response: Response
	}>
	const stored = getOrpcRequestStore()
	const request = ctx.request ?? ctx.req ?? stored?.request
	const response = ctx.response ?? ctx.res ?? stored?.response
	const qlegal = request ? await sessions.resolveForRequest(request) : null
	return {
		request: request as Request,
		response: response as Response,
		qlegal,
	}
}
