const mockEnv: {
	DMS_API_BASE_URL?: string
	DMS_API_KEY?: string
	DMS_INTEGRATION_KEY_ID?: string
} = {}
/** One entry per `db.select()` call, in order: source lookups, then the existing-row check. */
const selectQueue: unknown[][] = []
const upserts: Array<Record<string, unknown>> = []

// **A getter, not `{ env: mockEnv }`.** `jest.mock` is hoisted above the `const` above, so
// the factory dereferenced `mockEnv` while it was still in its temporal dead zone and the
// whole suite failed to run with "Cannot access 'mockEnv' before initialization". The
// getter defers the read until a test touches `env`, by which time it is initialised.
jest.mock("@/config/env.config", () => ({
	get env() {
		return mockEnv
	},
}))
jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => ({
			from: () => ({ where: () => ({ limit: async () => selectQueue.shift() ?? [] }) }),
		}),
		insert: () => ({
			values: (values: Record<string, unknown>) => ({
				onConflictDoUpdate: async () => {
					upserts.push(values)
				},
			}),
		}),
	},
}))

const { DmsUserProvisioningService } =
	require("./dms-user-provisioning.service") as typeof import("./dms-user-provisioning.service")

const activeKey = { scopes: ["notarization"], revokedAt: null, expiresAt: null }
const handoffToken = `qlh_${"a".repeat(43)}`

const payload = {
	user: { id: "user123abc", email: "person@example.com", name: "Juan Dela Cruz" },
	password: "Secret-password-42!",
	signupSource: "partner:dms-key-1",
}

function response(status: number, body: unknown, headers: Record<string, string> = {}) {
	return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers })
}

describe("DmsUserProvisioningService", () => {
	const fetchMock = jest.fn()
	const service = new DmsUserProvisioningService()

	beforeEach(() => {
		mockEnv.DMS_API_BASE_URL = "https://dms.example.com/api/v1/"
		mockEnv.DMS_API_KEY = "rmis_live_test"
		mockEnv.DMS_INTEGRATION_KEY_ID = undefined
		selectQueue.length = 0
		upserts.length = 0
		fetchMock.mockReset()
		global.fetch = fetchMock as unknown as typeof fetch
	})

	it("creates the DMS account and stores the DMS user id", async () => {
		selectQueue.push([activeKey], [])
		fetchMock.mockResolvedValueOnce(response(201, { id: "dms-1", role: "User" }))

		await service.provisionOnSignUp(payload)

		const [url, init] = fetchMock.mock.calls[0]
		expect(url).toBe("https://dms.example.com/api/v1/integrations/users")
		expect(init.headers.authorization).toBe("Bearer rmis_live_test")
		expect(JSON.parse(init.body)).toEqual({
			qlegalUserId: "user123abc",
			email: "person@example.com",
			password: "Secret-password-42!",
			name: "Juan Dela Cruz",
		})
		expect(upserts[0]).toMatchObject({
			userId: "user123abc",
			status: "succeeded",
			dmsUserId: "dms-1",
		})
	})

	it("provisions sign-ups that came from a live DMS handoff link", async () => {
		selectQueue.push([{ apiKeyId: "dms-key-1" }], [activeKey], [])
		fetchMock.mockResolvedValueOnce(response(201, { id: "dms-3" }))

		await service.provisionOnSignUp({ ...payload, signupSource: `handoff:${handoffToken}` })

		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(upserts[0]).toMatchObject({ status: "succeeded", dmsUserId: "dms-3" })
	})

	it("skips regular sign-ups and unverified sources", async () => {
		await service.provisionOnSignUp({ ...payload, signupSource: null })
		await service.provisionOnSignUp({ ...payload, signupSource: "partner:bad id!" })

		selectQueue.push([])
		await service.provisionOnSignUp({ ...payload, signupSource: `handoff:${handoffToken}` })

		selectQueue.push([{ ...activeKey, revokedAt: new Date() }])
		await service.provisionOnSignUp(payload)

		selectQueue.push([{ ...activeKey, scopes: ["enps:read"] }])
		await service.provisionOnSignUp(payload)

		expect(fetchMock).not.toHaveBeenCalled()
		expect(upserts).toHaveLength(0)
	})

	it("only accepts the configured DMS partner key when set", async () => {
		mockEnv.DMS_INTEGRATION_KEY_ID = "dms-key-1"
		await service.provisionOnSignUp({ ...payload, signupSource: "partner:other-partner" })
		expect(fetchMock).not.toHaveBeenCalled()

		selectQueue.push([activeKey], [])
		fetchMock.mockResolvedValueOnce(response(201, { id: "dms-4" }))
		await service.provisionOnSignUp(payload)
		expect(fetchMock).toHaveBeenCalledTimes(1)
	})

	it("records a conflict on 409 without retrying", async () => {
		selectQueue.push([activeKey], [])
		fetchMock.mockResolvedValueOnce(response(409, { message: "Email already exists" }))

		await service.provisionOnSignUp(payload)

		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(upserts[0]).toMatchObject({ status: "conflict", lastStatusCode: 409 })
	})

	it("retries on 503 and succeeds", async () => {
		selectQueue.push([activeKey], [])
		fetchMock
			.mockResolvedValueOnce(response(503, "down", { "retry-after": "0" }))
			.mockResolvedValueOnce(response(201, { id: "dms-2" }))

		await service.provisionOnSignUp(payload)

		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(upserts[0]).toMatchObject({ status: "succeeded", dmsUserId: "dms-2" })
	})

	it("does nothing when not configured or already provisioned", async () => {
		mockEnv.DMS_API_KEY = undefined
		await service.provisionOnSignUp(payload)

		mockEnv.DMS_API_KEY = "rmis_live_test"
		selectQueue.push([activeKey], [{ userId: "user123abc" }])
		await service.provisionOnSignUp(payload)

		expect(fetchMock).not.toHaveBeenCalled()
		expect(upserts).toHaveLength(0)
	})

	it("never stores the password in the recorded error", async () => {
		selectQueue.push([activeKey], [])
		fetchMock.mockResolvedValueOnce(response(400, { message: "bad request" }))

		await service.provisionOnSignUp(payload)

		expect(upserts[0]).toMatchObject({ status: "failed", lastStatusCode: 400 })
		expect(JSON.stringify(upserts)).not.toContain(payload.password)
	})
})
