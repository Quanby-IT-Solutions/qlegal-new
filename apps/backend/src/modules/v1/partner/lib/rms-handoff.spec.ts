import { db } from "@/common/database/database.client"

import { resolveRmsHandoffUploadBypass } from "./rms-handoff"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))
jest.mock("@/modules/v1/external-api/lib/integration-api-key", () => ({
	hashPartnerSecret: (token: string) => `hash:${token}`,
}))

/** Each `db.select()` chain resolves to the next queued result, whatever the chain looks like. */
function queueSelects(...results: unknown[][]) {
	const queue = [...results]
	;(db.select as jest.Mock).mockImplementation(() => {
		const next = queue.shift() ?? []
		const chain: Record<string, unknown> = {}
		for (const method of ["from", "innerJoin", "where"]) chain[method] = () => chain
		chain.limit = async () => next
		return chain
	})
	return () => queue.length
}

const USER = "user-1"
const rmsRow = (overrides: Record<string, unknown> = {}) => ({
	id: "handoff-1",
	apiKeyId: "key-1",
	stagedS3Key: "partner-handoffs/key-1/rms/handoff-1/deed.pdf",
	claimedByUserId: USER,
	fileObjectId: "file-1",
	reviewRequestId: null,
	expiresAt: new Date(Date.now() + 60_000),
	...overrides,
})
const ACTIVE_LINK = [{ id: "link-1" }]
const validate = (overrides: Partial<Parameters<typeof resolveRmsHandoffUploadBypass>[0]> = {}) =>
	resolveRmsHandoffUploadBypass({
		userId: USER,
		token: "qlh_token",
		fileObjectIds: ["file-1"],
		...overrides,
	})

beforeEach(() => jest.clearAllMocks())

describe("resolveRmsHandoffUploadBypass", () => {
	it("accepts a real, unexpired, unused token claimed by this user for one of the input files", async () => {
		queueSelects([rmsRow()], [], ACTIVE_LINK)
		await expect(validate()).resolves.toEqual({ handoffId: "handoff-1" })
	})

	it("accepts when the input is only the handoff file", async () => {
		queueSelects([rmsRow()], [], ACTIVE_LINK)
		await expect(validate({ fileObjectIds: ["file-1"] })).resolves.toEqual({
			handoffId: "handoff-1",
		})
	})

	it("accepts repeats of the handoff file id: they add no file, so they count once", async () => {
		queueSelects([rmsRow()], [], ACTIVE_LINK)
		await expect(validate({ fileObjectIds: ["file-1", "file-1"] })).resolves.toEqual({
			handoffId: "handoff-1",
		})
	})

	it("stays gated when the handoff file comes with any extra file", async () => {
		for (const fileObjectIds of [
			["file-1", "extra"],
			["extra", "file-1"],
			["file-1", "file-1", "extra"],
		]) {
			queueSelects([rmsRow()], [], ACTIVE_LINK)
			await expect(validate({ fileObjectIds })).resolves.toBeNull()
		}
	})

	it.each([undefined, ""])("is false without a token (%p) and reads nothing", async token => {
		queueSelects()
		await expect(validate({ token })).resolves.toBeNull()
		expect(db.select).not.toHaveBeenCalled()
	})

	it("is false for a forged / unknown token", async () => {
		queueSelects([])
		await expect(validate({ token: "qlh_forged" })).resolves.toBeNull()
	})

	it("is false for another user's token", async () => {
		queueSelects([rmsRow({ claimedByUserId: "someone-else" })])
		await expect(validate()).resolves.toBeNull()
	})

	it("is false for an unclaimed RMS row", async () => {
		queueSelects([rmsRow({ claimedByUserId: null })])
		await expect(validate()).resolves.toBeNull()
	})

	it("is false for a legacy DMS (non-RMS) handoff token", async () => {
		queueSelects([rmsRow({ stagedS3Key: "partner-handoffs/key-1/handoff-1/deed.pdf" })])
		await expect(validate()).resolves.toBeNull()
	})

	it("is false for an expired token", async () => {
		queueSelects([rmsRow({ expiresAt: new Date(Date.now() - 1) })], [])
		await expect(validate()).resolves.toBeNull()
	})

	it("is false when the token is bound to a different file than the input's documents", async () => {
		queueSelects([rmsRow()], [], ACTIVE_LINK)
		await expect(validate({ fileObjectIds: ["file-2"] })).resolves.toBeNull()
		queueSelects([rmsRow()], [], ACTIVE_LINK)
		await expect(validate({ fileObjectIds: [] })).resolves.toBeNull()
	})

	it("is false when the handoff has no imported file yet", async () => {
		queueSelects([rmsRow({ fileObjectId: null })])
		await expect(validate()).resolves.toBeNull()
	})

	it("is single use: false once a review request was created from the handoff", async () => {
		queueSelects([rmsRow({ reviewRequestId: "review-1" })], [])
		await expect(validate()).resolves.toBeNull()
	})

	it("is false when the file is already attached to a review request", async () => {
		queueSelects([rmsRow()], [{ reviewRequestId: "review-1" }])
		await expect(validate()).resolves.toBeNull()
	})

	it("is false when the RMS upload permission is revoked", async () => {
		queueSelects([rmsRow()], [], [])
		await expect(validate()).resolves.toBeNull()
	})

	it("never throws: a database failure leaves the upload gated", async () => {
		;(db.select as jest.Mock).mockImplementation(() => {
			throw new Error("db down")
		})
		await expect(validate()).resolves.toBeNull()
	})
})
