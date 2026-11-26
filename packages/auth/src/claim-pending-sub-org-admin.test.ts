import { beforeEach, describe, expect, it, vi } from "vitest"

import { claimPendingSubOrgAdminInvite } from "./claim-pending-sub-org-admin"

const mocks = vi.hoisted(() => ({
	select: vi.fn(),
	transaction: vi.fn(),
	findForeignFirmMembership: vi.fn(),
}))

vi.mock("@repo/db/staff-firm-membership", () => ({
	findForeignFirmMembership: mocks.findForeignFirmMembership,
}))

vi.mock("@repo/db/client", () => ({
	createDBClient: () => ({
		select: mocks.select,
		transaction: mocks.transaction,
	}),
}))

vi.mock("@repo/db/schema", () => ({
	accounts: { userId: "user_id" },
	auditEvents: { eventType: "event_type" },
	subOrgAdminInvites: {
		id: "id",
		subOrgId: "sub_org_id",
		adminName: "admin_name",
		email: "email",
		acceptedAt: "accepted_at",
		userId: "user_id",
		createdAt: "created_at",
	},
	subOrgs: { id: "id", ownerId: "owner_id", kind: "kind", deletedAt: "deleted_at" },
	users: {
		id: "id",
		platformRole: "platform_role",
		name: "name",
		emailVerified: "email_verified",
		deletedAt: "deleted_at",
	},
}))

vi.mock("drizzle-orm", () => ({
	and: (...args: unknown[]) => args,
	eq: (...args: unknown[]) => args,
	isNull: (v: unknown) => v,
	sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values }),
	desc: (value: unknown) => value,
}))

/** A transaction handle: the locked account row, captured updates and audit inserts. */
function txMock(locked: { platformRole: string; deletedAt: Date | null } | null) {
	const updates: unknown[] = []
	const inserts: unknown[] = []
	const forUpdate = vi.fn(async () => (locked ? [locked] : []))
	const tx = {
		select: () => ({ from: () => ({ where: () => ({ for: forUpdate }) }) }),
		insert: () => ({
			values: async (vals: unknown) => {
				inserts.push(vals)
			},
		}),
		update: () => ({
			set: (vals: unknown) => {
				updates.push(vals)
				return { where: () => ({ returning: async () => [{ id: "u1" }] }) }
			},
		}),
	}
	mocks.transaction.mockImplementation(async (cb: (t: unknown) => unknown) => cb(tx))
	return { tx, updates, inserts, forUpdate }
}

function queueInviteAndUser() {
	mocks.select
		.mockReturnValueOnce({
			from: () => ({
				where: () => ({
					orderBy: () => ({
						limit: async () => [{ id: "invite-1", subOrgId: "firm-1", adminName: "Maria" }],
					}),
				}),
			}),
		})
		.mockReturnValueOnce({
			from: () => ({
				where: () => ({
					limit: async () => [{ platformRole: "none", deletedAt: null }],
				}),
			}),
		})
}

describe("claimPendingSubOrgAdminInvite", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.findForeignFirmMembership.mockResolvedValue(null)
	})

	it("returns false when no pending invite exists", async () => {
		mocks.select.mockReturnValue({
			from: () => ({
				where: () => ({
					orderBy: () => ({
						limit: async () => [],
					}),
					limit: async () => [],
				}),
			}),
		})

		const db = { select: mocks.select, transaction: mocks.transaction } as never
		const claimed = await claimPendingSubOrgAdminInvite(db, {
			userId: "u1",
			email: "maria@firm.ph",
		})
		expect(claimed).toBe(false)
		expect(mocks.transaction).not.toHaveBeenCalled()
	})

	it("promotes the user and transfers firm ownership", async () => {
		queueInviteAndUser()
		const { tx, updates, inserts, forUpdate } = txMock({ platformRole: "none", deletedAt: null })

		const db = { select: mocks.select, transaction: mocks.transaction } as never
		const claimed = await claimPendingSubOrgAdminInvite(db, {
			userId: "u1",
			email: "maria@firm.ph",
			name: "Maria Santos",
		})
		expect(claimed).toBe(true)
		expect(forUpdate).toHaveBeenCalledWith("update")
		expect(updates).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ platformRole: "sub_org_admin" }),
				expect.objectContaining({ ownerId: "u1" }),
				expect.objectContaining({ userId: "u1" }),
			])
		)
		expect(inserts).toEqual([])
		// The membership check runs on the transaction, under the account row lock.
		expect(mocks.findForeignFirmMembership).toHaveBeenCalledWith(tx, {
			userId: "u1",
			treeRootIds: ["firm-1"],
		})
	})

	it.each(["client", "enp"] as const)(
		"T-014 H1: never promotes an account that is a %s of a firm outside the invited tree, and audits it",
		async membership => {
			queueInviteAndUser()
			const { updates, inserts } = txMock({ platformRole: "none", deletedAt: null })
			mocks.findForeignFirmMembership.mockResolvedValue({ membership, subOrgId: "other-firm" })

			const db = { select: mocks.select, transaction: mocks.transaction } as never
			const claimed = await claimPendingSubOrgAdminInvite(db, {
				userId: "u1",
				email: "maria@firm.ph",
			})
			expect(claimed).toBe(false)
			expect(updates).toEqual([])
			expect(inserts).toEqual([
				expect.objectContaining({
					actorUserId: "u1",
					subOrgId: "firm-1",
					eventType: "sub_org_admin_invite_claim_refused",
					targetTable: "sub_org_admin_invites",
					targetId: "invite-1",
					payload: {
						reason: "foreign_firm_membership",
						membership,
						foreignSubOrgId: "other-firm",
					},
				}),
			])
		}
	)

	it("L-a: re-checks the role under the row lock (a concurrent role change wins)", async () => {
		queueInviteAndUser()
		const { updates } = txMock({ platformRole: "secretary", deletedAt: null })

		const db = { select: mocks.select, transaction: mocks.transaction } as never
		const claimed = await claimPendingSubOrgAdminInvite(db, {
			userId: "u1",
			email: "maria@firm.ph",
		})
		expect(claimed).toBe(false)
		expect(updates).toEqual([])
		expect(mocks.findForeignFirmMembership).not.toHaveBeenCalled()
	})
})
