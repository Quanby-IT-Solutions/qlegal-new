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

jest.mock("./document-review-requests.service", () => ({
	DocumentReviewRequestsService: class DocumentReviewRequestsService {},
}))

type CreateHandler = (args: { input: unknown; context: unknown }) => Promise<unknown>

const session = { user: { id: "user-1" } } as never
const qlegal = { userId: "user-1", role: "client", subOrgIds: [] }
const input = { title: "Deed of Sale" }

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
