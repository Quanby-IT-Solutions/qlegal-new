import { DocumentReviewRequestsController } from "./document-review-requests.controller"

jest.mock("@/config/api-versions.config", () => ({
	v1: {
		documentReviewRequest: new Proxy({}, { get: () => ({}) }),
	},
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options?: { message?: string }
		) {
			super(options?.message ?? code)
		}
	},
}))

jest.mock("@thallesp/nestjs-better-auth", () => ({
	Session: () => () => undefined,
}))

const resolveRmsHandoffUploadBypass = jest.fn()
jest.mock("@/modules/v1/partner/lib/rms-handoff", () => ({
	resolveRmsHandoffUploadBypass: (...args: unknown[]) => resolveRmsHandoffUploadBypass(...args),
}))

jest.mock("./document-review-requests.service", () => ({
	DocumentReviewRequestsService: class DocumentReviewRequestsService {},
}))

type CreateHandler = (args: { input: unknown; context: unknown }) => Promise<unknown>

const session = { user: { id: "user-1" } } as never
const qlegal = { userId: "user-1", role: "client", subOrgIds: [] }
const input = { title: "Deed of Sale", documents: [{ fileObjectId: "file-1" }] }

beforeEach(() => {
	resolveRmsHandoffUploadBypass.mockReset().mockResolvedValue(null)
})

function setup() {
	const create = jest.fn().mockResolvedValue({ id: "review-1" })
	const controller = new DocumentReviewRequestsController({ create } as never)
	return { create, controller }
}

async function callCreate(req: Record<string, unknown>) {
	const { create, controller } = setup()
	const handler = (await controller.create(
		{ headers: {}, ...req } as never,
		session
	)) as unknown as CreateHandler
	await handler({ input, context: { qlegal } })
	return create
}

describe("DocumentReviewRequestsController.create upload location bypass", () => {
	it("passes skipUploadLocationCheck:true only when the delegation middleware set req.partnerDelegation", async () => {
		const create = await callCreate({ partnerDelegation: { apiKeyId: "key-1" } })
		expect(create).toHaveBeenCalledTimes(1)
		expect(create).toHaveBeenCalledWith(qlegal, input, { skipUploadLocationCheck: true })
	})

	it("passes skipUploadLocationCheck:false for a normal user request", async () => {
		const create = await callCreate({})
		expect(create).toHaveBeenCalledWith(qlegal, input, { skipUploadLocationCheck: false })
	})

	it("ignores request-controlled signals: headers cannot turn the bypass on", async () => {
		const create = await callCreate({
			headers: {
				"x-skip-upload-location-check": "true",
				"x-partner-delegation": "true",
				"x-skip-upload-location": "1",
			},
			query: { skipUploadLocationCheck: "true" },
			body: { skipUploadLocationCheck: true },
		})
		expect(create).toHaveBeenCalledWith(qlegal, input, { skipUploadLocationCheck: false })
	})

	it("ignores an input field named skipUploadLocationCheck", async () => {
		const { create, controller } = setup()
		const handler = (await controller.create(
			{ headers: {} } as never,
			session
		)) as unknown as CreateHandler
		await handler({ input: { ...input, skipUploadLocationCheck: true }, context: { qlegal } })
		expect(create.mock.calls[0]![2]).toEqual({ skipUploadLocationCheck: false })
	})
})

describe("DocumentReviewRequestsController.create RMS handoff bypass", () => {
	async function callWith(
		extraInput: Record<string, unknown>,
		req: Record<string, unknown> = {}
	) {
		const { create, controller } = setup()
		const handler = (await controller.create(
			{ headers: {}, ...req } as never,
			session
		)) as unknown as CreateHandler
		await handler({ input: { ...input, ...extraInput }, context: { qlegal } })
		return create
	}

	it("passes skipUploadLocationCheck:true when the server validated the RMS token", async () => {
		resolveRmsHandoffUploadBypass.mockResolvedValue({ handoffId: "handoff-1" })
		const create = await callWith({ rmsHandoffToken: "qlh_valid-token" })
		// The validated handoff id travels in the server-only options, for the atomic claim.
		expect(create).toHaveBeenCalledWith(qlegal, expect.anything(), {
			skipUploadLocationCheck: true,
			rmsHandoffId: "handoff-1",
		})
	})

	it("a valid RMS token with appointmentPurpose consultation still carries the bypass and the claim", async () => {
		// The controller does not look at the purpose: the guard ignores consultations anyway, and the
		// create transaction still claims (consumes) the handoff so the token stays single use.
		resolveRmsHandoffUploadBypass.mockResolvedValue({ handoffId: "handoff-1" })
		const create = await callWith({
			rmsHandoffToken: "qlh_valid-token",
			appointmentPurpose: "consultation",
		})
		expect(create).toHaveBeenCalledWith(qlegal, expect.anything(), {
			skipUploadLocationCheck: true,
			rmsHandoffId: "handoff-1",
		})
	})

	it("validates with the authenticated user id, the input token and the input file ids", async () => {
		await callWith({ rmsHandoffToken: "qlh_valid-token", userId: "attacker" })
		expect(resolveRmsHandoffUploadBypass).toHaveBeenCalledWith({
			userId: "user-1",
			token: "qlh_valid-token",
			fileObjectIds: ["file-1"],
		})
	})

	it.each(["missing", "forged", "expired", "other-user", "wrong-key"])(
		"stays gated when validation says no (%s token)",
		async () => {
			resolveRmsHandoffUploadBypass.mockResolvedValue(null)
			const create = await callWith({ rmsHandoffToken: "qlh_whatever" })
			expect(create.mock.calls[0]![2]).toStrictEqual({
				skipUploadLocationCheck: false,
				rmsHandoffId: undefined,
			})
		}
	)

	it("stays gated and does not 500 when the validation itself resolves false for no token", async () => {
		const create = await callWith({})
		expect(resolveRmsHandoffUploadBypass).toHaveBeenCalledWith(
			expect.objectContaining({ token: undefined })
		)
		expect(create.mock.calls[0]![2]).toEqual({ skipUploadLocationCheck: false })
	})

	it("ignores a body field, an input field or a header that claims the bypass or an RMS token", async () => {
		const create = await callWith(
			{ skipUploadLocationCheck: true, rmsHandoffValidated: true, skipLocation: true },
			{
				headers: {
					"x-skip-upload-location-check": "true",
					"x-rms-handoff-token": "qlh_valid-token",
					"x-rms-handoff-validated": "true",
				},
				query: { skipUploadLocationCheck: "true", rmsHandoffToken: "qlh_valid-token" },
				body: { skipUploadLocationCheck: true },
			}
		)
		expect(resolveRmsHandoffUploadBypass).toHaveBeenCalledWith(
			expect.objectContaining({ token: undefined })
		)
		expect(create.mock.calls[0]![2]).toEqual({ skipUploadLocationCheck: false })
	})

	it("leaves partnerDelegation unchanged: it bypasses without consulting the RMS token", async () => {
		const create = await callWith(
			{ rmsHandoffToken: "qlh_forged" },
			{ partnerDelegation: { apiKeyId: "key-1" } }
		)
		expect(resolveRmsHandoffUploadBypass).not.toHaveBeenCalled()
		expect(create.mock.calls[0]![2]).toEqual({ skipUploadLocationCheck: true })
	})
})
