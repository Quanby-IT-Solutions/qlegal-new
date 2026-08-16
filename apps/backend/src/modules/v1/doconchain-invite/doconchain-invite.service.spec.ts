import { NotFoundException } from "@nestjs/common"

import { auditEvents, doconchainSubOrgInviteClaims } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { sha256Hex } from "@/common/security/invite-token"

import { DoconchainInviteService } from "./doconchain-invite.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/services/doconchain/doconchain-adapter.service", () => ({
	DoconchainAdapterService: class DoconchainAdapterService {},
}))

const dbMock = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
}

const plaintextToken = "valid-doconchain-invite-token"

function inviteRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "invite-1",
		subOrganizationUuid: "dc-uuid-1",
		doconchainOrganizationId: "dc-org-1",
		qlegalSubOrgId: "firm-1",
		name: "Example Firm",
		tokenHash: sha256Hex(plaintextToken),
		expiresAt: new Date(Date.now() + 60_000),
		consumedAt: null,
		createdByUserId: "admin-1",
		createdAt: new Date("2026-08-16T00:00:00.000Z"),
		updatedAt: new Date("2026-08-16T00:00:00.000Z"),
		revokedAt: null,
		...overrides,
	}
}

function selectRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	dbMock.select.mockReturnValueOnce({ from })
	return { from, where, limit }
}

function auditInsert() {
	const values = jest.fn().mockResolvedValue(undefined)
	dbMock.insert.mockImplementation((table: unknown) => {
		if (table === auditEvents) return { values }
		throw new Error("Unexpected insert")
	})
	return values
}

describe("DoconchainInviteService ATH-10", () => {
	const dc = {
		fetchSubOrganizations: jest.fn(),
		joinMemberToDoconchainSubOrganization: jest.fn(),
	}
	let service: DoconchainInviteService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new DoconchainInviteService(dc as never)
	})

	it("resolves an active invite by hash without exposing the stored digest", async () => {
		selectRows([inviteRow()])
		dc.fetchSubOrganizations.mockResolvedValue([])

		await expect(service.resolve(plaintextToken)).resolves.toEqual({
			token: plaintextToken,
			subOrganizationUuid: "dc-uuid-1",
			name: "Example Firm",
			photoUrl: null,
		})
	})

	it("rejects and audits an expired invite", async () => {
		selectRows([inviteRow({ expiresAt: new Date(Date.now() - 1_000) })])
		const values = auditInsert()

		await expect(service.resolve(plaintextToken)).rejects.toBeInstanceOf(NotFoundException)
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				eventType: "doconchain_sub_org_invite_redemption_rejected",
				targetId: "invite-1",
				payload: { reason: "expired" },
			})
		)
	})

	it("rejects and audits a consumed invite", async () => {
		selectRows([inviteRow({ consumedAt: new Date() })])
		const values = auditInsert()

		await expect(service.resolve(plaintextToken)).rejects.toBeInstanceOf(NotFoundException)
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				eventType: "doconchain_sub_org_invite_redemption_rejected",
				payload: { reason: "consumed" },
			})
		)
	})

	it("atomically consumes a valid invite before joining and records the claim", async () => {
		const row = inviteRow()
		selectRows([row])
		selectRows([{ id: "firm-1", deletedAt: null }])

		const returning = jest.fn().mockResolvedValue([{ ...row, consumedAt: new Date() }])
		const where = jest.fn().mockReturnValue({ returning })
		const set = jest.fn().mockReturnValue({ where })
		dbMock.update.mockReturnValue({ set })

		const claimOnConflict = jest.fn().mockResolvedValue(undefined)
		const claimValues = jest.fn().mockReturnValue({ onConflictDoUpdate: claimOnConflict })
		const auditValues = jest.fn().mockResolvedValue(undefined)
		dbMock.insert.mockImplementation((table: unknown) => {
			if (table === doconchainSubOrgInviteClaims) return { values: claimValues }
			if (table === auditEvents) return { values: auditValues }
			throw new Error("Unexpected insert")
		})
		dc.joinMemberToDoconchainSubOrganization.mockResolvedValue(undefined)

		await expect(
			service.submit({
				token: plaintextToken,
				firstName: " Ada ",
				lastName: " Lovelace ",
				email: " ADA@EXAMPLE.COM ",
			})
		).resolves.toMatchObject({ ok: true, subOrganizationName: "Example Firm" })

		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({ consumedAt: expect.any(Date), updatedAt: expect.any(Date) })
		)
		expect(dc.joinMemberToDoconchainSubOrganization).toHaveBeenCalledWith(
			expect.objectContaining({ email: "ada@example.com", firstName: "Ada", lastName: "Lovelace" })
		)
		expect(returning.mock.invocationCallOrder[0]).toBeLessThan(
			dc.joinMemberToDoconchainSubOrganization.mock.invocationCallOrder[0]!
		)
		expect(claimValues).toHaveBeenCalledWith(
			expect.objectContaining({ inviteId: "invite-1", email: "ada@example.com" })
		)
		expect(auditValues).toHaveBeenCalledWith(
			expect.objectContaining({
				eventType: "doconchain_sub_org_invite_redeemed",
				targetId: "invite-1",
			})
		)
	})

	it("rejects a racing replay when the guarded consume updates no row", async () => {
		selectRows([inviteRow()])
		selectRows([{ id: "firm-1", deletedAt: null }])
		const returning = jest.fn().mockResolvedValue([])
		const where = jest.fn().mockReturnValue({ returning })
		const set = jest.fn().mockReturnValue({ where })
		dbMock.update.mockReturnValue({ set })
		const values = auditInsert()

		await expect(
			service.submit({
				token: plaintextToken,
				firstName: "Ada",
				lastName: "Lovelace",
				email: "ada@example.com",
			})
		).rejects.toBeInstanceOf(NotFoundException)

		expect(dc.joinMemberToDoconchainSubOrganization).not.toHaveBeenCalled()
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({ payload: { reason: "consumed" } })
		)
	})
})
