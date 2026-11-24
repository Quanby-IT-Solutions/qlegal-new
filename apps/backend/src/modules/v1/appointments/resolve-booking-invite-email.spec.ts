import { AppointmentsService } from "./appointments.service"

/**
 * Public path still returns an ENP email. `resolveBookingInvite` is @AllowAnonymous
 * and copies users.email onto the response. This assertion fails until that stops.
 */
const SENTINEL_EMAIL = "sentinel.leak.check@example.invalid"

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "innerJoin", "leftJoin", "where", "limit", "orderBy"]) {
		node[key] = jest.fn(() => node)
	}
	node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
		Promise.resolve().then(result).then(resolve, reject)
	return node
}

let selects = 0

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() =>
			chain(() => {
				selects += 1
				if (selects === 1) {
					return [
						{
							userId: "enp-1",
							firstName: "Ana",
							lastName: "Santos",
							email: SENTINEL_EMAIL,
							cityProvince: "Makati, Metro Manila",
							expiresAt: new Date(Date.now() + 86_400_000),
						},
					]
				}
				return []
			})
		),
	},
}))

function service() {
	const deps = Array.from({ length: AppointmentsService.length }, () => ({})) as unknown[]
	return new AppointmentsService(...(deps as ConstructorParameters<typeof AppointmentsService>))
}

describe("resolveBookingInvite (anonymous) must not return an ENP email", () => {
	it("omits the sentinel email from the public invite payload", async () => {
		selects = 0
		const result = await service().resolveBookingInvite("a".repeat(32), null)

		expect(JSON.stringify(result)).not.toContain(SENTINEL_EMAIL)
		expect(result).not.toHaveProperty("email")
	})
})
