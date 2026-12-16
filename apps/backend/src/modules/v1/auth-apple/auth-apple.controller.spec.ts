import { AuthAppleController } from "./auth-apple.controller"
import type { AuthAppleService } from "./auth-apple.service"

let handlerInput: unknown

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: jest.fn(() => ({
		handler: jest.fn((handler: (options: { input: unknown }) => unknown) =>
			handler({ input: handlerInput })
		),
	})),
	ORPCError: class ORPCError extends Error {
		constructor(
			public readonly code: string,
			options?: { message?: string }
		) {
			super(options?.message)
		}
	},
}))

jest.mock("@thallesp/nestjs-better-auth", () => ({
	Session: () => () => undefined,
}))

jest.mock("./auth-apple.service", () => ({ AuthAppleService: class {} }))

jest.mock("@/config/api-versions.config", () => ({
	v1: { authApple: { storeAuthorization: {} } },
}))

describe("AuthAppleController", () => {
	const service = { storeAuthorization: jest.fn() }
	const controller = () => new AuthAppleController(service as unknown as AuthAppleService)

	beforeEach(() => {
		service.storeAuthorization.mockReset()
		handlerInput = { authorizationCode: "c" }
	})

	it("answers 401 without a signed-in user", async () => {
		await expect(
			controller().storeAuthorization({ user: undefined } as never)
		).rejects.toMatchObject({ code: "UNAUTHORIZED" })
		expect(service.storeAuthorization).not.toHaveBeenCalled()
	})

	it("passes the caller's own id and the code to the service", async () => {
		await controller().storeAuthorization({ user: { id: "u1" } } as never)
		expect(service.storeAuthorization).toHaveBeenCalledWith("u1", "c")
	})
})
