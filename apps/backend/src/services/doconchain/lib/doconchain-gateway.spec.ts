import { Logger } from "@nestjs/common"

import {
	doconchainFetch,
	resetDoconchainGatewayForTests,
	runAsDoconchainBackground,
} from "./doconchain-gateway"

const mockEnv: Record<string, unknown> = {}
jest.mock("@/config/env.config", () => ({
	get env() {
		return mockEnv
	},
}))

const DC = "https://api2.doconchain.test/api/v2/organization/members?user_type=ENTERPRISE_API"

function ok(): Response {
	return new Response(JSON.stringify({ data: [] }), { status: 200 })
}

describe("doconchainFetch", () => {
	let fetchSpy: jest.SpyInstance

	beforeAll(() => Logger.overrideLogger(false))
	beforeEach(() => {
		resetDoconchainGatewayForTests()
		for (const key of Object.keys(mockEnv)) delete mockEnv[key]
		mockEnv.DOCONCHAIN_API_URL = "https://api2.doconchain.test"
		fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(async () => ok())
	})
	afterEach(() => {
		fetchSpy.mockRestore()
		jest.useRealTimers()
	})

	it("observe mode (default) sends every call, even past the budget", async () => {
		mockEnv.DOCONCHAIN_RATE_BUDGET_PER_MIN = 3
		const statuses: number[] = []
		for (let i = 0; i < 6; i++) statuses.push((await doconchainFetch(DC)).status)
		expect(fetchSpy).toHaveBeenCalledTimes(6)
		expect(statuses).toEqual([200, 200, 200, 200, 200, 200])
	})

	it("off mode and non-DocOnChain hosts pass straight through", async () => {
		mockEnv.DOCONCHAIN_GATEWAY_MODE = "enforce"
		mockEnv.DOCONCHAIN_RATE_BUDGET_PER_MIN = 1
		for (let i = 0; i < 3; i++) await doconchainFetch("https://s3.amazonaws.com/bucket/sealed.pdf")
		expect(fetchSpy).toHaveBeenCalledTimes(3)

		mockEnv.DOCONCHAIN_GATEWAY_MODE = "off"
		for (let i = 0; i < 3; i++) await doconchainFetch(DC)
		expect(fetchSpy).toHaveBeenCalledTimes(6)
	})

	it("enforce mode holds a user call once the budget is used, after waiting for a slot", async () => {
		jest.useFakeTimers()
		mockEnv.DOCONCHAIN_GATEWAY_MODE = "enforce"
		mockEnv.DOCONCHAIN_RATE_BUDGET_PER_MIN = 3
		for (let i = 0; i < 3; i++) expect((await doconchainFetch(DC)).status).toBe(200)

		const held = doconchainFetch(DC)
		await jest.advanceTimersByTimeAsync(21_000)
		const res = await held
		expect(res.status).toBe(429)
		expect(res.headers.get("X-Qlegal-Doconchain-Gateway")).toBe("held")
		expect(fetchSpy).toHaveBeenCalledTimes(3)
	})

	it("enforce mode lets a waiting user call through when a slot frees up", async () => {
		jest.useFakeTimers()
		mockEnv.DOCONCHAIN_GATEWAY_MODE = "enforce"
		mockEnv.DOCONCHAIN_RATE_BUDGET_PER_MIN = 2
		await doconchainFetch(DC)
		await jest.advanceTimersByTimeAsync(50_000)
		await doconchainFetch(DC)

		const waiting = doconchainFetch(DC)
		await jest.advanceTimersByTimeAsync(11_000) // first slot leaves the 60s window
		expect((await waiting).status).toBe(200)
		expect(fetchSpy).toHaveBeenCalledTimes(3)
	})

	it("a real DocOnChain 429 pauses every later call until Retry-After", async () => {
		jest.useFakeTimers()
		mockEnv.DOCONCHAIN_GATEWAY_MODE = "enforce"
		fetchSpy.mockImplementationOnce(
			async () =>
				new Response(JSON.stringify({ errors: [{ message: "E_TOO_MANY_REQUESTS" }] }), {
					status: 429,
					headers: { "Retry-After": "30" },
				})
		)
		expect((await doconchainFetch(DC)).status).toBe(429)

		const paused = await doconchainFetch(DC)
		expect(paused.status).toBe(429)
		expect(paused.headers.get("X-Qlegal-Doconchain-Gateway")).toBe("held")
		expect(fetchSpy).toHaveBeenCalledTimes(1)

		await jest.advanceTimersByTimeAsync(31_000)
		expect((await doconchainFetch(DC)).status).toBe(200)
		expect(fetchSpy).toHaveBeenCalledTimes(2)
	})

	it("detects a throttle hidden behind another status code", async () => {
		mockEnv.DOCONCHAIN_GATEWAY_MODE = "enforce"
		fetchSpy.mockImplementationOnce(
			async () =>
				new Response(JSON.stringify({ message: "E_TOO_MANY_REQUESTS: Too many requests" }), {
					status: 401,
				})
		)
		await doconchainFetch(DC)
		expect((await doconchainFetch(DC)).headers.get("X-Qlegal-Doconchain-Gateway")).toBe("held")
		expect(fetchSpy).toHaveBeenCalledTimes(1)
	})

	it("background work stops short of the budget so user actions still get a slot", async () => {
		jest.useFakeTimers()
		mockEnv.DOCONCHAIN_GATEWAY_MODE = "enforce"
		mockEnv.DOCONCHAIN_RATE_BUDGET_PER_MIN = 4 // background may use 2

		await runAsDoconchainBackground(async () => {
			await doconchainFetch(DC)
			await doconchainFetch(DC)
			const third = doconchainFetch(DC)
			await jest.advanceTimersByTimeAsync(11_000)
			expect((await third).status).toBe(429)
		})

		expect((await doconchainFetch(DC)).status).toBe(200)
		expect((await doconchainFetch(DC)).status).toBe(200)
		expect(fetchSpy).toHaveBeenCalledTimes(4)
	})
})
