import { DmsUserProvisioningService } from "./dms-user-provisioning.service"

const mockEnv: {
	DMS_API_BASE_URL?: string
	DMS_API_KEY?: string
	DMS_INTEGRATION_KEY_ID?: string
} = {}
/** One entry per `db.select()` call, in order: the existing-row check. */
const selectQueue: unknown[][] = []
const upserts: Array<Record<string, unknown>> = []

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
	const originalFetch = global.fetch

	beforeEach(() => {
		mockEnv.DMS_API_BASE_URL = "https://dms.example.com/api/v1/"
		mockEnv.DMS_API_KEY = "rmis_live_test"
		mockEnv.DMS_INTEGRATION_KEY_ID = undefined
		selectQueue.length = 0
		upserts.length = 0
		fetchMock.mockReset()
		global.fetch = fetchMock as unknown as typeof fetch
	})

	afterEach(() => {
		global.fetch = originalFetch
	})

	it("creates the DMS account and stores the DMS user id", async () => {
		selectQueue.push([])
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
		selectQueue.push([])
		fetchMock.mockResolvedValueOnce(response(201, { id: "dms-3" }))

		await service.provisionOnSignUp({ ...payload, signupSource: `handoff:${handoffToken}` })

		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(upserts[0]).toMatchObject({ status: "succeeded", dmsUserId: "dms-3" })
	})

	it.each([null, "partner:bad id!", "partner:other-partner"])(
		"provisions registrations regardless of referral metadata (%s)",
		async signupSource => {
			mockEnv.DMS_INTEGRATION_KEY_ID = "dms-key-1"
			fetchMock.mockResolvedValueOnce(response(201, { id: "dms-regular" }))
			await service.provisionOnSignUp({ ...payload, signupSource })
			expect(fetchMock).toHaveBeenCalledTimes(1)
			expect(upserts[0]).toMatchObject({ status: "succeeded", dmsUserId: "dms-regular" })
		}
	)

	it("provisions a Google account without a password and saves the DMS id", async () => {
		fetchMock.mockResolvedValueOnce(response(201, { id: "dms-google" }))
		await service.provisionOnSignUp({ user: payload.user, googleIdToken: "fresh-google-id-token" })
		expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
			qlegalUserId: payload.user.id,
			email: payload.user.email,
			name: payload.user.name,
			authProvider: "google",
			googleIdToken: "fresh-google-id-token",
		})
		expect(upserts[0]).toMatchObject({ status: "succeeded", dmsUserId: "dms-google" })
		expect(JSON.stringify(upserts)).not.toContain("fresh-google-id-token")
	})

	it("records missing Google tokens without calling DMS", async () => {
		await service.provisionOnSignUp({ user: payload.user, googleIdToken: "" })
		expect(fetchMock).not.toHaveBeenCalled()
		expect(upserts[0]).toMatchObject({ status: "failed", lastError: "Google ID token is missing" })
	})

	it("does not persist a Google token echoed by a rejected DMS response", async () => {
		fetchMock.mockResolvedValueOnce(response(400, { message: "fresh-google-id-token" }))
		await service.provisionOnSignUp({ user: payload.user, googleIdToken: "fresh-google-id-token" })
		expect(upserts[0]).toMatchObject({ status: "failed", lastStatusCode: 400 })
		expect(JSON.stringify(upserts)).not.toContain("fresh-google-id-token")
	})

	it("recovers failed Google provisioning using a fresh login token", async () => {
		selectQueue.push([{ userId: payload.user.id, status: "failed" }])
		fetchMock.mockResolvedValueOnce(response(201, { id: "dms-recovered" }))
		await service.provisionOnSignUp({ user: payload.user, googleIdToken: "fresh-recovery-token" })
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(upserts[0]).toMatchObject({ status: "succeeded", dmsUserId: "dms-recovered" })
	})

	it.each(["succeeded", "conflict"])(
		"does not create again for Google provisioning status %s",
		async status => {
			selectQueue.push([{ userId: payload.user.id, status }])
			await service.provisionOnSignUp({ user: payload.user, googleIdToken: "fresh-recovery-token" })
			expect(fetchMock).not.toHaveBeenCalled()
		}
	)

	it("records an actionable error for a password-only DMS deployment", async () => {
		fetchMock.mockResolvedValueOnce(
			response(400, { message: 'Unrecognized keys: "authProvider", "googleIdToken"' })
		)
		await service.provisionOnSignUp({ user: payload.user, googleIdToken: "fresh-recovery-token" })
		expect(upserts[0]).toMatchObject({
			status: "failed",
			lastStatusCode: 400,
			lastError:
				"DMS deployment does not support Google provisioning; deploy the updated DMS integrations API",
		})
		expect(fetchMock).toHaveBeenCalledTimes(1)
	})

	it("records a conflict on 409 without retrying", async () => {
		selectQueue.push([])
		fetchMock.mockResolvedValueOnce(response(409, { message: "Email already exists" }))

		await service.provisionOnSignUp(payload)

		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect(upserts[0]).toMatchObject({ status: "conflict", lastStatusCode: 409 })
	})

	it("retries on 503 and succeeds", async () => {
		selectQueue.push([])
		let calls = 0
		fetchMock.mockImplementation(async () => {
			calls += 1
			if (calls === 1) return response(503, "down", { "retry-after": "0" })
			return response(201, { id: "dms-2" })
		})

		await service.provisionOnSignUp(payload)

		expect(fetchMock).toHaveBeenCalledTimes(2)
		expect(upserts[0]).toMatchObject({ status: "succeeded", dmsUserId: "dms-2" })
	})

	it("does nothing when not configured or already provisioned", async () => {
		mockEnv.DMS_API_KEY = undefined
		await service.provisionOnSignUp(payload)

		mockEnv.DMS_API_KEY = "rmis_live_test"
		selectQueue.push([{ userId: "user123abc" }])
		await service.provisionOnSignUp(payload)

		expect(fetchMock).not.toHaveBeenCalled()
		expect(upserts).toHaveLength(0)
	})

	it("never stores the password in the recorded error", async () => {
		selectQueue.push([])
		fetchMock.mockResolvedValueOnce(
			response(400, { message: payload.password, key: mockEnv.DMS_API_KEY })
		)

		await service.provisionOnSignUp(payload)

		expect(upserts[0]).toMatchObject({ status: "failed", lastStatusCode: 400 })
		expect(JSON.stringify(upserts)).not.toContain(payload.password)
		expect(JSON.stringify(upserts)).not.toContain(mockEnv.DMS_API_KEY)
	})
})
