import type { CallHandler, ExecutionContext } from "@nestjs/common"
import type { Request } from "express"
import { lastValueFrom, mergeMap, of } from "rxjs"

import {
	buildOrpcContext,
	getOrpcRequestStore,
	OrpcRequestContextInterceptor,
} from "./orpc-request-context"

const httpContext = (request: unknown): ExecutionContext =>
	({
		getType: () => "http",
		switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({ res: true }) }),
	}) as unknown as ExecutionContext

const sessions = (role: string) => ({
	resolveForRequest: jest.fn(async (req: Request) => ({
		userId: (req as unknown as { id: string }).id,
		role,
	})),
})

describe("OrpcRequestContextInterceptor + buildOrpcContext", () => {
	const interceptor = new OrpcRequestContextInterceptor()

	it("gives the later async oRPC handler the real request and session role", async () => {
		const request = { id: "sec-1" }
		const seen = await lastValueFrom(
			interceptor.intercept(httpContext(request), {
				// The handler runs later, after awaits, like @orpc/nest's mergeMap(async ...).
				handle: () =>
					of(null).pipe(
						mergeMap(async () => {
							await new Promise(resolve => setTimeout(resolve, 5))
							return buildOrpcContext({}, sessions("secretary") as never)
						})
					),
			} as CallHandler)
		)
		expect((seen as { request: unknown }).request).toBe(request)
		expect((seen as { qlegal: { role: string } }).qlegal).toMatchObject({
			userId: "sec-1",
			role: "secretary",
		})
	})

	it("keeps concurrent requests apart", async () => {
		const run = (id: string, delay: number) =>
			lastValueFrom(
				interceptor.intercept(httpContext({ id }), {
					handle: () =>
						of(null).pipe(
							mergeMap(async () => {
								await new Promise(resolve => setTimeout(resolve, delay))
								return (await buildOrpcContext({}, sessions("enp") as never)).qlegal
							})
						),
				} as CallHandler)
			)
		const [a, b] = await Promise.all([run("a", 15), run("b", 1)])
		expect(a).toMatchObject({ userId: "a" })
		expect(b).toMatchObject({ userId: "b" })
	})

	it("leaves nothing stored after the request and passes non-http contexts through", async () => {
		expect(getOrpcRequestStore()).toBeUndefined()
		const out = await lastValueFrom(
			interceptor.intercept(
				{ getType: () => "rpc" } as unknown as ExecutionContext,
				{
					handle: () => of("ok"),
				} as CallHandler
			)
		)
		expect(out).toBe("ok")
	})

	it("has no session (qlegal null) when there is no request at all", async () => {
		const out = await buildOrpcContext({}, sessions("enp") as never)
		expect(out.qlegal).toBeNull()
		expect(out.request).toBeUndefined()
	})

	it("still prefers a request passed in the client context", async () => {
		const request = { id: "explicit" }
		const out = await buildOrpcContext({ request }, sessions("enp") as never)
		expect(out.request).toBe(request)
	})
})
