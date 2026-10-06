import { beforeEach, describe, expect, it, vi } from "vitest"

import { claimPendingSecretaryInvite } from "./claim-pending-secretary-invite"

const mocks = vi.hoisted(() => ({
	select: vi.fn(),
	transaction: vi.fn(),
}))

vi.mock("@repo/db/client", () => ({
	createDBClient: () => ({
		select: mocks.select,
		transaction: mocks.transaction,
	}),
}))

vi.mock("@repo/db/schema", () => ({
	secretaryInvites: {
		id: "id",
		subOrgId: "sub_org_id",
		name: "name",
		kind: "kind",
		createdByUserId: "created_by_user_id",
		email: "email",
		acceptedAt: "accepted_at",
		revokedAt: "revoked_at",
		expiresAt: "expires_at",
		userId: "user_id",
	},
	secretarySubOrgMemberships: {},
	users: { id: "id", platformRole: "platform_role", deletedAt: "deleted_at" },
}))

vi.mock("drizzle-orm", () => ({
	and: (...args: unknown[]) => args,
	eq: (...args: unknown[]) => args,
	gt: (...args: unknown[]) => args,
	isNull: (v: unknown) => v,
	sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values }),
}))

const pendingInvite = {
	id: "invite-1",
	subOrgId: "firm-1",
	name: "Ana Reyes",
	kind: "enterprise",
	createdByUserId: "admin-1",
}

function mockSelects(...results: unknown[][]) {
	for (const rows of results) {
		mocks.select.mockReturnValueOnce({
			from: () => ({
				where: () => ({
					limit: async () => rows,
				}),
			}),
		})
	}
}

describe("claimPendingSecretaryInvite", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("returns false when no pending invite exists", async () => {
		mockSelects([])
		const db = { select: mocks.select, transaction: mocks.transaction } as never
		const claimed = await claimPendingSecretaryInvite(db, { userId: "u1", email: "ana@firm.ph" })
		expect(claimed).toBe(false)
		expect(mocks.transaction).not.toHaveBeenCalled()
	})

	it("does not repurpose an existing operator account", async () => {
		mockSelects([pendingInvite], [{ platformRole: "sub_org_admin", deletedAt: null }])
		const db = { select: mocks.select, transaction: mocks.transaction } as never
		const claimed = await claimPendingSecretaryInvite(db, { userId: "u1", email: "ana@firm.ph" })
		expect(claimed).toBe(false)
		expect(mocks.transaction).not.toHaveBeenCalled()
	})

	it("promotes a fresh account and adds the sub-org membership with the invited kind", async () => {
		mockSelects([pendingInvite], [{ platformRole: "none", deletedAt: null }])
		const updates: unknown[] = []
		const inserts: unknown[] = []
		mocks.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
			cb({
				update: () => ({
					set: (vals: unknown) => {
						updates.push(vals)
						return { where: async () => undefined }
					},
				}),
				insert: () => ({
					values: (vals: unknown) => {
						inserts.push(vals)
						return { onConflictDoNothing: async () => undefined }
					},
				}),
			})
		)

		const db = { select: mocks.select, transaction: mocks.transaction } as never
		const claimed = await claimPendingSecretaryInvite(db, {
			userId: "u1",
			email: "Ana@Firm.ph",
			name: "Ana Reyes",
		})
		expect(claimed).toBe(true)
		expect(updates).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ platformRole: "secretary" }),
				expect.objectContaining({ userId: "u1" }),
			])
		)
		expect(inserts).toEqual([
			expect.objectContaining({
				secretaryUserId: "u1",
				subOrgId: "firm-1",
				kind: "enterprise",
				createdByUserId: "admin-1",
			}),
		])
	})
})
