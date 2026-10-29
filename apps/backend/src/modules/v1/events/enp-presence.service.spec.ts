import { db } from "@/common/database/database.client"

import { EnpPresenceService } from "./enp-presence.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		delete: jest.fn(),
	},
}))

const mockDb = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	delete: jest.Mock
}

function mockProfileSelects(opts: { enp?: boolean; client?: boolean }) {
	const enpLimit = jest.fn().mockResolvedValue(opts.enp ? [{ userId: "user-1" }] : [])
	const clientLimit = jest.fn().mockResolvedValue(opts.client ? [{ userId: "user-1" }] : [])
	const enpWhere = jest.fn().mockReturnValue({ limit: enpLimit })
	const clientWhere = jest.fn().mockReturnValue({ limit: clientLimit })
	const enpFrom = jest.fn().mockReturnValue({ where: enpWhere })
	const clientFrom = jest.fn().mockReturnValue({ where: clientWhere })
	mockDb.select.mockReturnValueOnce({ from: enpFrom }).mockReturnValueOnce({ from: clientFrom })
}

describe("EnpPresenceService", () => {
	const service = new EnpPresenceService()

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("upserts heartbeat for the active workspace only", async () => {
		mockProfileSelects({ enp: true })
		const onConflictDoUpdate = jest.fn().mockResolvedValue(undefined)
		const values = jest.fn().mockReturnValue({ onConflictDoUpdate })
		mockDb.insert.mockReturnValue({ values })

		await service.touchHeartbeat("user-1", "personal-1")

		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: "user-1",
				workspaceSubOrgId: "personal-1",
			})
		)
		expect(onConflictDoUpdate).toHaveBeenCalled()
		await expect(service.liveWorkspaceByUser(["user-1"])).resolves.toEqual(
			new Map([["user-1", "personal-1"]])
		)
	})

	it("accepts client profiles for presence heartbeats", async () => {
		mockProfileSelects({ client: true })
		const onConflictDoUpdate = jest.fn().mockResolvedValue(undefined)
		const values = jest.fn().mockReturnValue({ onConflictDoUpdate })
		mockDb.insert.mockReturnValue({ values })

		await service.touchHeartbeat("user-1", "firm-1")

		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: "user-1",
				workspaceSubOrgId: "firm-1",
			})
		)
	})

	it("skips users without enp or client profiles", async () => {
		mockProfileSelects({})
		await service.touchHeartbeat("user-1", "personal-1")
		expect(mockDb.insert).not.toHaveBeenCalled()
	})

	it("clears presence for a specific workspace", async () => {
		const where = jest.fn().mockResolvedValue(undefined)
		mockDb.delete.mockReturnValue({ where })

		await service.clearWorkspacePresence("user-1", "personal-1")

		expect(mockDb.delete).toHaveBeenCalled()
		expect(where).toHaveBeenCalled()
	})
})
