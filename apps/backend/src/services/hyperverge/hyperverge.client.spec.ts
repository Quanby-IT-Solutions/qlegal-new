import {
	HYPERVERGE_AUTH_HOST_STICKY_MS,
	HypervergeClient,
	resetHypervergeAuthHostPreferenceForTests,
} from "./hyperverge.client"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERVERGE_APP_ID: "app",
		HYPERVERGE_APP_KEY: "key",
		HYPERVERGE_API_URL: "https://sgp.idv.hyperverge.co",
	},
}))

const SGP = "https://sgp.idv.hyperverge.co"
const IND_STATE = "https://ind-state.idv.hyperverge.co"

function tokenResponse() {
	return new Response(JSON.stringify({ status: "success", result: { authToken: "tok" } }), {
		status: 200,
	})
}

describe("HypervergeClient.getAuthTokenForTransaction", () => {
	let fetchMock: jest.Mock
	let workingHosts: Set<string>

	beforeEach(() => {
		jest.useFakeTimers({ now: new Date("2026-09-29T05:00:00Z") })
		resetHypervergeAuthHostPreferenceForTests()
		workingHosts = new Set([IND_STATE])
		fetchMock = jest.fn(async (url: string) =>
			[...workingHosts].some(host => url.startsWith(host))
				? tokenResponse()
				: new Response('{"status":"failure"}', { status: 404 })
		)
		global.fetch = fetchMock as unknown as typeof fetch
	})

	afterEach(() => {
		jest.useRealTimers()
	})

	const calledHosts = () => fetchMock.mock.calls.map(([url]) => new URL(url as string).origin)

	it("goes straight to the host that last minted a token", async () => {
		const client = new HypervergeClient()
		await expect(client.getAuthTokenForTransaction("t1")).resolves.toBe("tok")
		expect(calledHosts()).toHaveLength(4)

		fetchMock.mockClear()
		await expect(client.getAuthTokenForTransaction("t2")).resolves.toBe("tok")
		expect(calledHosts()).toEqual([IND_STATE])
	})

	it("re-probes the primary host once the preference expires", async () => {
		const client = new HypervergeClient()
		await client.getAuthTokenForTransaction("t1")
		jest.setSystemTime(Date.now() + HYPERVERGE_AUTH_HOST_STICKY_MS / 2)
		await client.getAuthTokenForTransaction("t2")

		workingHosts.add(SGP)
		jest.setSystemTime(Date.now() + HYPERVERGE_AUTH_HOST_STICKY_MS / 2)
		fetchMock.mockClear()
		await client.getAuthTokenForTransaction("t3")
		expect(calledHosts()).toEqual([SGP])

		fetchMock.mockClear()
		await client.getAuthTokenForTransaction("t4")
		expect(calledHosts()).toEqual([SGP])
	})

	it("falls back through the list when the preferred host stops working", async () => {
		const client = new HypervergeClient()
		await client.getAuthTokenForTransaction("t1")
		workingHosts = new Set([SGP])
		fetchMock.mockClear()
		await expect(client.getAuthTokenForTransaction("t2")).resolves.toBe("tok")
		expect(calledHosts()).toEqual([IND_STATE, SGP])
	})
})
