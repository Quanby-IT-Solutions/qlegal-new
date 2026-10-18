import { db } from "@/common/database/database.client"

import { hasMeetingInviteForUser } from "./has-meeting-invite-for-user"

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return { sessionRoomGuestInvites: table, users: table }
})

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

const mockDb = db as unknown as { select: jest.Mock }

function mockSelectLimitOnce(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

describe("hasMeetingInviteForUser", () => {
	beforeEach(() => {
		mockDb.select.mockReset()
	})

	it("accepts a remote invite on a hybrid room", async () => {
		mockSelectLimitOnce([{ email: "Ren@Example.com " }])
		mockSelectLimitOnce([{ appearanceMode: "remote" }])
		await expect(hasMeetingInviteForUser("room-1", "user-1", "hybrid")).resolves.toBe(true)
	})

	it("refuses an in-person invite on a hybrid room", async () => {
		mockSelectLimitOnce([{ email: "ien@example.com" }])
		mockSelectLimitOnce([{ appearanceMode: "in_person" }])
		await expect(hasMeetingInviteForUser("room-1", "user-1", "hybrid")).resolves.toBe(false)
	})

	it("refuses a hybrid invite with no appearance set", async () => {
		mockSelectLimitOnce([{ email: "x@example.com" }])
		mockSelectLimitOnce([{ appearanceMode: null }])
		await expect(hasMeetingInviteForUser("room-1", "user-1", "hybrid")).resolves.toBe(false)
	})

	it("refuses when there is no invite for this room", async () => {
		mockSelectLimitOnce([{ email: "x@example.com" }])
		mockSelectLimitOnce([])
		await expect(hasMeetingInviteForUser("room-1", "user-1", "hybrid")).resolves.toBe(false)
	})

	it("accepts an invite on a remote room", async () => {
		mockSelectLimitOnce([{ email: "x@example.com" }])
		mockSelectLimitOnce([{ appearanceMode: null }])
		await expect(hasMeetingInviteForUser("room-1", "user-1", "remote")).resolves.toBe(true)
	})
})
