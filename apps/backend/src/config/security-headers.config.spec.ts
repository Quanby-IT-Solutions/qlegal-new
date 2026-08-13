import type { INestApplication } from "@nestjs/common"

import { configureSecurityHeaders } from "./security-headers.config"

jest.mock(
	"helmet",
	() => ({
		__esModule: true,
		default: jest.fn(() => "helmet-middleware"),
	}),
	{ virtual: true }
)

describe("configureSecurityHeaders", () => {
	it("registers helmet with baseline response hardening headers", async () => {
		const helmet = (await import("helmet")).default as unknown as jest.Mock
		const app = { use: jest.fn() } as unknown as INestApplication

		configureSecurityHeaders(app)

		expect(helmet).toHaveBeenCalledWith(
			expect.objectContaining({
				contentSecurityPolicy: false,
				crossOriginEmbedderPolicy: false,
				frameguard: { action: "deny" },
				hsts: expect.objectContaining({
					maxAge: 63_072_000,
					includeSubDomains: true,
					preload: true,
				}),
				noSniff: true,
				referrerPolicy: { policy: "strict-origin-when-cross-origin" },
			})
		)
		expect(app.use).toHaveBeenCalledWith("helmet-middleware")
	})
})
