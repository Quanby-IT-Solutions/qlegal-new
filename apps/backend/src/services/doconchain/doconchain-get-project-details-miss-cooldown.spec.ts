import { Logger } from "@nestjs/common"

import { DoconchainAdapterService } from "./doconchain-adapter.service"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_API_URL: "https://sb-api2.doconchain.com",
		DOCONCHAIN_CLIENT_KEY: "parent-key",
		DOCONCHAIN_CLIENT_SECRET: "parent-secret",
		DOCONCHAIN_LOG_SENSITIVE: "false" as string | undefined,
		/** Required by `dcFetch` — without it `AbortSignal.timeout(undefined)` throws before fetch. */
		DOCONCHAIN_TIMEOUT_MS: 8_000,
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => "org@example.com",
}))

const PROJECT_UUID = "fXXe0MgbwOdWUKE"

function okProjectJson() {
	return {
		message: "Ok",
		data: {
			status: "IN_PROGRESS",
			signers: [
				{
					email: "enp@example.com",
					status: "SIGNED",
					signed_at: "2026-09-19T02:00:00.000Z",
				},
			],
		},
	}
}

describe("DoconchainAdapterService getProjectDetails miss cooldown", () => {
	let fetchSpy: jest.SpyInstance
	let warnSpy: jest.SpyInstance

	beforeEach(() => {
		jest.clearAllMocks()
		warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		fetchSpy = jest.spyOn(globalThis, "fetch")
	})

	afterEach(() => {
		fetchSpy.mockRestore()
		warnSpy.mockRestore()
	})

	it("honors miss cooldown when bypassCache is false", async () => {
		fetchSpy.mockResolvedValue({
			ok: false,
			status: 404,
			json: async () => ({}),
		} as Response)

		const service = new DoconchainAdapterService()
		const first = await service.getProjectDetails({
			token: "real_token",
			projectUuid: PROJECT_UUID,
			bypassCache: true,
		})
		expect(first).toBeNull()
		expect(fetchSpy).toHaveBeenCalled()

		fetchSpy.mockClear()
		const second = await service.getProjectDetails({
			token: "real_token",
			projectUuid: PROJECT_UUID,
			bypassCache: false,
		})
		expect(second).toBeNull()
		expect(fetchSpy).not.toHaveBeenCalled()
	})

	it("retries HTTP when bypassCache is true even if miss cooldown is armed", async () => {
		fetchSpy
			.mockResolvedValueOnce({
				ok: false,
				status: 503,
				json: async () => ({}),
			} as Response)
			.mockResolvedValueOnce({
				ok: false,
				status: 503,
				json: async () => ({}),
			} as Response)
			.mockResolvedValueOnce({
				ok: false,
				status: 503,
				json: async () => ({}),
			} as Response)

		const service = new DoconchainAdapterService()
		const miss = await service.getProjectDetails({
			token: "real_token",
			projectUuid: PROJECT_UUID,
			bypassCache: true,
		})
		expect(miss).toBeNull()
		const callsAfterMiss = fetchSpy.mock.calls.length
		expect(callsAfterMiss).toBeGreaterThan(0)

		fetchSpy.mockReset()
		fetchSpy.mockImplementation(
			async () =>
				({
					ok: true,
					json: async () => okProjectJson(),
				}) as Response
		)

		const recovered = await service.getProjectDetails({
			token: "real_token",
			projectUuid: PROJECT_UUID,
			bypassCache: true,
		})

		expect(fetchSpy).toHaveBeenCalled()
		expect(recovered).not.toBeNull()
		expect(recovered!.signers[0]?.email).toBe("enp@example.com")
	})
})
