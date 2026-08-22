import { UnauthorizedException, type ExecutionContext } from "@nestjs/common"
import { type Reflector } from "@nestjs/core"

import { QlegalSessionGuard } from "./qlegal-session.guard"

describe("QlegalSessionGuard", () => {
	function makeContext(req: Record<string, unknown>) {
		return {
			switchToHttp: () => ({
				getRequest: () => req,
			}),
			getHandler: () => Function.prototype,
			getClass: () => Function,
		} as unknown as ExecutionContext
	}

	function makeGuard(flags: { public?: boolean; optional?: boolean } = {}) {
		const reflector = {
			getAllAndOverride: jest.fn((key: string) => {
				if (key === "PUBLIC") return flags.public ?? false
				if (key === "OPTIONAL") return flags.optional ?? false
				return undefined
			}),
		} as unknown as Reflector
		return new QlegalSessionGuard(reflector)
	}

	it("denies protected routes without session context", () => {
		const guard = makeGuard()
		expect(() => guard.canActivate(makeContext({}))).toThrow(UnauthorizedException)
	})

	it("allows @AllowAnonymous routes without session context", () => {
		const guard = makeGuard({ public: true })
		expect(guard.canActivate(makeContext({}))).toBe(true)
	})

	it("allows @OptionalAuth routes without session context", () => {
		const guard = makeGuard({ optional: true })
		expect(guard.canActivate(makeContext({}))).toBe(true)
	})

	it("allows protected routes when session context is present", () => {
		const guard = makeGuard()
		expect(
			guard.canActivate(
				makeContext({
					qlegalSessionContext: { userId: "user-1" },
				})
			)
		).toBe(true)
	})
})
