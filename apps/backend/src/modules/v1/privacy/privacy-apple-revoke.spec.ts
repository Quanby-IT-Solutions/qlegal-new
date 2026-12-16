import type { AppleAccountRevoker } from "./apple-account-revoker.service"
import { PrivacyService } from "./privacy.service"

let mockInsertReturns: unknown[] = []

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => {
			const node: Record<string, unknown> = {}
			node.from = () => node
			node.where = () => node
			node.limit = async () => []
			return node
		},
		insert: () => {
			const node: Record<string, unknown> = {}
			node.values = () => node
			node.onConflictDoNothing = () => node
			node.returning = async () => mockInsertReturns
			return node
		},
	},
}))

const at = new Date("2026-12-16T00:00:00.000Z")

describe("PrivacyService.requestDeletion Apple revoke", () => {
	it("revokes the Apple grant when a new request is recorded", async () => {
		mockInsertReturns = [{ reference: "DEL-X", createdAt: at }]
		const revokeForUser = jest.fn().mockResolvedValue(undefined)

		await new PrivacyService({ revokeForUser } as unknown as AppleAccountRevoker).requestDeletion(
			"u1",
			{ idempotencyKey: "k" }
		)

		expect(revokeForUser).toHaveBeenCalledWith("u1")
	})

	it("does not revoke again for a replayed request", async () => {
		mockInsertReturns = []
		const revokeForUser = jest.fn()

		await expect(
			new PrivacyService({ revokeForUser } as unknown as AppleAccountRevoker).requestDeletion("u1", {
				idempotencyKey: "k",
			})
		).rejects.toThrow()

		expect(revokeForUser).not.toHaveBeenCalled()
	})
})
