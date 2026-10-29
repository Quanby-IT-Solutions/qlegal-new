import {
	documentReviewOffers,
	documentReviewRequestFiles,
	documentReviewRequests,
} from "@repo/db/schema"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

type ReviewRow = {
	id: string
	clientUserId: string
	enpUserId: string | null
	status: string
	appointmentPurpose: string | null
	uploadLimitMb: number
}

const state: {
	review: ReviewRow | null
	updates: Array<{ table: unknown; values: Record<string, unknown> }>
	withdrawnOffers: Array<{ enpUserId: string }>
} = { review: null, updates: [], withdrawnOffers: [] }

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "where", "limit", "set", "returning"]) {
		node[key] = jest.fn(() => node)
	}
	node.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
		Promise.resolve(result()).then(resolve, reject)
	return node
}

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => chain(() => (state.review ? [state.review] : []))),
		update: jest.fn((table: unknown) => {
			let values: Record<string, unknown> = {}
			const node = chain(() => {
				state.updates.push({ table, values })
				if (table === documentReviewOffers) return state.withdrawnOffers
				if (table === documentReviewRequests) return state.review ? [state.review] : []
				return []
			})
			node.set = jest.fn((v: Record<string, unknown>) => {
				values = v
				return node
			})
			return node
		}),
	},
}))

const files = [
	{ fileObjectId: "file-old", displayName: "Affidavit.pdf" },
	{ fileObjectId: "file-other", displayName: "ID.pdf" },
]

function makeService() {
	const events = {
		emitToUser: jest.fn(),
		connectedUserIds: jest.fn(async () => new Set<string>()),
		onUserSocketConnected: jest.fn(),
	}
	const service = new DocumentReviewRequestsService(
		{} as never,
		events as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{
			touchFromSession: jest.fn(async () => undefined),
			touchHeartbeat: jest.fn(async () => undefined),
			liveWorkspaceByUser: jest.fn(async () => new Map<string, string>()),
		} as never
	)
	const internals = service as unknown as Record<string, jest.Mock>
	internals.loadOrderedReviewFiles = jest.fn(async () => files)
	internals.assertClientUploadFiles = jest.fn(async () => undefined)
	internals.shapeMany = jest.fn(async (rows: unknown[]) => rows)
	internals.notifySecretaryUsersForEnp = jest.fn()
	return { service, events, internals }
}

const clientCtx = { userId: "client-1" } as never

function review(overrides: Partial<ReviewRow> = {}): ReviewRow {
	return {
		id: "rev-1",
		clientUserId: "client-1",
		enpUserId: null,
		status: "open",
		appointmentPurpose: "notarization",
		uploadLimitMb: 20,
		...overrides,
	}
}

const input = {
	id: "rev-1",
	previousFileObjectId: "file-old",
	fileObjectId: "file-new",
	displayName: "Affidavit-v2.pdf",
}

describe("DocumentReviewRequestsService.replaceFile", () => {
	beforeEach(() => {
		state.review = null
		state.updates = []
		state.withdrawnOffers = []
	})

	it("swaps the file while waiting for a notary and withdraws stale marketplace offers", async () => {
		state.review = review({ status: "open" })
		state.withdrawnOffers = [{ enpUserId: "enp-offer" }]
		const { service, events, internals } = makeService()

		await service.replaceFile(clientCtx, input)

		expect(internals.assertClientUploadFiles).toHaveBeenCalledWith(
			"client-1",
			["file-other", "file-new"],
			expect.objectContaining({ skipTotalSizeLimit: false })
		)
		const fileUpdate = state.updates.find(u => u.table === documentReviewRequestFiles)
		expect(fileUpdate?.values).toMatchObject({
			fileObjectId: "file-new",
			displayName: "Affidavit-v2.pdf",
			feePhp: null,
			notarizationType: null,
		})
		const reviewUpdate = state.updates.find(u => u.table === documentReviewRequests)
		expect(reviewUpdate?.values).toMatchObject({ offersOpenUntil: null })
		expect(events.emitToUser).toHaveBeenCalledWith("enp-offer", "document-review:updated", {
			reviewRequestId: "rev-1",
			status: "open",
		})
	})

	it("allows replacing after the ENP approves but before a quote, and notifies that ENP", async () => {
		state.review = review({ status: "pending", enpUserId: "enp-1" })
		const { service, events, internals } = makeService()

		await service.replaceFile(clientCtx, input)

		expect(state.updates.find(u => u.table === documentReviewRequestFiles)).toBeDefined()
		expect(events.emitToUser).toHaveBeenCalledWith("enp-1", "document-review:updated", {
			reviewRequestId: "rev-1",
			status: "pending",
		})
		expect(internals.notifySecretaryUsersForEnp).toHaveBeenCalledWith(
			"enp-1",
			"document-review:updated",
			expect.anything()
		)
	})

	it.each(["quote_sent", "approved", "cancelled"])(
		"rejects replacement once status is %s",
		async status => {
			state.review = review({ status, enpUserId: "enp-1" })
			const { service } = makeService()

			await expect(service.replaceFile(clientCtx, input)).rejects.toThrow(
				"Documents can only be changed before the notary sends a quote"
			)
			expect(state.updates).toHaveLength(0)
		}
	)

	it("rejects other users", async () => {
		state.review = review({ clientUserId: "someone-else" })
		const { service } = makeService()

		await expect(service.replaceFile(clientCtx, input)).rejects.toThrow(
			"Only the client can change these documents"
		)
	})

	it("rejects a file that is not part of the upload", async () => {
		state.review = review()
		const { service } = makeService()

		await expect(
			service.replaceFile(clientCtx, { ...input, previousFileObjectId: "nope" })
		).rejects.toThrow("That document is not part of this upload")
	})

	it("rejects a replacement that is already attached", async () => {
		state.review = review()
		const { service } = makeService()

		await expect(
			service.replaceFile(clientCtx, { ...input, fileObjectId: "file-other" })
		).rejects.toThrow("That file is already attached to this upload")
	})
})
